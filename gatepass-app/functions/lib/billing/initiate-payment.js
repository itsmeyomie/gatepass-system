"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.initiatePesapalPayment = void 0;
const https_1 = require("firebase-functions/v2/https");
const v2_1 = require("firebase-functions/v2");
const admin = require("firebase-admin");
const pesapal_client_1 = require("./pesapal-client");
/**
 * Starts a Pesapal checkout for the caller's own organization. Server-side
 * re-verifies the caller is that org's IT Administrator by reading their own
 * users/{uid} doc — never trusts a client-supplied orgId or role.
 */
exports.initiatePesapalPayment = (0, https_1.onCall)({ secrets: [pesapal_client_1.PESAPAL_CONSUMER_KEY, pesapal_client_1.PESAPAL_CONSUMER_SECRET, pesapal_client_1.PESAPAL_IPN_ID] }, async (request) => {
    const uid = request.auth?.uid;
    const email = request.auth?.token.email;
    if (!uid || !email)
        throw new https_1.HttpsError('unauthenticated', 'Sign in required.');
    const db = admin.firestore();
    const userSnap = await db.collection('users').doc(uid).get();
    if (!userSnap.exists)
        throw new https_1.HttpsError('permission-denied', 'No profile found.');
    const userData = userSnap.data();
    if (userData['role'] !== 'IT Administrator') {
        throw new https_1.HttpsError('permission-denied', 'Only an IT Administrator can manage billing.');
    }
    const orgId = userData['orgId'];
    if (!orgId)
        throw new https_1.HttpsError('failed-precondition', 'No organization on this account.');
    const subRef = db.collection('organizations').doc(orgId).collection('subscription').doc('current');
    const subSnap = await subRef.get();
    if (!subSnap.exists)
        throw new https_1.HttpsError('failed-precondition', 'No subscription found for this organization.');
    const sub = subSnap.data();
    const activeUsersSnap = await db.collection('users').where('orgId', '==', orgId).where('active', '==', true).get();
    const activeUserCount = activeUsersSnap.size;
    const pricePerUser = sub['pricePerUserKes'];
    const onboardingFee = sub['onboardingFeeKes'];
    const onboardingFeePaid = sub['onboardingFeePaid'] === true;
    const monthly = activeUserCount * pricePerUser;
    const amount = monthly + (onboardingFeePaid ? 0 : onboardingFee);
    if (amount <= 0) {
        throw new https_1.HttpsError('failed-precondition', 'Nothing to charge — no active users.');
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
    const projectId = admin.app().options.projectId;
    const callbackUrl = `https://${projectId}.web.app/billing/callback`;
    try {
        const order = await (0, pesapal_client_1.submitOrder)(pesapal_client_1.PESAPAL_CONSUMER_KEY.value(), pesapal_client_1.PESAPAL_CONSUMER_SECRET.value(), {
            id: merchantReference,
            currency: 'KES',
            amount,
            description: `Dessra GatePass — ${activeUserCount} user${activeUserCount === 1 ? '' : 's'}${onboardingFeePaid ? '' : ' + onboarding'}`,
            callback_url: callbackUrl,
            notification_id: pesapal_client_1.PESAPAL_IPN_ID.value(),
            billing_address: { email_address: email },
        });
        if (order.error) {
            await txRef.update({ status: 'failed', rawStatusDescription: order.error.message });
            throw new https_1.HttpsError('internal', `Pesapal: ${order.error.message}`);
        }
        await txRef.update({ pesapalOrderTrackingId: order.order_tracking_id });
        return { redirectUrl: order.redirect_url, merchantReference };
    }
    catch (err) {
        await txRef.update({ status: 'failed' }).catch(() => undefined);
        if (err instanceof https_1.HttpsError)
            throw err;
        v2_1.logger.error('initiatePesapalPayment failed', err);
        throw new https_1.HttpsError('internal', 'Could not start payment with Pesapal.');
    }
});
//# sourceMappingURL=initiate-payment.js.map