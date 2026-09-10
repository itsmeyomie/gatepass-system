import { Injectable, signal } from '@angular/core';
import { Firestore, onSnapshot, Unsubscribe } from '@angular/fire/firestore';
import { Subscription } from '../models';
import { subscriptionDoc } from '../utils/org-path.util';
import { firestoreDate } from '../utils/firestore-mapper';

/**
 * Holds the signed-in user's tenant context (orgId + live subscription state).
 *
 * Deliberately dependency-free (no AuthService/UserService injection) — AuthService
 * already imports UserService, so a domain service reaching back into AuthService
 * for org context would risk an Angular DI cycle. AuthService populates this
 * service directly after resolving a profile; every domain service injects
 * OrgContextService instead of AuthService when it only needs `orgId`.
 */
@Injectable({ providedIn: 'root' })
export class OrgContextService {
  readonly orgId = signal<string | null>(null);
  readonly subscription = signal<Subscription | null>(null);

  private unsubSubscription: Unsubscribe | null = null;

  /** Called by AuthService once a tenant profile resolves (or null on logout). */
  setOrg(firestore: Firestore | null, orgId: string | null): void {
    this.unsubSubscription?.();
    this.unsubSubscription = null;
    this.orgId.set(orgId);
    this.subscription.set(null);

    if (!orgId || !firestore) return;

    this.unsubSubscription = onSnapshot(
      subscriptionDoc(firestore, orgId),
      (snap) => {
        if (!snap.exists()) {
          this.subscription.set(null);
          return;
        }
        this.subscription.set(this.mapSubscription(snap.data() as Record<string, unknown>));
      },
      (err) => console.error('subscription listener failed', err),
    );
  }

  private mapSubscription(data: Record<string, unknown>): Subscription {
    return {
      orgId: (data['orgId'] as string) ?? '',
      orgName: (data['orgName'] as string) ?? '',
      status: (data['status'] as Subscription['status']) ?? 'trialing',
      planCode: 'standard-per-user',
      pricePerUserKes: (data['pricePerUserKes'] as number) ?? 1000,
      onboardingFeeKes: (data['onboardingFeeKes'] as number) ?? 80000,
      onboardingFeePaid: data['onboardingFeePaid'] === true,
      trialStartedAt: firestoreDate(data['trialStartedAt']),
      trialEndsAt: firestoreDate(data['trialEndsAt']),
      currentPeriodStart: data['currentPeriodStart'] ? firestoreDate(data['currentPeriodStart']) : null,
      currentPeriodEnd: data['currentPeriodEnd'] ? firestoreDate(data['currentPeriodEnd']) : null,
      graceEndsAt: data['graceEndsAt'] ? firestoreDate(data['graceEndsAt']) : null,
      lastPaymentAt: data['lastPaymentAt'] ? firestoreDate(data['lastPaymentAt']) : null,
      activeUserCountAtLastInvoice: (data['activeUserCountAtLastInvoice'] as number) ?? null,
      updatedAt: firestoreDate(data['updatedAt']),
    };
  }
}
