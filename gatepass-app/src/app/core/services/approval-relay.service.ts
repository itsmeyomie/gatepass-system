import { DestroyRef, Injectable, inject } from '@angular/core';
import { Approval, VisitStatus } from '../models';
import { DataStoreService } from './data-store.service';
import { ToastService } from './toast.service';
import { environment } from '../../../environments/environment';

type RelayApprovalPayload = {
  id: string;
  visitorId: string;
  visitorName: string;
  department: string;
  personVisited: string;
  purpose: string;
  decision: VisitStatus;
  approvingOfficer?: string | null;
  decidedBy?: string | null;
  decisionTime?: string | null;
  remarks?: string | null;
  requestedAt: string;
};

/**
 * Syncs approval requests between web and Android over the LAN test relay.
 * Active when `environment.testMode` and `testRelayUrl` are set (e2e configuration).
 */
@Injectable({ providedIn: 'root' })
export class ApprovalRelayService {
  private readonly store = inject(DataStoreService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private knownIds = new Set<string>();
  private bootstrapped = false;

  constructor() {
    if (this.useTestRelay()) {
      void this.bootstrap();
      this.startListener();
    }
  }

  enabled(): boolean {
    return this.useTestRelay();
  }

  async pushApproval(approval: Approval): Promise<void> {
    if (!this.useTestRelay()) return;

    const baseUrl = this.baseUrl();
    await fetch(`${baseUrl}/api/approvals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(this.toPayload(approval)),
    });
  }

  async pushDecision(
    approvalId: string,
    decision: VisitStatus,
    officer: string,
    remarks?: string,
  ): Promise<void> {
    if (!this.useTestRelay()) return;

    const baseUrl = this.baseUrl();
    await fetch(`${baseUrl}/api/approvals/${approvalId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        approvingOfficer: officer,
        decidedBy: officer,
        decisionTime: new Date().toISOString(),
        remarks: remarks ?? null,
      }),
    });
  }

  private useTestRelay(): boolean {
    return environment.testMode && !!environment.testRelayUrl;
  }

  private baseUrl(): string {
    return environment.testRelayUrl.replace(/\/$/, '');
  }

  private toPayload(approval: Approval): RelayApprovalPayload {
    return {
      id: approval.id,
      visitorId: approval.visitorId,
      visitorName: approval.visitorName,
      department: approval.department,
      personVisited: approval.personVisited,
      purpose: approval.purpose,
      decision: approval.decision,
      approvingOfficer: approval.approvingOfficer ?? null,
      decidedBy: approval.approvingOfficer ?? null,
      decisionTime: approval.decisionTime?.toISOString() ?? null,
      remarks: approval.remarks ?? null,
      requestedAt: approval.requestedAt.toISOString(),
    };
  }

  private fromPayload(payload: RelayApprovalPayload): Approval {
    return {
      id: payload.id,
      visitorId: payload.visitorId,
      visitorName: payload.visitorName,
      department: payload.department,
      personVisited: payload.personVisited,
      purpose: payload.purpose,
      decision: payload.decision as VisitStatus,
      approvingOfficer: payload.approvingOfficer ?? payload.decidedBy ?? undefined,
      decisionTime: payload.decisionTime ? new Date(payload.decisionTime) : undefined,
      remarks: payload.remarks ?? undefined,
      requestedAt: new Date(payload.requestedAt),
    };
  }

  private async bootstrap(): Promise<void> {
    const baseUrl = this.baseUrl();
    try {
      const response = await fetch(`${baseUrl}/api/approvals`);
      if (!response.ok) throw new Error('Relay fetch failed');
      const data = (await response.json()) as { approvals: RelayApprovalPayload[] };
      const remote = data.approvals.map((item) => this.fromPayload(item));

      if (remote.length === 0) {
        const seed = this.store.approvals();
        if (seed.length > 0) {
          await fetch(`${baseUrl}/api/approvals/bulk`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ approvals: seed.map((item) => this.toPayload(item)) }),
          });
          seed.forEach((item) => this.knownIds.add(item.id));
        }
      } else {
        this.mergeRemote(remote, false);
      }

      this.bootstrapped = true;
    } catch {
      this.toast.error('E2E test relay unavailable. Start test-relay/server.mjs');
    }
  }

  private startListener(): void {
    const baseUrl = this.baseUrl();

    const refresh = async (): Promise<void> => {
      try {
        const response = await fetch(`${baseUrl}/api/approvals`);
        if (!response.ok) return;
        const data = (await response.json()) as { approvals: RelayApprovalPayload[] };
        const remote = data.approvals.map((item) => this.fromPayload(item));
        this.mergeRemote(remote, this.bootstrapped);
      } catch {
        // Relay may be starting up.
      }
    };

    if (typeof EventSource !== 'undefined') {
      const source = new EventSource(`${baseUrl}/api/approvals/stream`);
      source.addEventListener('approval', () => void refresh());
      source.addEventListener('update', () => void refresh());
      source.addEventListener('reset', () => {
        this.store.approvals.set([]);
        this.knownIds.clear();
      });
      source.onerror = () => source.close();
      this.destroyRef.onDestroy(() => source.close());
    } else {
      const intervalId = window.setInterval(() => void refresh(), 3000);
      this.destroyRef.onDestroy(() => window.clearInterval(intervalId));
    }
  }

  private mergeRemote(remote: Approval[], notifyNew: boolean): void {
    for (const approval of remote) {
      const isNew = !this.knownIds.has(approval.id);
      this.knownIds.add(approval.id);
      if (notifyNew && isNew && approval.decision === VisitStatus.Pending) {
        this.toast.info(`New approval request: ${approval.visitorName} → ${approval.department}`);
      }
      this.applyApproval(approval);
    }

    this.store.approvals.update((current) => {
      const byId = new Map(current.map((item) => [item.id, item]));
      for (const item of remote) {
        byId.set(item.id, item);
      }
      return [...byId.values()].sort(
        (a, b) => b.requestedAt.getTime() - a.requestedAt.getTime(),
      );
    });
  }

  private applyApproval(approval: Approval): void {
    this.store.visitors.update((list) =>
      list.map((visitor) => {
        if (visitor.id !== approval.visitorId) return visitor;
        if (visitor.status === approval.decision) return visitor;
        return {
          ...visitor,
          status: approval.decision,
          checkInTime:
            approval.decision === VisitStatus.Approved
              ? (visitor.checkInTime ?? approval.decisionTime ?? new Date())
              : visitor.checkInTime,
        };
      }),
    );
  }
}
