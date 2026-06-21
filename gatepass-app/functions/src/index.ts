/**
 * Cloud Functions for the Dessra Smart Gate System (BRD §9 - Firebase Cloud Functions).
 *
 * These are reference implementations for the server-side automation described
 * in the BRD. Deploy with `firebase deploy --only functions` after installing
 * dependencies in this folder (`cd functions && npm install`).
 */
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions/v2';
import * as admin from 'firebase-admin';

admin.initializeApp();

/**
 * BRD §5.2 - Route approval requests to departments and notify representatives.
 * Fires when a new visitor is registered and creates a matching approval record.
 */
export const onVisitorRegistered = onDocumentCreated('visitors/{visitorId}', async (event) => {
  const visitor = event.data?.data();
  if (!visitor) return;

  await admin.firestore().collection('approvals').add({
    visitorId: event.params.visitorId,
    visitorName: visitor['fullName'],
    department: visitor['department'],
    personVisited: visitor['personVisited'],
    purpose: visitor['purpose'],
    decision: 'Pending',
    requestedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  logger.info(`Approval request routed to department: ${visitor['department']}`);
  // TODO: integrate email / SMS / WhatsApp notifications (BRD §11 - Future Enhancements).
});

/**
 * BRD §5.2 - Notify security upon approval decision.
 */
export const onApprovalDecision = onDocumentUpdated('approvals/{approvalId}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;
  if (before['decision'] === after['decision']) return;

  // Mirror the decision back onto the visitor record.
  await admin.firestore().doc(`visitors/${after['visitorId']}`).update({
    status: after['decision'],
  });

  logger.info(`Visitor ${after['visitorName']} -> ${after['decision']}`);
});
