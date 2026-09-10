import { DestroyRef, Injectable, effect, inject } from '@angular/core';
import {
  Firestore,
  addDoc,
  arrayUnion,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from '@angular/fire/firestore';
import { DataStoreService } from './data-store.service';
import { CompanyCarService } from './company-car.service';
import { AuthService } from './auth.service';
import { OrgContextService } from './org-context.service';
import {
  GatePass,
  GatePassStatus,
  GatePassType,
  MileageEvent,
  MileageRecord,
} from '../models';
import { environment } from '../../../environments/environment';
import { firestoreDate } from '../utils/firestore-mapper';
import { orgCollection, orgDoc } from '../utils/org-path.util';

/**
 * Gate pass management (BRD §5.6) — Visitor, Employee, Company Car and Asset passes.
 */
@Injectable({ providedIn: 'root' })
export class GatePassService {
  private readonly store = inject(DataStoreService);
  private readonly fleet = inject(CompanyCarService);
  private readonly auth = inject(AuthService);
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly orgContext = inject(OrgContextService);
  private readonly destroyRef = inject(DestroyRef);

  readonly gatePasses = this.store.gatePasses;

  private unsubPasses: (() => void) | null = null;

  constructor() {
    effect(() => {
      const orgId = this.orgContext.orgId();
      this.stopFirestoreListener();
      if (this.useFirestore() && orgId) {
        this.startFirestoreListener(orgId);
      }
    });
    this.destroyRef.onDestroy(() => this.stopFirestoreListener());
  }

  create(data: Omit<GatePass, 'id' | 'passNumber' | 'status' | 'issuedAt'>): GatePass {
    const pass: GatePass = {
      ...data,
      id: this.store.newId('gp'),
      passNumber: this.generatePassNumber(data.type),
      status: GatePassStatus.Active,
      issuedAt: new Date(),
    };
    this.store.gatePasses.update((list) => [pass, ...list]);

    const entryLog = pass.mileageLogs?.find((l) => l.event === MileageEvent.Entry);
    if (pass.type === GatePassType.CompanyCar && pass.referenceId && entryLog) {
      void this.fleet.updateLastOdometer(pass.referenceId, entryLog.odometerKm);
    }

    return pass;
  }

  /** Active company car pass awaiting exit mileage. */
  activePassForCar(carId: string): GatePass | undefined {
    return this.findAwaitingExitPass(carId);
  }

  hasActiveEntry(carId: string): boolean {
    return this.activePassForCar(carId) != null;
  }

  hasAnyPassHistory(carId: string): boolean {
    return this.store.gatePasses().some(
      (p) => p.type === GatePassType.CompanyCar && p.referenceId === carId,
    );
  }

  /** Active company car pass awaiting exit mileage. */
  findAwaitingExitPass(carId: string): GatePass | undefined {
    return this.store.gatePasses().find(
      (p) =>
        p.type === GatePassType.CompanyCar &&
        p.referenceId === carId &&
        p.status === GatePassStatus.Active &&
        this.isAwaitingExit(p),
    );
  }

  /** Log company car exit mileage and close the pass. */
  async recordExitMileage(
    passId: string,
    odometerKm: number,
    recordedBy: string,
    options?: {
      capturedPlateNumber?: string;
      platePhotoUrl?: string;
      odometerPhotoUrl?: string;
      photoDataUrl?: string;
    },
  ): Promise<boolean> {
    const pass = this.store.gatePasses().find((p) => p.id === passId);
    if (!pass || pass.type !== GatePassType.CompanyCar || pass.status !== GatePassStatus.Active) {
      return false;
    }

    const logs = pass.mileageLogs ?? [];
    const lastEntry = [...logs].reverse().find((l) => l.event === MileageEvent.Entry);
    if (!lastEntry) return false;

    const hasOpenExit = logs.some(
      (l) => l.event === MileageEvent.Exit && l.recordedAt >= lastEntry.recordedAt,
    );
    if (hasOpenExit) return false;
    if (odometerKm < lastEntry.odometerKm) return false;

    const tripKm = Math.round((odometerKm - lastEntry.odometerKm) * 10) / 10;
    const exitLog: MileageRecord = {
      id: this.store.newId('ml'),
      event: MileageEvent.Exit,
      odometerKm,
      recordedAt: new Date(),
      recordedBy,
      tripKm,
      capturedPlateNumber: options?.capturedPlateNumber,
      platePhotoUrl: options?.platePhotoUrl,
      odometerPhotoUrl: options?.odometerPhotoUrl ?? options?.photoDataUrl,
    };

    if (this.useFirestore() && this.firestore) {
      const orgId = this.requireOrgId();
      await updateDoc(orgDoc(this.firestore, orgId, 'gatePasses', passId), {
        mileageLogs: arrayUnion(this.mileageRecordToFirestore(exitLog)),
        status: GatePassStatus.Returned,
        returnedAt: serverTimestamp(),
      });
      if (pass.referenceId) {
        await this.fleet.updateLastOdometer(pass.referenceId, odometerKm);
      }
      await this.writeCompanyCarLog({
        carId: pass.referenceId ?? '',
        passId,
        fleetPlateNumber: pass.plateNumber,
        capturedPlateNumber: options?.capturedPlateNumber ?? pass.plateNumber,
        odometerReading: odometerKm,
        direction: 'exit',
        platePhotoUrl: options?.platePhotoUrl,
        odometerPhotoUrl: options?.odometerPhotoUrl ?? options?.photoDataUrl,
        capturedBy: recordedBy,
        tripKm,
      });
      return true;
    }

    this.store.gatePasses.update((list) =>
      list.map((p) =>
        p.id === passId
          ? {
              ...p,
              mileageLogs: [...(p.mileageLogs ?? []), exitLog],
              status: GatePassStatus.Returned,
              returnedAt: new Date(),
            }
          : p,
      ),
    );

    if (pass.referenceId) {
      await this.fleet.updateLastOdometer(pass.referenceId, odometerKm);
    }

    return true;
  }

  /** Issue a new company car gate pass with entry mileage. */
  async issueCompanyCarEntry(data: {
    carId: string;
    holderName: string;
    driverName: string;
    department?: string;
    plateNumber: string;
    destination?: string;
    odometerKm: number;
    authorizedBy: string;
    recordedBy: string;
    capturedPlateNumber?: string;
    platePhotoUrl?: string;
    odometerPhotoUrl?: string;
    photoDataUrl?: string;
  }): Promise<GatePass> {
    const entryLog: MileageRecord = {
      id: this.store.newId('ml'),
      event: MileageEvent.Entry,
      odometerKm: data.odometerKm,
      recordedAt: new Date(),
      recordedBy: data.recordedBy,
      capturedPlateNumber: data.capturedPlateNumber ?? data.plateNumber,
      platePhotoUrl: data.platePhotoUrl,
      odometerPhotoUrl: data.odometerPhotoUrl ?? data.photoDataUrl,
    };

    if (this.useFirestore() && this.firestore) {
      const orgId = this.requireOrgId();
      const passNumber = this.generatePassNumber(GatePassType.CompanyCar);
      const ref = await addDoc(orgCollection(this.firestore, orgId, 'gatePasses'), {
        passNumber,
        type: GatePassType.CompanyCar,
        holderName: data.holderName,
        referenceId: data.carId,
        department: data.department ?? null,
        destination: data.destination ?? null,
        plateNumber: data.plateNumber,
        driverName: data.driverName,
        authorizedBy: data.authorizedBy,
        status: GatePassStatus.Active,
        issuedAt: serverTimestamp(),
        mileageLogs: [this.mileageRecordToFirestore(entryLog)],
      });
      await this.fleet.updateLastOdometer(data.carId, data.odometerKm);
      await this.writeCompanyCarLog({
        carId: data.carId,
        passId: ref.id,
        fleetPlateNumber: data.plateNumber,
        capturedPlateNumber: data.capturedPlateNumber ?? data.plateNumber,
        odometerReading: data.odometerKm,
        direction: 'entry',
        platePhotoUrl: data.platePhotoUrl,
        odometerPhotoUrl: data.odometerPhotoUrl ?? data.photoDataUrl,
        capturedBy: data.recordedBy,
      });
      return {
        id: ref.id,
        passNumber,
        type: GatePassType.CompanyCar,
        holderName: data.holderName,
        referenceId: data.carId,
        department: data.department,
        destination: data.destination,
        plateNumber: data.plateNumber,
        driverName: data.driverName,
        authorizedBy: data.authorizedBy,
        status: GatePassStatus.Active,
        issuedAt: new Date(),
        mileageLogs: [entryLog],
      };
    }

    return this.create({
      type: GatePassType.CompanyCar,
      holderName: data.holderName,
      referenceId: data.carId,
      department: data.department,
      destination: data.destination,
      authorizedBy: data.authorizedBy,
      plateNumber: data.plateNumber,
      driverName: data.driverName,
      mileageLogs: [entryLog],
    });
  }

  /** First gate log for a vehicle already on site — synthetic entry at last odometer, then exit. */
  async recordInitialExitMileage(data: {
    carId: string;
    odometerKm: number;
    recordedBy: string;
    capturedPlateNumber?: string;
    platePhotoUrl?: string;
    odometerPhotoUrl?: string;
    photoDataUrl?: string;
  }): Promise<boolean> {
    const car = this.fleet.getById(data.carId);
    if (!car) return false;
    if (this.hasAnyPassHistory(data.carId)) return false;
    if (this.hasActiveEntry(data.carId)) return false;
    if (data.odometerKm < car.lastOdometerKm) return false;

    const now = new Date();
    const entryKm = car.lastOdometerKm;
    const tripKm = Math.round((data.odometerKm - entryKm) * 10) / 10;
    const plate = data.capturedPlateNumber?.trim() || car.plateNumber;

    const entryLog: MileageRecord = {
      id: this.store.newId('ml'),
      event: MileageEvent.Entry,
      odometerKm: entryKm,
      recordedAt: now,
      recordedBy: data.recordedBy,
      capturedPlateNumber: plate,
      platePhotoUrl: data.platePhotoUrl,
      odometerPhotoUrl: data.odometerPhotoUrl ?? data.photoDataUrl,
    };
    const exitLog: MileageRecord = {
      id: this.store.newId('ml'),
      event: MileageEvent.Exit,
      odometerKm: data.odometerKm,
      recordedAt: now,
      recordedBy: data.recordedBy,
      tripKm,
      capturedPlateNumber: plate,
      platePhotoUrl: data.platePhotoUrl,
      odometerPhotoUrl: data.odometerPhotoUrl ?? data.photoDataUrl,
    };

    if (this.useFirestore() && this.firestore) {
      const orgId = this.requireOrgId();
      const passNumber = this.generatePassNumber(GatePassType.CompanyCar);
      const ref = await addDoc(orgCollection(this.firestore, orgId, 'gatePasses'), {
        passNumber,
        type: GatePassType.CompanyCar,
        holderName: 'On-site vehicle',
        referenceId: data.carId,
        department: car.department ?? null,
        plateNumber: car.plateNumber,
        authorizedBy: data.recordedBy,
        status: GatePassStatus.Returned,
        issuedAt: serverTimestamp(),
        returnedAt: serverTimestamp(),
        mileageLogs: [
          this.mileageRecordToFirestore(entryLog),
          this.mileageRecordToFirestore(exitLog),
        ],
      });
      await this.fleet.updateLastOdometer(data.carId, data.odometerKm);
      await this.writeCompanyCarLog({
        carId: data.carId,
        passId: ref.id,
        fleetPlateNumber: car.plateNumber,
        capturedPlateNumber: plate,
        odometerReading: data.odometerKm,
        direction: 'exit',
        platePhotoUrl: data.platePhotoUrl,
        odometerPhotoUrl: data.odometerPhotoUrl ?? data.photoDataUrl,
        capturedBy: data.recordedBy,
        tripKm,
      });
      return true;
    }

    const passNumber = this.generatePassNumber(GatePassType.CompanyCar);
    const pass: GatePass = {
      id: this.store.newId('gp'),
      passNumber,
      type: GatePassType.CompanyCar,
      holderName: 'On-site vehicle',
      referenceId: data.carId,
      department: car.department,
      plateNumber: car.plateNumber,
      authorizedBy: data.recordedBy,
      status: GatePassStatus.Returned,
      issuedAt: now,
      returnedAt: now,
      mileageLogs: [entryLog, exitLog],
    };
    this.store.gatePasses.update((list) => [pass, ...list]);
    await this.fleet.updateLastOdometer(data.carId, data.odometerKm);
    return true;
  }

  lastEntryMileage(pass: GatePass): number | undefined {
    const logs = pass.mileageLogs ?? [];
    const lastEntry = [...logs].reverse().find((l) => l.event === MileageEvent.Entry);
    return lastEntry?.odometerKm;
  }

  isAwaitingExit(pass: GatePass): boolean {
    if (pass.type !== GatePassType.CompanyCar || pass.status !== GatePassStatus.Active) {
      return false;
    }
    const logs = pass.mileageLogs ?? [];
    const lastEntry = [...logs].reverse().find((l) => l.event === MileageEvent.Entry);
    if (!lastEntry) return false;
    return !logs.some(
      (l) => l.event === MileageEvent.Exit && l.recordedAt >= lastEntry.recordedAt,
    );
  }

  markReturned(passId: string): void {
    this.store.gatePasses.update((list) =>
      list.map((p) =>
        p.id === passId ? { ...p, status: GatePassStatus.Returned, returnedAt: new Date() } : p,
      ),
    );
    const orgId = this.orgContext.orgId();
    if (this.useFirestore() && this.firestore && orgId) {
      void updateDoc(orgDoc(this.firestore, orgId, 'gatePasses', passId), {
        status: GatePassStatus.Returned,
        returnedAt: serverTimestamp(),
      });
    }
  }

  revoke(passId: string): void {
    this.store.gatePasses.update((list) =>
      list.map((p) => (p.id === passId ? { ...p, status: GatePassStatus.Revoked } : p)),
    );
    const orgId = this.orgContext.orgId();
    if (this.useFirestore() && this.firestore && orgId) {
      void updateDoc(orgDoc(this.firestore, orgId, 'gatePasses', passId), {
        status: GatePassStatus.Revoked,
      });
    }
  }

  private requireOrgId(): string {
    const orgId = this.orgContext.orgId();
    if (!orgId) throw new Error('No organization context — sign in again.');
    return orgId;
  }

  private useFirestore(): boolean {
    return (
      !environment.useMockData &&
      !environment.testMode &&
      !!this.firestore &&
      environment.firebase.apiKey !== 'YOUR_API_KEY'
    );
  }

  private startFirestoreListener(orgId: string): void {
    if (!this.firestore) return;
    const q = query(
      orgCollection(this.firestore, orgId, 'gatePasses'),
      where('type', '==', GatePassType.CompanyCar),
      orderBy('issuedAt', 'desc'),
    );
    this.unsubPasses = onSnapshot(q, (snap) => {
      const companyPasses = snap.docs.map((d) =>
        this.mapGatePass(d.id, d.data() as Record<string, unknown>),
      );
      const other = this.store.gatePasses().filter((p) => p.type !== GatePassType.CompanyCar);
      this.store.gatePasses.set([...companyPasses, ...other]);
    });
  }

  private stopFirestoreListener(): void {
    this.unsubPasses?.();
    this.unsubPasses = null;
  }

  private async writeCompanyCarLog(data: {
    carId: string;
    passId: string;
    fleetPlateNumber?: string;
    capturedPlateNumber?: string;
    odometerReading: number;
    direction: 'entry' | 'exit';
    platePhotoUrl?: string;
    odometerPhotoUrl?: string;
    capturedBy: string;
    tripKm?: number;
  }): Promise<void> {
    if (!this.firestore) return;
    const orgId = this.requireOrgId();
    await addDoc(orgCollection(this.firestore, orgId, 'companyCarLogs'), {
      carId: data.carId,
      passId: data.passId,
      fleetPlateNumber: data.fleetPlateNumber ?? null,
      plateNumber: data.capturedPlateNumber ?? null,
      odometerReading: data.odometerReading,
      direction: data.direction,
      platePhotoUrl: data.platePhotoUrl ?? null,
      odometerPhotoUrl: data.odometerPhotoUrl ?? null,
      photoUrl: data.platePhotoUrl ?? data.odometerPhotoUrl ?? null,
      capturedBy: this.auth.currentUser()?.uid ?? null,
      capturedByName: data.capturedBy,
      tripKm: data.tripKm ?? null,
      timestamp: serverTimestamp(),
    });
  }

  private mapGatePass(id: string, data: Record<string, unknown>): GatePass {
    const logsRaw = (data['mileageLogs'] as Record<string, unknown>[]) ?? [];
    return {
      id,
      passNumber: (data['passNumber'] as string) ?? '',
      type: (data['type'] as GatePassType) ?? GatePassType.CompanyCar,
      holderName: (data['holderName'] as string) ?? '',
      referenceId: (data['referenceId'] as string) || undefined,
      department: (data['department'] as string) || undefined,
      destination: (data['destination'] as string) || undefined,
      plateNumber: (data['plateNumber'] as string) || undefined,
      driverName: (data['driverName'] as string) || undefined,
      authorizedBy: (data['authorizedBy'] as string) ?? '',
      status: (data['status'] as GatePassStatus) ?? GatePassStatus.Active,
      issuedAt: firestoreDate(data['issuedAt']),
      returnedAt: data['returnedAt'] ? firestoreDate(data['returnedAt']) : undefined,
      mileageLogs: logsRaw.map((l) => this.mapMileageRecord(l)),
    };
  }

  private mapMileageRecord(data: Record<string, unknown>): MileageRecord {
    const eventRaw = data['event'] as string;
    const event =
      eventRaw?.toLowerCase() === 'entry'
        ? MileageEvent.Entry
        : eventRaw?.toLowerCase() === 'exit'
          ? MileageEvent.Exit
          : (eventRaw as MileageEvent);
    return {
      id: (data['id'] as string) ?? this.store.newId('ml'),
      event,
      odometerKm: (data['odometerKm'] as number) ?? 0,
      recordedAt: firestoreDate(data['recordedAt']),
      recordedBy: (data['recordedBy'] as string) ?? '',
      tripKm: (data['tripKm'] as number) ?? undefined,
      capturedPlateNumber: (data['capturedPlateNumber'] as string) || undefined,
      platePhotoUrl: (data['platePhotoUrl'] as string) || undefined,
      odometerPhotoUrl:
        (data['odometerPhotoUrl'] as string) ||
        (data['photoDataUrl'] as string) ||
        undefined,
    };
  }

  private mileageRecordToFirestore(record: MileageRecord): Record<string, unknown> {
    return {
      id: record.id,
      event: record.event,
      odometerKm: record.odometerKm,
      recordedAt: record.recordedAt,
      recordedBy: record.recordedBy,
      tripKm: record.tripKm ?? null,
      capturedPlateNumber: record.capturedPlateNumber ?? null,
      platePhotoUrl: record.platePhotoUrl ?? null,
      odometerPhotoUrl: record.odometerPhotoUrl ?? record.photoDataUrl ?? null,
    };
  }

  private generatePassNumber(type: GatePassType): string {
    const prefix =
      type === GatePassType.Visitor
        ? 'GP-V'
        : type === GatePassType.Employee
          ? 'GP-E'
          : type === GatePassType.CompanyCar
            ? 'GP-CC'
            : 'GP-A';
    const n = 1000 + this.store.gatePasses().length + 1;
    return `${prefix}-${n}`;
  }
}
