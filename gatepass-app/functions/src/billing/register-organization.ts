import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';
import * as admin from 'firebase-admin';
import { DEFAULT_ONBOARDING_FEE_KES, DEFAULT_PRICE_PER_USER_KES, TRIAL_DAYS } from './constants';

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'org'
  );
}

/**
 * New-company self-signup. Admin SDK, bypasses rules — the only place allowed to
 * atomically create the org + subscription + first-admin user together.
 *
 * The client creates the Firebase Auth account first, then calls this while
 * authenticated as that uid. If org creation fails here, the orphaned Auth
 * account is deleted so the same email can retry signup cleanly.
 */
export const registerOrganization = onCall<{ orgName: string; contactPhone?: string }>(async (request) => {
  const uid = request.auth?.uid;
  const email = request.auth?.token.email;
  if (!uid || !email) {
    throw new HttpsError('unauthenticated', 'Sign in required.');
  }

  const orgName = request.data.orgName?.trim();
  if (!orgName) {
    throw new HttpsError('invalid-argument', 'Company name is required.');
  }

  const db = admin.firestore();
  const baseSlug = slugify(orgName);

  try {
    const orgId = await db.runTransaction(async (tx) => {
      let candidate = baseSlug;
      let attempt = 0;
      // Bounded retry on slug collision.
      while (attempt < 8) {
        const existing = await tx.get(db.collection('organizations').doc(candidate));
        if (!existing.exists) break;
        attempt += 1;
        candidate = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
      }
      if (attempt >= 8) {
        throw new HttpsError('already-exists', 'Could not allocate a unique organization id. Try a different company name.');
      }

      const now = admin.firestore.Timestamp.now();
      const trialEndsAt = admin.firestore.Timestamp.fromMillis(now.toMillis() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

      tx.set(db.collection('organizations').doc(candidate), {
        name: orgName,
        slug: candidate,
        contactEmail: email,
        contactPhone: request.data.contactPhone?.trim() || null,
        status: 'active',
        createdAt: now,
        createdBy: uid,
      });

      tx.set(db.collection('organizations').doc(candidate).collection('subscription').doc('current'), {
        orgId: candidate,
        orgName,
        status: 'trialing',
        planCode: 'standard-per-user',
        pricePerUserKes: DEFAULT_PRICE_PER_USER_KES,
        onboardingFeeKes: DEFAULT_ONBOARDING_FEE_KES,
        onboardingFeePaid: false,
        trialStartedAt: now,
        trialEndsAt,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        graceEndsAt: null,
        lastPaymentAt: null,
        activeUserCountAtLastInvoice: null,
        updatedAt: now,
      });

      tx.set(db.collection('users').doc(uid), {
        orgId: candidate,
        fullName: orgName + ' Admin',
        email,
        role: 'IT Administrator',
        department: null,
        phone: request.data.contactPhone?.trim() || null,
        active: true,
        createdAt: now,
      });

      return candidate;
    });

    logger.info(`Organization registered: ${orgId} by ${email}`);
    return { orgId };
  } catch (err) {
    // Clean up the orphaned Auth account so the same email can retry.
    await admin.auth().deleteUser(uid).catch(() => undefined);
    if (err instanceof HttpsError) throw err;
    logger.error('registerOrganization failed', err);
    throw new HttpsError('internal', 'Could not create your organization. Please try again.');
  }
});
