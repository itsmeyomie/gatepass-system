import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { Firestore, onSnapshot, orderBy, query } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { OrgContextService } from '../../core/services/org-context.service';
import { UserService } from '../../core/services/user.service';
import { PaymentTransaction } from '../../core/models';
import { paymentTransactionsCollection } from '../../core/utils/org-path.util';
import { firestoreDate } from '../../core/utils/firestore-mapper';
import { environment } from '../../../environments/environment';

export interface InitiatePaymentResult {
  redirectUrl: string;
  merchantReference: string;
}

@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly functions = inject(Functions, { optional: true });
  private readonly orgContext = inject(OrgContextService);
  private readonly userService = inject(UserService);
  private readonly destroyRef = inject(DestroyRef);

  /** Live from OrgContextService — already listens on subscription/current post-login. */
  readonly subscription = this.orgContext.subscription;

  readonly activeUserCount = computed(() => this.userService.users().filter((u) => u.active && !this.userService.isPendingInvite(u.uid)).length);

  readonly transactions = signal<PaymentTransaction[]>([]);

  private unsubTransactions: (() => void) | null = null;

  constructor() {
    effect(() => {
      const orgId = this.orgContext.orgId();
      this.unsubTransactions?.();
      this.unsubTransactions = null;
      this.transactions.set([]);
      if (orgId && this.firestore && !environment.useMockData) {
        this.startTransactionsListener(orgId);
      }
    });
    this.destroyRef.onDestroy(() => this.unsubTransactions?.());
  }

  async initiatePayment(): Promise<InitiatePaymentResult> {
    if (!this.functions) throw new Error('Payments unavailable — Firebase is not configured.');
    const call = httpsCallable<Record<string, never>, InitiatePaymentResult>(this.functions, 'initiatePesapalPayment');
    const result = await call({});
    return result.data;
  }

  private startTransactionsListener(orgId: string): void {
    if (!this.firestore) return;
    const q = query(paymentTransactionsCollection(this.firestore, orgId), orderBy('initiatedAt', 'desc'));
    this.unsubTransactions = onSnapshot(q, (snap) => {
      this.transactions.set(snap.docs.map((d) => this.mapTransaction(d.id, d.data() as Record<string, unknown>)));
    });
  }

  private mapTransaction(id: string, data: Record<string, unknown>): PaymentTransaction {
    return {
      id,
      orgId: (data['orgId'] as string) ?? '',
      pesapalOrderTrackingId: (data['pesapalOrderTrackingId'] as string) ?? null,
      pesapalMerchantReference: (data['pesapalMerchantReference'] as string) ?? id,
      purpose: (data['purpose'] as PaymentTransaction['purpose']) ?? 'subscription',
      amountKes: (data['amountKes'] as number) ?? 0,
      currency: 'KES',
      billedUserCount: (data['billedUserCount'] as number) ?? null,
      periodStart: data['periodStart'] ? firestoreDate(data['periodStart']) : null,
      periodEnd: data['periodEnd'] ? firestoreDate(data['periodEnd']) : null,
      status: (data['status'] as PaymentTransaction['status']) ?? 'initiated',
      paymentMethod: (data['paymentMethod'] as string) ?? null,
      initiatedBy: (data['initiatedBy'] as string) ?? '',
      initiatedAt: firestoreDate(data['initiatedAt']),
      completedAt: data['completedAt'] ? firestoreDate(data['completedAt']) : null,
      ipnReceivedAt: data['ipnReceivedAt'] ? firestoreDate(data['ipnReceivedAt']) : null,
      rawStatusDescription: (data['rawStatusDescription'] as string) ?? null,
    };
  }
}
