import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { ApprovalNotificationService } from './core/services/approval-notification.service';
import { GateDecisionNotificationService } from './core/services/gate-decision-notification.service';
import { ToastContainer } from './shared/toast/toast-container';
import { Spinner } from './shared/spinner/spinner';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastContainer, Spinner],
  template: `
    @if (!authReady()) {
      <app-spinner [overlay]="true" label="Initializing…" />
    }
    <router-outlet />
    <app-toast-container />
  `,
})
export class App {
  private readonly auth = inject(AuthService);
  /** Starts Firestore approval alerts for signed-in approver roles. */
  private readonly _approvalAlerts = inject(ApprovalNotificationService);
  /** Notifies security when gate decisions change (including release from hold). */
  private readonly _gateAlerts = inject(GateDecisionNotificationService);
  readonly authReady = this.auth.authReady;
}
