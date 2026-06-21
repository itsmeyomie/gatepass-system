import { Injectable, inject } from '@angular/core';
import { DataStoreService } from './data-store.service';
import { ApprovalRelayService } from './approval-relay.service';
import { Approval, Visitor, VisitStatus } from '../models';

/**
 * Visitor registration, approval workflow and check-in/out (BRD §5.1, §5.2).
 */
@Injectable({ providedIn: 'root' })
export class VisitorService {
  private readonly store = inject(DataStoreService);
  private readonly approvalRelay = inject(ApprovalRelayService);

  readonly visitors = this.store.visitors;
  readonly approvals = this.store.approvals;

  getById(id: string): Visitor | undefined {
    return this.store.visitors().find((v) => v.id === id);
  }

  /** Register a visitor and automatically route an approval request (BRD §5.2). */
  register(data: Omit<Visitor, 'id' | 'status' | 'createdAt' | 'badgeNumber'>): Visitor {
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

  /** Department officer approves/rejects (BRD §5.2). */
  decide(approvalId: string, decision: VisitStatus, officer: string, remarks?: string): void {
    const approval = this.store.approvals().find((a) => a.id === approvalId);
    if (!approval) return;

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

  /** Record visitor exit (BRD §5.2 — Checked Out). */
  checkOut(visitorId: string): void {
    this.store.visitors.update((list) =>
      list.map((v) =>
        v.id === visitorId
          ? { ...v, status: VisitStatus.CheckedOut, checkOutTime: new Date() }
          : v,
      ),
    );
  }

  private generateBadgeNumber(): string {
    const n = 1000 + this.store.visitors().length + 1;
    return `VB-${n}`;
  }
}
