import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Firestore, onSnapshot } from '@angular/fire/firestore';
import { OrgContextService } from '../../../core/services/org-context.service';
import { paymentTransactionDoc } from '../../../core/utils/org-path.util';
import { environment } from '../../../../environments/environment';

type CallbackState = 'verifying' | 'completed' | 'failed' | 'timeout';

@Component({
  selector: 'app-billing-callback',
  imports: [],
  templateUrl: './billing-callback.html',
  styleUrl: './billing-callback.scss',
})
export class BillingCallback implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly orgContext = inject(OrgContextService);
  private readonly destroyRef = inject(DestroyRef);

  readonly state = signal<CallbackState>('verifying');

  ngOnInit(): void {
    const merchantReference = this.route.snapshot.queryParamMap.get('OrderMerchantReference');
    const orgId = this.orgContext.orgId();

    if (!merchantReference || !orgId || !this.firestore || environment.useMockData) {
      this.state.set('failed');
      return;
    }

    const timeoutId = window.setTimeout(() => {
      if (this.state() === 'verifying') this.state.set('timeout');
    }, 30_000);

    const unsub = onSnapshot(paymentTransactionDoc(this.firestore, orgId, merchantReference), (snap) => {
      if (!snap.exists()) return;
      const status = snap.data()['status'] as string;
      if (status === 'completed') {
        window.clearTimeout(timeoutId);
        this.state.set('completed');
      } else if (status === 'failed' || status === 'cancelled') {
        window.clearTimeout(timeoutId);
        this.state.set('failed');
      }
    });

    this.destroyRef.onDestroy(() => {
      window.clearTimeout(timeoutId);
      unsub();
    });
  }

  backToBilling(): void {
    void this.router.navigateByUrl('/billing');
  }
}
