"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerPesapalIpn = void 0;
const https_1 = require("firebase-functions/v2/https");
const v2_1 = require("firebase-functions/v2");
const admin = require("firebase-admin");
const pesapal_client_1 = require("./pesapal-client");
/**
 * One-off, platform-admin-only: registers this deployment's IPN callback URL with
 * Pesapal and returns the ipn_id to store as the PESAPAL_IPN_ID secret. Pesapal's
 * IPN URL rarely changes, so this is not part of the live payment path — call it
 * once by hand after Pesapal credentials are configured.
 */
exports.registerPesapalIpn = (0, https_1.onCall)({ secrets: [pesapal_client_1.PESAPAL_CONSUMER_KEY, pesapal_client_1.PESAPAL_CONSUMER_SECRET] }, async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Sign in required.');
    const adminSnap = await admin.firestore().collection('platformAdmins').doc(uid).get();
    if (!adminSnap.exists) {
        throw new https_1.HttpsError('permission-denied', 'Platform admin access required.');
    }
    const ipnUrl = request.data?.ipnUrl;
    if (!ipnUrl) {
        throw new https_1.HttpsError('invalid-argument', 'ipnUrl is required — the deployed pesapalIpnCallback function URL.');
    }
    try {
        const result = await (0, pesapal_client_1.registerIpn)(pesapal_client_1.PESAPAL_CONSUMER_KEY.value(), pesapal_client_1.PESAPAL_CONSUMER_SECRET.value(), ipnUrl);
        v2_1.logger.info(`Pesapal IPN registered: ${result.ipn_id}`);
        return result;
    }
    catch (err) {
        v2_1.logger.error('registerPesapalIpn failed', err);
        throw new https_1.HttpsError('internal', 'Could not register IPN with Pesapal.');
    }
});
//# sourceMappingURL=register-ipn.js.map