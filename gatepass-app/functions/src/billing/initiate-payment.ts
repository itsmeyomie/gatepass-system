import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';
import * as admin from 'firebase-admin';
import { PESAPAL_CONSUMER_KEY, PESAPAL_CONSUMER_SECRET, PESAPAL_IPN_ID, submitOrder } from './pesapal-client';

/**
 * Starts a Pesapal checkout for the caller's own organization. Server-side
 * re-verifies the caller is that org's IT Administrator by reading their own
 * users/{uid} doc — never trusts a client-supplied orgId or role.
 */
export const initiatePesapalPayment = onCall(
  { secrets: [PESAPAL_CONSUMER_KEY, PESAPAL_CONSUMER_SECRET, PESAPAL_IPN_ID] },
  async (request) => {
    const uid = request.auth?.uid;
    const email = request.auth?.token.email;
    if (!uid || !email) throw new HttpsError('unauthenticated', 'Sign in required.');

    const db = admin.firestore();
    const userSnap = await db.collection('users').doc(uid).get();
    if (!userSnap.exists) throw new HttpsError('permission-denied', 'No profile found.');
    const userData = userSnap.data()!;
    if (userData['role'] !== 'IT Administrator') {
      throw new HttpsError('permission-denied', 'Only an IT Administrator can manage billing.');
    }
    const orgId = userData['orgId'] as string;
    if (!orgId) throw new HttpsError('failed-precondition', 'No organization on this account.');

    const subRef = db.collection('organizations').doc(orgId).collection('subscription').doc('current');
    const subSnap = await subRef.get();
    if (!subSnap.exists) throw new HttpsError('failed-precondition', 'No subscription found for this organization.');
    const sub = subSnap.data()!;

    const activeUsersSnap = await db.collection('users').where('orgId', '==', orgId).where('active', '==', true).get();
    const activeUserCount = activeUsersSnap.size;

    const pricePerUser = sub['pricePerUserKes'] as number;
    const onboardingFee = sub['onboardingFeeKes'] as number;
    const onboardingFeePaid = sub['onboardingFeePaid'] === true;

    const monthly = activeUserCount * pricePerUser;
    const amount = monthly + (onboardingFeePaid ? 0 : onboardingFee);
    if (amount <= 0) {
      throw new HttpsError('failed-precondition', 'Nothing to charge — no active users.');
    }

    const merchantReference = `${orgId}__${Date.now()}`;
    const txRef = db.collection('organizations').doc(orgId).collection('paymentTransactions').doc(merchantReference);

    await txRef.set({
      orgId,
      pesapalOrderTrackingId: null,
      pesapalMerchantReference: merchantReference,
      purpose: onboardingFeePaid ? 'subscription' : 'subscription+onboarding',
      amountKes: amount,
      currency: 'KES',
      billedUserCount: activeUserCount,
      periodStart: null,
      periodEnd: null,
      status: 'initiated',
      paymentMethod: null,
      initiatedBy: uid,
      initiatedAt: admin.firestore.FieldValue.serverTimestamp(),
      completedAt: null,
      ipnReceivedAt: null,
      rawStatusDescription: null,
    });

    const projectId = admin.app().options.projectId as string;
    const callbackUrl = `https://${projectId}.web.app/billing/callback`;

    try {
      const order = await submitOrder(PESAPAL_CONSUMER_KEY.value(), PESAPAL_CONSUMER_SECRET.value(), {
        id: merchantReference,
        currency: 'KES',
        amount,
        description: `Dessra GatePass — ${activeUserCount} user${activeUserCount === 1 ? '' : 's'}${onboardingFeePaid ? '' : ' + onboarding'}`,
        callback_url: callbackUrl,
        notification_id: PESAPAL_IPN_ID.value(),
        billing_address: { email_address: email },
      });

      if (order.error) {
        await txRef.update({ status: 'failed', rawStatusDescription: order.error.message });
        throw new HttpsError('internal', `Pesapal: ${order.error.message}`);
      }

      await txRef.update({ pesapalOrderTrackingId: order.order_tracking_id });
      return { redirectUrl: order.redirect_url, merchantReference };
    } catch (err) {
      await txRef.update({ status: 'failed' }).catch(() => undefined);
      if (err instanceof HttpsError) throw err;
      logger.error('initiatePesapalPayment failed', err);
      throw new HttpsError('internal', 'Could not start payment with Pesapal.');
    }
  },
);
