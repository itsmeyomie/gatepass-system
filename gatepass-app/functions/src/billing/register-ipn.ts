import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';
import * as admin from 'firebase-admin';
import { PESAPAL_CONSUMER_KEY, PESAPAL_CONSUMER_SECRET, registerIpn } from './pesapal-client';

/**
 * One-off, platform-admin-only: registers this deployment's IPN callback URL with
 * Pesapal and returns the ipn_id to store as the PESAPAL_IPN_ID secret. Pesapal's
 * IPN URL rarely changes, so this is not part of the live payment path — call it
 * once by hand after Pesapal credentials are configured.
 */
export const registerPesapalIpn = onCall(
  { secrets: [PESAPAL_CONSUMER_KEY, PESAPAL_CONSUMER_SECRET] },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Sign in required.');

    const adminSnap = await admin.firestore().collection('platformAdmins').doc(uid).get();
    if (!adminSnap.exists) {
      throw new HttpsError('permission-denied', 'Platform admin access required.');
    }

    const ipnUrl = request.data?.ipnUrl as string | undefined;
    if (!ipnUrl) {
      throw new HttpsError('invalid-argument', 'ipnUrl is required — the deployed pesapalIpnCallback function URL.');
    }

    try {
      const result = await registerIpn(PESAPAL_CONSUMER_KEY.value(), PESAPAL_CONSUMER_SECRET.value(), ipnUrl);
      logger.info(`Pesapal IPN registered: ${result.ipn_id}`);
      return result;
    } catch (err) {
      logger.error('registerPesapalIpn failed', err);
      throw new HttpsError('internal', 'Could not register IPN with Pesapal.');
    }
  },
);
