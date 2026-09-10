"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pesapalIpnCallback = void 0;
const https_1 = require("firebase-functions/v2/https");
const v2_1 = require("firebase-functions/v2");
const admin = require("firebase-admin");
const pesapal_client_1 = require("./pesapal-client");
const constants_1 = require("./constants");
/**
 * Public webhook — Pesapal calls this after a payment attempt. Never trusts the
 * callback payload for the money decision: always re-verifies against Pesapal's
 * GetTransactionStatus. Idempotent (Firestore-transaction-guarded) since Pesapal
 * is documented to sometimes deliver the same IPN more than once.
 */
exports.pesapalIpnCallback = (0, https_1.onRequest)({ secrets: [pesapal_client_1.PESAPAL_CONSUMER_KEY, pesapal_client_1.PESAPAL_CONSUMER_SECRET] }, async (req, res) => {
    const orderTrackingId = req.query['OrderTrackingId'] || req.query['orderTrackingId'];
    const merchantReference = req.query['OrderMerchantReference'] || req.query['orderMerchantReference'];
    if (!orderTrackingId || !merchantReference) {
        v2_1.logger.warn('pesapalIpnCallback missing params', req.query);
        res.status(400).send('missing params');
        return;
    }
    const orgId = merchantReference.split('__')[0];
    if (!orgId) {
        res.status(400).send('bad reference');
        return;
    }
    const db = admin.firestore();
    const txRef = db.collection('organizations').doc(orgId).collection('paymentTransactions').doc(merchantReference);
    const subRef = db.collection('organizations').doc(orgId).collection('subscription').doc('current');
    try {
        const status = await (0, pesapal_client_1.getTransactionStatus)(pesapal_client_1.PESAPAL_CONSUMER_KEY.value(), pesapal_client_1.PESAPAL_CONSUMER_SECRET.value(), orderTrackingId);
        await db.runTransaction(async (tx) => {
            const txSnap = await tx.get(txRef);
            if (!txSnap.exists) {
                v2_1.logger.warn(`pesapalIpnCallback: no transaction doc for ${merchantReference}`);
                return;
            }
            const txData = txSnap.data();
            if (txData['status'] === 'completed') {
                // Already processed — Pesapal is documented to sometimes deliver an IPN twice.
                return;
            }
            const now = admin.firestore.Timestamp.now();
            if (status.status_code === 1) {
                // COMPLETED
                tx.update(txRef, {
                    status: 'completed',
                    paymentMethod: status.payment_method,
                    completedAt: now,
                    ipnReceivedAt: now,
                    rawStatusDescription: status.status,
                });
                const subSnap = await tx.get(subRef);
                const sub = subSnap.data();
                const currentEnd = sub?.['currentPeriodEnd']?.toMillis?.();
                const base = Math.max(now.toMillis(), currentEnd ?? now.toMillis());
                const newPeriodEnd = admin.firestore.Timestamp.fromMillis(base + constants_1.SUBSCRIPTION_PERIOD_DAYS * 24 * 60 * 60 * 1000);
                const includesOnboarding = txData['purpose'] === 'subscription+onboarding';
                tx.set(subRef, {
                    status: 'active',
                    currentPeriodStart: sub?.['currentPeriodStart'] ?? now,
                    currentPeriodEnd: newPeriodEnd,
                    graceEndsAt: null,
                    lastPaymentAt: now,
                    activeUserCountAtLastInvoice: txData['billedUserCount'] ?? null,
                    onboardingFeePaid: includesOnboarding ? true : (sub?.['onboardingFeePaid'] ?? false),
                    updatedAt: now,
                }, { merge: true });
            }
            else {
                // FAILED / REVERSED / INVALID
                tx.update(txRef, {
                    status: 'failed',
                    ipnReceivedAt: now,
                    rawStatusDescription: status.status,
                });
            }
        });
        res.status(200).send('ok');
    }
    catch (err) {
        v2_1.logger.error('pesapalIpnCallback failed', err);
        // Non-200 so Pesapal retries.
        res.status(500).send('error');
    }
});
//# sourceMappingURL=ipn-callback.js.map