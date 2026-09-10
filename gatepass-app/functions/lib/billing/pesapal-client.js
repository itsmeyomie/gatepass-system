"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PESAPAL_IPN_ID = exports.PESAPAL_CONSUMER_SECRET = exports.PESAPAL_CONSUMER_KEY = void 0;
exports.registerIpn = registerIpn;
exports.submitOrder = submitOrder;
exports.getTransactionStatus = getTransactionStatus;
/**
 * Minimal Pesapal API v3 client. Sandbox base URL by default — swap
 * PESAPAL_BASE_URL to https://pay.pesapal.com/v3 for production once real
 * credentials are set via `firebase functions:secrets:set`.
 *
 * Uses Node 20's built-in global fetch — no extra npm dependency.
 */
const params_1 = require("firebase-functions/params");
exports.PESAPAL_CONSUMER_KEY = (0, params_1.defineSecret)('PESAPAL_CONSUMER_KEY');
exports.PESAPAL_CONSUMER_SECRET = (0, params_1.defineSecret)('PESAPAL_CONSUMER_SECRET');
exports.PESAPAL_IPN_ID = (0, params_1.defineSecret)('PESAPAL_IPN_ID');
const PESAPAL_BASE_URL = 'https://cybqa.pesapal.com/pesapalv3';
let cachedToken = null;
async function getAccessToken(consumerKey, consumerSecret) {
    const now = Date.now();
    if (cachedToken && cachedToken.expiresAt > now + 30000) {
        return cachedToken.token;
    }
    const response = await fetch(`${PESAPAL_BASE_URL}/api/Auth/RequestToken`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ consumer_key: consumerKey, consumer_secret: consumerSecret }),
    });
    if (!response.ok) {
        throw new Error(`Pesapal auth failed: ${response.status}`);
    }
    const data = (await response.json());
    cachedToken = { token: data.token, expiresAt: new Date(data.expiryDate).getTime() };
    return data.token;
}
async function registerIpn(consumerKey, consumerSecret, ipnUrl) {
    const token = await getAccessToken(consumerKey, consumerSecret);
    const response = await fetch(`${PESAPAL_BASE_URL}/api/URLSetup/RegisterIPN`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ url: ipnUrl, ipn_notification_type: 'GET' }),
    });
    if (!response.ok) {
        throw new Error(`Pesapal IPN registration failed: ${response.status}`);
    }
    return response.json();
}
async function submitOrder(consumerKey, consumerSecret, order) {
    const token = await getAccessToken(consumerKey, consumerSecret);
    const response = await fetch(`${PESAPAL_BASE_URL}/api/Transactions/SubmitOrderRequest`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(order),
    });
    if (!response.ok) {
        throw new Error(`Pesapal order submission failed: ${response.status}`);
    }
    return response.json();
}
async function getTransactionStatus(consumerKey, consumerSecret, orderTrackingId) {
    const token = await getAccessToken(consumerKey, consumerSecret);
    const response = await fetch(`${PESAPAL_BASE_URL}/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(orderTrackingId)}`, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
        throw new Error(`Pesapal status check failed: ${response.status}`);
    }
    return response.json();
}
//# sourceMappingURL=pesapal-client.js.map