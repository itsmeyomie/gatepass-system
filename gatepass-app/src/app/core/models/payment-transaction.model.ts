export type PaymentTransactionStatus = 'initiated' | 'completed' | 'failed' | 'cancelled';
export type PaymentTransactionPurpose = 'subscription' | 'onboarding' | 'subscription+onboarding';

/**
 * Append-only log at organizations/{orgId}/paymentTransactions/{id}.
 * Doc id (== pesapalMerchantReference) is formatted `{orgId}__{timestamp}` so the
 * public IPN webhook can resolve straight to the doc with one get(), no query/index.
 */
export interface PaymentTransaction {
  id: string;
  orgId: string;
  pesapalOrderTrackingId: string | null;
  pesapalMerchantReference: string;
  purpose: PaymentTransactionPurpose;
  amountKes: number;
  currency: 'KES';
  billedUserCount: number | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  status: PaymentTransactionStatus;
  paymentMethod: string | null;
  initiatedBy: string;
  initiatedAt: Date;
  completedAt: Date | null;
  ipnReceivedAt: Date | null;
  rawStatusDescription: string | null;
}
