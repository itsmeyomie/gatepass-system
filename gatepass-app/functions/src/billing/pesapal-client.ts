/**
 * Minimal Pesapal API v3 client. Sandbox base URL by default — swap
 * PESAPAL_BASE_URL to https://pay.pesapal.com/v3 for production once real
 * credentials are set via `firebase functions:secrets:set`.
 *
 * Uses Node 20's built-in global fetch — no extra npm dependency.
 */
import { defineSecret } from 'firebase-functions/params';

export const PESAPAL_CONSUMER_KEY = defineSecret('PESAPAL_CONSUMER_KEY');
export const PESAPAL_CONSUMER_SECRET = defineSecret('PESAPAL_CONSUMER_SECRET');
export const PESAPAL_IPN_ID = defineSecret('PESAPAL_IPN_ID');

const PESAPAL_BASE_URL = 'https://cybqa.pesapal.com/pesapalv3';

let cachedToken: { token: string; expiresAt: number } | null = null;

export interface PesapalOrderRequest {
  id: string;
  currency: 'KES';
  amount: number;
  description: string;
  callback_url: string;
  notification_id: string;
  billing_address: {
    email_address: string;
    phone_number?: string;
    first_name?: string;
    last_name?: string;
  };
}

export interface PesapalOrderResponse {
  order_tracking_id: string;
  redirect_url: string;
  error?: { error_type: string; code: string; message: string } | null;
  status: string;
}

export interface PesapalTransactionStatus {
  payment_method: string | null;
  amount: number;
  status_code: number; // 0=INVALID, 1=COMPLETED, 2=FAILED, 3=REVERSED
  status: string;
  merchant_reference: string;
  order_tracking_id: string;
  description: string;
}

async function getAccessToken(consumerKey: string, consumerSecret: string): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 30_000) {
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
  const data = (await response.json()) as { token: string; expiryDate: string };
  cachedToken = { token: data.token, expiresAt: new Date(data.expiryDate).getTime() };
  return data.token;
}

export async function registerIpn(
  consumerKey: string,
  consumerSecret: string,
  ipnUrl: string,
): Promise<{ ipn_id: string }> {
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
  return response.json() as Promise<{ ipn_id: string }>;
}

export async function submitOrder(
  consumerKey: string,
  consumerSecret: string,
  order: PesapalOrderRequest,
): Promise<PesapalOrderResponse> {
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
  return response.json() as Promise<PesapalOrderResponse>;
}

export async function getTransactionStatus(
  consumerKey: string,
  consumerSecret: string,
  orderTrackingId: string,
): Promise<PesapalTransactionStatus> {
  const token = await getAccessToken(consumerKey, consumerSecret);
  const response = await fetch(
    `${PESAPAL_BASE_URL}/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(orderTrackingId)}`,
    {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    },
  );
  if (!response.ok) {
    throw new Error(`Pesapal status check failed: ${response.status}`);
  }
  return response.json() as Promise<PesapalTransactionStatus>;
}
