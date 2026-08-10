import { DestroyRef, Injectable, inject } from '@angular/core';
import {
  Firestore,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from '@angular/fire/firestore';
import { DataStoreService } from './data-store.service';
import { ApprovalRelayService } from './approval-relay.service';
import { Approval, Visitor, VisitStatus, isApprovalActionable, isApprovalFinal } from '../models';
import { environment } from '../../../environments/environment';
import { firestoreDate } from '../utils/firestore-mapper';
import { normalizeDepartment } from '../utils/department.util';

/**
 * Visitor registration, approval workflow and check-in/out (BRD §5.1, §5.2).
 */
@Injectable({ providedIn: 'root' })
export class VisitorService {
  private readonly store = inject(DataStoreService);
  private readonly approvalRelay = inject(ApprovalRelayService);
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  readonly visitors = this.store.visitors;
  readonly approvals = this.store.approvals;

  private unsubVisitors: (() => void) | null = null;
  private unsubApprovals: (() => void) | null = null;

  constructor() {
    if (this.useFirestore()) {
      this.startFirestoreListeners();
      this.destroyRef.onDestroy(() => {
        this.unsubVisitors?.();
        this.unsubApprovals?.();
      });
    }
  }

  getById(id: string): Visitor | undefined {
    return this.store.visitors().find((v) => v.id === id);
  }

  /** Register a visitor — Cloud Function creates the matching approval in Firestore. */
  async register(
    data: Omit<Visitor, 'id' | 'status' | 'createdAt' | 'badgeNumber'>,
  ): Promise<Visitor> {
    if (this.useFirestore()) {
      if (!this.firestore) throw new Error('Firestore unavailable.');
      const payload = {
        fullName: data.fullName,
        idType: data.idType,
        idNumber: data.idNumber,
        company: data.company ?? null,
        phone: data.phone ?? null,
        email: data.email ?? null,
        purpose: data.purpose,
        department: normalizeDepartment(data.department),
        personVisited: data.personVisited,
        photoUrl: data.photoUrl ?? null,
        vehiclePlate: data.vehiclePlate ?? null,
        transportMode: data.transportMode ?? 'Vehicle',
        vehicleMake: data.vehicleMake ?? null,
        vehicleModel: data.vehicleModel ?? null,
        vehicleColor: data.vehicleColor ?? null,
        driverName: data.driverName ?? null,
        registeredBy: data.registeredBy,
        status: VisitStatus.Pending,
        badgeNumber: this.generateBadgeNumber(),
        createdAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(this.firestore, 'visitors'), payload);
      try {
        // Spark plan: create approval client-side (Cloud Functions optional).
        await addDoc(collection(this.firestore, 'approvals'), {
          visitorId: ref.id,
          visitorName: data.fullName,
          department: normalizeDepartment(data.department),
          personVisited: data.personVisited,
          purpose: data.purpose,
          decision: VisitStatus.Pending,
          requestedAt: serverTimestamp(),
        });
      } catch (err) {
        await deleteDoc(doc(this.firestore, 'visitors', ref.id));
        throw new Error(
          'Visitor saved but approval was blocked. Sign in as Security Officer / Supervisor / IT Admin to register visitors.',
          { cause: err },
        );
      }
      return {
        ...data,
        id: ref.id,
        status: VisitStatus.Pending,
        badgeNumber: payload.badgeNumber,
        createdAt: new Date(),
      };
    }

    const visitor: Visitor = {
      ...data,
      id: this.store.newId('v'),
      status: VisitStatus.Pending,
      badgeNumber: this.generateBadgeNumber(),
      createdAt: new Date(),
    };
    this.store.visitors.update((list) => [visitor, ...list]);

    const approval: Approval = {
      id: this.store.newId('a'),
      visitorId: visitor.id,
      visitorName: visitor.fullName,
      department: visitor.department,
      personVisited: visitor.personVisited,
      purpose: visitor.purpose,
      decision: VisitStatus.Pending,
      requestedAt: new Date(),
    };
    this.store.approvals.update((list) => [approval, ...list]);
    void this.approvalRelay.pushApproval(approval);
    return visitor;
  }

  /** Department officer approves, holds, or rejects; may release from hold with approve/reject. */
  async decide(
    approvalId: string,
    decision: VisitStatus,
    officer: string,
    remarks?: string,
  ): Promise<void> {
    const currentDecision = await this.resolveCurrentDecision(approvalId);
    if (!currentDecision) {
      throw new Error('Approval not found.');
    }
    if (isApprovalFinal(currentDecision)) {
      throw new Error('This approval is already final and cannot be changed.');
    }
    if (!isApprovalActionable(currentDecision)) {
      throw new Error('This approval cannot be updated.');
    }
    if (currentDecision === VisitStatus.OnHold && decision === VisitStatus.OnHold) {
      throw new Error('Visitor is already on hold.');
    }
    if (currentDecision === VisitStatus.OnHold && decision === VisitStatus.Pending) {
      throw new Error('Use Approve or Reject to release a visitor from hold.');
    }

    const approvalPatch = {
      decision,
      approvingOfficer: officer,
      decisionTime: serverTimestamp(),
      remarks: remarks?.trim() || null,
    };

    if (this.useFirestore()) {
      if (!this.firestore) return;
      await updateDoc(doc(this.firestore, 'approvals', approvalId), approvalPatch);
      const visitorId = await this.resolveVisitorIdForApproval(approvalId);
      if (visitorId) {
        await updateDoc(doc(this.firestore, 'visitors', visitorId), {
          status: decision,
          ...(decision === VisitStatus.Approved ? { checkInTime: serverTimestamp() } : {}),
        });
      }
      return;
    }

    const approval = this.store.approvals().find((a) => a.id === approvalId);
    if (!approval) {
      throw new Error('Approval not found.');
    }

    this.store.approvals.update((list) =>
      list.map((a) =>
        a.id === approvalId
          ? { ...a, decision, approvingOfficer: officer, decisionTime: new Date(), remarks }
          : a,
      ),
    );

    this.store.visitors.update((list) =>
      list.map((v) =>
        v.id === approval.visitorId
          ? {
              ...v,
              status: decision,
              checkInTime: decision === VisitStatus.Approved ? (v.checkInTime ?? new Date()) : v.checkInTime,
            }
          : v,
      ),
    );

    void this.approvalRelay.pushDecision(approvalId, decision, officer, remarks);
  }

  checkOut(visitorId: string): void {
    this.store.visitors.update((list) =>
      list.map((v) =>
        v.id === visitorId
          ? { ...v, status: VisitStatus.CheckedOut, checkOutTime: new Date() }
          : v,
      ),
    );
    if (this.useFirestore() && this.firestore) {
      void updateDoc(doc(this.firestore, 'visitors', visitorId), {
        status: VisitStatus.CheckedOut,
        checkOutTime: serverTimestamp(),
      });
    }
  }

  private useFirestore(): boolean {
    return (
      !environment.useMockData &&
      !environment.testMode &&
      !!this.firestore &&
      environment.firebase.apiKey !== 'YOUR_API_KEY'
    );
  }

  private startFirestoreListeners(): void {
    if (!this.firestore) return;

    const visitorsQ = query(collection(this.firestore, 'visitors'), orderBy('createdAt', 'desc'));
    this.unsubVisitors = onSnapshot(visitorsQ, (snap) => {
      const list = snap.docs.map((d) => this.mapVisitor(d.id, d.data() as Record<string, unknown>));
      this.store.visitors.set(list);
    });

    const approvalsQ = query(collection(this.firestore, 'approvals'), orderBy('requestedAt', 'desc'));
    this.unsubApprovals = onSnapshot(approvalsQ, (snap) => {
      const list = snap.docs.map((d) => this.mapApproval(d.id, d.data() as Record<string, unknown>));
      this.store.approvals.set(list);
    });
  }

  private async resolveVisitorIdForApproval(approvalId: string): Promise<string | null> {
    const cached = this.store.approvals().find((a) => a.id === approvalId)?.visitorId;
    if (cached) return cached;
    if (!this.firestore) return null;
    const snap = await getDoc(doc(this.firestore, 'approvals', approvalId));
    if (!snap.exists()) return null;
    const visitorId = snap.data()['visitorId'];
    return typeof visitorId === 'string' && visitorId.trim() ? visitorId : null;
  }

  private async resolveCurrentDecision(approvalId: string): Promise<VisitStatus | null> {
    const cached = this.store.approvals().find((a) => a.id === approvalId)?.decision;
    if (cached) return cached;
    if (!this.firestore) return null;
    const snap = await getDoc(doc(this.firestore, 'approvals', approvalId));
    if (!snap.exists()) return null;
    const decision = snap.data()['decision'];
    return typeof decision === 'string' ? (decision as VisitStatus) : VisitStatus.Pending;
  }

  private mapVisitor(id: string, data: Record<string, unknown>): Visitor {
    return {
      id,
      fullName: (data['fullName'] as string) ?? '',
      idType: data['idType'] as Visitor['idType'],
      idNumber: (data['idNumber'] as string) ?? '',
      company: (data['company'] as string) || undefined,
      phone: (data['phone'] as string) || undefined,
      email: (data['email'] as string) || undefined,
      purpose: (data['purpose'] as string) ?? '',
      department: (data['department'] as string) ?? '',
      personVisited: (data['personVisited'] as string) ?? '',
      photoUrl: (data['photoUrl'] as string) || undefined,
      status: (data['status'] as VisitStatus) ?? VisitStatus.Pending,
      vehiclePlate: (data['vehiclePlate'] as string) || undefined,
      transportMode: (data['transportMode'] as Visitor['transportMode']) || 'Vehicle',
      vehicleMake: (data['vehicleMake'] as string) || undefined,
      vehicleModel: (data['vehicleModel'] as string) || undefined,
      vehicleColor: (data['vehicleColor'] as string) || undefined,
      driverName: (data['driverName'] as string) || undefined,
      badgeNumber: (data['badgeNumber'] as string) || undefined,
      checkInTime: data['checkInTime'] ? firestoreDate(data['checkInTime']) : undefined,
      checkOutTime: data['checkOutTime'] ? firestoreDate(data['checkOutTime']) : undefined,
      registeredBy: (data['registeredBy'] as string) ?? '',
      createdAt: firestoreDate(data['createdAt']),
    };
  }

  private mapApproval(id: string, data: Record<string, unknown>): Approval {
    return {
      id,
      visitorId: (data['visitorId'] as string) ?? '',
      visitorName: (data['visitorName'] as string) ?? '',
      department: (data['department'] as string) ?? '',
      personVisited: (data['personVisited'] as string) ?? '',
      purpose: (data['purpose'] as string) ?? '',
      decision: (data['decision'] as VisitStatus) ?? VisitStatus.Pending,
      approvingOfficer: (data['approvingOfficer'] as string) || (data['decidedBy'] as string) || undefined,
      decisionTime: data['decisionTime'] ? firestoreDate(data['decisionTime']) : undefined,
      remarks: (data['remarks'] as string) || undefined,
      requestedAt: firestoreDate(data['requestedAt']),
    };
  }

  private generateBadgeNumber(): string {
    const n = 1000 + this.store.visitors().length + 1;
    return `VB-${n}`;
  }
}
