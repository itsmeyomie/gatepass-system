import { DestroyRef, Injectable, effect, inject } from '@angular/core';
import { Firestore, Unsubscribe, onSnapshot, orderBy, query } from '@angular/fire/firestore';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';
import { AppUser, UserRole, VisitStatus } from '../models';
import { environment } from '../../../environments/environment';
import { departmentsMatch, normalizeDepartment } from '../utils/department.util';
import { orgCollection } from '../utils/org-path.util';

/**
 * Spark-plan web alerts: listens to Firestore approvals while signed in and
 * raises in-app toasts + browser notifications (no Cloud Functions required).
 */
@Injectable({ providedIn: 'root' })
export class ApprovalNotificationService {
  private readonly auth = inject(AuthService);
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private unsub: Unsubscribe | null = null;
  private knownIds = new Set<string>();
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
    this.knownIds.clear();
    this.bootstrapped = false;

    if (!user || !this.useFirestore() || !this.canReceiveAlerts(user)) {
      return;
    }

    if (user.role === UserRole.DepartmentOfficer && !user.department?.trim()) {
      this.toast.warning(
        'Your account has no department assigned. Ask IT to set your department in User Management.',
      );
    }

    void this.requestBrowserPermission(user);

    const approvalsQ = query(
      orgCollection(this.firestore!, user.orgId, 'approvals'),
      orderBy('requestedAt', 'desc'),
    );

    this.unsub = onSnapshot(
      approvalsQ,
      (snapshot) => {
        const pending = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            return {
              id: docSnap.id,
              visitorName: (data['visitorName'] as string) ?? 'Visitor',
              department: normalizeDepartment(data['department'] as string),
              decision: (data['decision'] as string) ?? VisitStatus.Pending,
            };
          })
          .filter((item) => item.decision === VisitStatus.Pending)
          .filter((item) => this.appliesToUser(item.department, user));

        if (this.bootstrapped) {
          pending
            .filter((item) => !this.knownIds.has(item.id))
            .forEach((item) => this.alert(user, item.visitorName, item.department, item.id));
        } else {
          this.bootstrapped = true;
        }

        this.knownIds.clear();
        pending.forEach((item) => this.knownIds.add(item.id));
      },
      (err) => {
        console.error('approval notification listener failed', err);
        this.toast.error('Could not listen for approval alerts. Check Firestore rules and refresh.');
      },
    );
  }

  private stopWatch(): void {
    this.unsub?.();
    this.unsub = null;
  }

  private canReceiveAlerts(user: AppUser): boolean {
    return (
      user.role === UserRole.DepartmentOfficer ||
      user.role === UserRole.ITAdministrator ||
      user.role === UserRole.SecuritySupervisor ||
      user.role === UserRole.Management
    );
  }

  private appliesToUser(approvalDepartment: string, user: AppUser): boolean {
    if (user.role !== UserRole.DepartmentOfficer) return true;
    if (!user.department?.trim()) return true;
    return departmentsMatch(approvalDepartment, user.department);
  }

  private async requestBrowserPermission(user: AppUser): Promise<void> {
    if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
    if (!this.canReceiveAlerts(user)) return;
    try {
      await Notification.requestPermission();
    } catch {
      // User dismissed the prompt — toasts still work.
    }
  }

  private alert(user: AppUser, visitorName: string, department: string, approvalId: string): void {
    const title =
      user.role === UserRole.DepartmentOfficer
        ? 'Visitor approval needed'
        : `New visitor — ${department}`;
    const body = `${visitorName} is waiting for approval`;

    this.toast.info(`${title}: ${body}`);

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const notification = new Notification(title, {
        body,
        icon: '/assets/dessra-logo.png',
        tag: approvalId,
      });
      notification.onclick = () => {
        window.focus();
        window.location.assign('/approvals');
        notification.close();
      };
    }
  }
}
