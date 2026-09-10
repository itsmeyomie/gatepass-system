import { DestroyRef, Injectable, effect, inject } from '@angular/core';
import { Firestore, Unsubscribe, onSnapshot, orderBy, query } from '@angular/fire/firestore';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';
import { AppUser, UserRole, VisitStatus } from '../models';
import { environment } from '../../../environments/environment';
import { orgCollection } from '../utils/org-path.util';

const GATE_MESSAGES: Record<string, { title: string; body: string }> = {
  [VisitStatus.Approved]: {
    title: 'Approved — allow entry',
    body: 'The department approved this visitor. You may allow them through the gate.',
  },
  [VisitStatus.Rejected]: {
    title: 'Denied entry',
    body: 'The department rejected this visitor. Do not allow entry.',
  },
  [VisitStatus.OnHold]: {
    title: 'On hold',
    body: 'The department put this visitor on hold. Wait for further instruction before entry.',
  },
};

/**
 * Alerts security roles when gate-relevant approval decisions change
 * (Pending → final, or On Hold → Approved/Rejected).
 */
@Injectable({ providedIn: 'root' })
export class GateDecisionNotificationService {
  private readonly auth = inject(AuthService);
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private unsub: Unsubscribe | null = null;
  private knownDecisions = new Map<string, string>();
  private bootstrapped = false;

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      this.syncWatch(user);
    });
    this.destroyRef.onDestroy(() => this.stopWatch());
  }

  private useFirestore(): boolean {
    return (
      !environment.useMockData &&
      !!this.firestore &&
      environment.firebase.apiKey !== 'YOUR_API_KEY'
    );
  }

  private syncWatch(user: AppUser | null): void {
    this.stopWatch();
    this.knownDecisions.clear();
    this.bootstrapped = false;

    if (!user || !this.useFirestore() || !this.canReceiveAlerts(user)) {
      return;
    }

    void this.requestBrowserPermission();

    const approvalsQ = query(
      orgCollection(this.firestore!, user.orgId, 'approvals'),
      orderBy('requestedAt', 'desc'),
    );

    this.unsub = onSnapshot(
      approvalsQ,
      (snapshot) => {
        snapshot.docs.forEach((docSnap) => {
          const data = docSnap.data();
          const id = docSnap.id;
          const decision = (data['decision'] as string) ?? VisitStatus.Pending;
          const visitorName = (data['visitorName'] as string) ?? 'Visitor';
          const previous = this.knownDecisions.get(id);

          if (this.bootstrapped && previous && this.shouldNotifyGate(previous, decision)) {
            this.alert(visitorName, decision, id);
          }

          this.knownDecisions.set(id, decision);
        });

        if (!this.bootstrapped) {
          this.bootstrapped = true;
        }
      },
      (err) => {
        console.error('gate decision notification listener failed', err);
      },
    );
  }

  private shouldNotifyGate(previous: string, decision: string): boolean {
    if (previous === decision) return false;
    if (previous === VisitStatus.Pending && decision !== VisitStatus.Pending) {
      return true;
    }
    if (
      previous === VisitStatus.OnHold &&
      (decision === VisitStatus.Approved || decision === VisitStatus.Rejected)
    ) {
      return true;
    }
    return false;
  }

  private stopWatch(): void {
    this.unsub?.();
    this.unsub = null;
  }

  private canReceiveAlerts(user: AppUser): boolean {
    return (
      user.role === UserRole.SecurityOfficer ||
      user.role === UserRole.SecuritySupervisor ||
      user.role === UserRole.ITAdministrator
    );
  }

  private async requestBrowserPermission(): Promise<void> {
    if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
    try {
      await Notification.requestPermission();
    } catch {
      // Toasts still work.
    }
  }

  private alert(visitorName: string, decision: string, approvalId: string): void {
    const msg = GATE_MESSAGES[decision] ?? {
      title: 'Gate update',
      body: 'Visitor status updated.',
    };
    const title = `${msg.title} — ${visitorName}`;

    this.toast.info(`${title}: ${msg.body}`);

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const notification = new Notification(title, {
        body: msg.body,
        icon: '/assets/dessra-logo.png',
        tag: `gate-${approvalId}`,
      });
      notification.onclick = () => {
        window.focus();
        window.location.assign('/visitors');
        notification.close();
      };
    }
  }
}
