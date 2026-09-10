import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BillingService } from './billing.service';
import { ToastService } from '../../core/services/toast.service';
import { accessState, currentDeadline, daysUntil } from '../../core/utils/subscription-state.util';
import { RENEWAL_REMINDER_DAYS } from '../../core/models';

@Component({
  selector: 'app-billing',
  imports: [CommonModule],
  templateUrl: './billing.html',
  styleUrl: './billing.scss',
})
export class Billing {
  private readonly billing = inject(BillingService);
  private readonly toast = inject(ToastService);

  readonly subscription = this.billing.subscription;
  readonly activeUserCount = this.billing.activeUserCount;
  readonly transactions = this.billing.transactions;
  readonly paying = signal(false);

  readonly monthlyAmount = computed(() => {
    const sub = this.subscription();
    if (!sub) return 0;
    return this.activeUserCount() * sub.pricePerUserKes;
  });

  readonly amountDue = computed(() => {
    const sub = this.subscription();
    if (!sub) return 0;
    return this.monthlyAmount() + (sub.onboardingFeePaid ? 0 : sub.onboardingFeeKes);
  });

  readonly state = computed(() => accessState(this.subscription()));

  readonly deadline = computed(() => currentDeadline(this.subscription()));
  readonly daysLeft = computed(() => daysUntil(this.deadline()));
  readonly showReminder = computed(() => {
    const days = this.daysLeft();
    return days !== null && days <= RENEWAL_REMINDER_DAYS;
  });

  readonly reminderDays = RENEWAL_REMINDER_DAYS;

  async payNow(): Promise<void> {
    this.paying.set(true);
    try {
      const { redirectUrl } = await this.billing.initiatePayment();
      window.location.href = redirectUrl;
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Unable to start payment.');
      this.paying.set(false);
    }
  }
}
