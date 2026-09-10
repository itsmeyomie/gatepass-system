import { Subscription } from '../models';

export type AccessState = 'trial' | 'active' | 'grace' | 'locked';

/**
 * Single source of truth for lock/unlock — computed live from stored dates
 * rather than a periodically-updated `status` field, so the guard and the
 * billing page can never disagree and no scheduled sweep job is needed.
 */
export function accessState(sub: Subscription | null, now: Date = new Date()): AccessState {
  if (!sub || sub.status === 'canceled') return 'locked';
  if (now < sub.trialEndsAt) return 'trial';
  if (sub.currentPeriodEnd && now < sub.currentPeriodEnd) return 'active';
  if (sub.graceEndsAt && now < sub.graceEndsAt) return 'grace';
  return 'locked';
}

export function isAccessAllowed(sub: Subscription | null, now: Date = new Date()): boolean {
  const state = accessState(sub, now);
  return state === 'trial' || state === 'active' || state === 'grace';
}

/** The date access will actually expire, for countdown UI. */
export function currentDeadline(sub: Subscription | null, now: Date = new Date()): Date | null {
  if (!sub) return null;
  const state = accessState(sub, now);
  if (state === 'trial') return sub.trialEndsAt;
  if (state === 'active') return sub.currentPeriodEnd;
  if (state === 'grace') return sub.graceEndsAt;
  return null;
}

export function daysUntil(date: Date | null, now: Date = new Date()): number | null {
  if (!date) return null;
  return Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export function shouldShowRenewalReminder(sub: Subscription | null, reminderDays: number, now: Date = new Date()): boolean {
  const deadline = currentDeadline(sub, now);
  if (!deadline) return false;
  const days = daysUntil(deadline, now);
  return days !== null && days <= reminderDays;
}
