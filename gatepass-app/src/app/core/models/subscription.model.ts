/**
 * `status` is advisory/display only — actual lock/unlock is computed live from the
 * date fields (see core/utils/subscription-state.util.ts) so there's no scheduled
 * job required to flip it at the exact expiry moment.
 */
export type SubscriptionStatus = 'trialing' | 'active' | 'grace' | 'expired' | 'canceled';

/** Singleton doc at organizations/{orgId}/subscription/current. */
export interface Subscription {
  orgId: string;
  orgName: string;
  status: SubscriptionStatus;
  planCode: 'standard-per-user';
  pricePerUserKes: number;
  onboardingFeeKes: number;
  onboardingFeePaid: boolean;
  trialStartedAt: Date;
  trialEndsAt: Date;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  /** Set once currentPeriodEnd lapses; hard lockout only after this passes too. */
  graceEndsAt: Date | null;
  lastPaymentAt: Date | null;
  activeUserCountAtLastInvoice: number | null;
  updatedAt: Date;
}

export const DEFAULT_PRICE_PER_USER_KES = 1000;
export const DEFAULT_ONBOARDING_FEE_KES = 80000;
export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 7;
export const RENEWAL_REMINDER_DAYS = 5;
