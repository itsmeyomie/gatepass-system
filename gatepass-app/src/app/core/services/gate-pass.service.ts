import { Injectable, inject } from '@angular/core';

import { DataStoreService } from './data-store.service';

import { CompanyCarService } from './company-car.service';

import {

  GatePass,

  GatePassStatus,

  GatePassType,

  MileageEvent,

  MileageRecord,

} from '../models';



/**

 * Gate pass management (BRD §5.6) — Visitor, Employee, Company Car and Asset passes.

 */

@Injectable({ providedIn: 'root' })

export class GatePassService {

  private readonly store = inject(DataStoreService);

  private readonly fleet = inject(CompanyCarService);



  readonly gatePasses = this.store.gatePasses;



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

      this.fleet.updateLastOdometer(pass.referenceId, entryLog.odometerKm);

    }



    return pass;

  }



  /** Active company car pass awaiting exit mileage. */
  findAwaitingExitPass(carId: string): GatePass | undefined {
    return this.store.gatePasses().find(
      (p) =>
        p.type === GatePassType.CompanyCar &&
        p.referenceId === carId &&
        this.isAwaitingExit(p),
    );
  }

  /** Log company car exit mileage and close the pass. */
  recordExitMileage(
    passId: string,
    odometerKm: number,
    recordedBy: string,
    photoDataUrl?: string,
  ): boolean {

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
      photoDataUrl,
    };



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

      this.fleet.updateLastOdometer(pass.referenceId, odometerKm);

    }



    return true;

  }



  /** Log a new entry for a company car pass that is being re-issued or returned to site. */
  recordEntryMileage(
    passId: string,
    odometerKm: number,
    recordedBy: string,
    photoDataUrl?: string,
  ): boolean {

    const pass = this.store.gatePasses().find((p) => p.id === passId);

    if (!pass || pass.type !== GatePassType.CompanyCar) return false;



    const car = pass.referenceId ? this.fleet.getById(pass.referenceId) : undefined;

    if (car && odometerKm < car.lastOdometerKm) return false;



    const entryLog: MileageRecord = {
      id: this.store.newId('ml'),
      event: MileageEvent.Entry,
      odometerKm,
      recordedAt: new Date(),
      recordedBy,
      photoDataUrl,
    };



    this.store.gatePasses.update((list) =>

      list.map((p) =>

        p.id === passId

          ? {

              ...p,

              mileageLogs: [...(p.mileageLogs ?? []), entryLog],

              status: GatePassStatus.Active,

              returnedAt: undefined,

            }

          : p,

      ),

    );



    if (pass.referenceId) {

      this.fleet.updateLastOdometer(pass.referenceId, odometerKm);

    }



    return true;
  }

  /** Issue a new company car gate pass with entry mileage (from dashboard or gate pass screen). */
  issueCompanyCarEntry(data: {
    carId: string;
    holderName: string;
    driverName: string;
    department?: string;
    plateNumber: string;
    destination?: string;
    odometerKm: number;
    authorizedBy: string;
    recordedBy: string;
    photoDataUrl?: string;
  }): GatePass {
    const entryLog: MileageRecord = {
      id: this.store.newId('ml'),
      event: MileageEvent.Entry,
      odometerKm: data.odometerKm,
      recordedAt: new Date(),
      recordedBy: data.recordedBy,
      photoDataUrl: data.photoDataUrl,
    };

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

  }



  revoke(passId: string): void {

    this.store.gatePasses.update((list) =>

      list.map((p) => (p.id === passId ? { ...p, status: GatePassStatus.Revoked } : p)),

    );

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


