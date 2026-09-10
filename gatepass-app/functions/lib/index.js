"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onApprovalDecision = exports.onVisitorRegistered = exports.provisionAppUser = exports.pesapalIpnCallback = exports.initiatePesapalPayment = exports.registerPesapalIpn = exports.registerOrganization = void 0;
/**
 * Cloud Functions for the Dessra Smart Gate System.
 *
 * Deploy: cd functions && npm install && npm run deploy
 */
const firestore_1 = require("firebase-functions/v2/firestore");
const v2_1 = require("firebase-functions/v2");
const admin = require("firebase-admin");
admin.initializeApp();
const db = admin.firestore();
var register_organization_1 = require("./billing/register-organization");
Object.defineProperty(exports, "registerOrganization", { enumerable: true, get: function () { return register_organization_1.registerOrganization; } });
var register_ipn_1 = require("./billing/register-ipn");
Object.defineProperty(exports, "registerPesapalIpn", { enumerable: true, get: function () { return register_ipn_1.registerPesapalIpn; } });
var initiate_payment_1 = require("./billing/initiate-payment");
Object.defineProperty(exports, "initiatePesapalPayment", { enumerable: true, get: function () { return initiate_payment_1.initiatePesapalPayment; } });
var ipn_callback_1 = require("./billing/ipn-callback");
Object.defineProperty(exports, "pesapalIpnCallback", { enumerable: true, get: function () { return ipn_callback_1.pesapalIpnCallback; } });
async function collectFcmTokens(orgId, role, department) {
    let query = db
        .collection('users')
        .where('orgId', '==', orgId)
        .where('role', '==', role)
        .where('active', '==', true);
    if (department) {
        query = query.where('department', '==', department);
    }
    const snap = await query.get();
    const tokens = new Set();
    snap.docs.forEach((doc) => {
        const data = doc.data();
        const list = data['fcmTokens'];
        if (Array.isArray(list)) {
            list.forEach((t) => {
                if (typeof t === 'string' && t.length > 0)
                    tokens.add(t);
            });
        }
    });
    return [...tokens];
}
async function sendPush(tokens, title, body, data) {
    if (!tokens.length) {
        v2_1.logger.info('No FCM tokens for notification', data);
        return;
    }
    const response = await admin.messaging().sendEachForMulticast({
        tokens,
        notification: { title, body },
        data,
        android: { priority: 'high', notification: { channelId: 'gatepass_approvals' } },
    });
    v2_1.logger.info(`FCM sent: ${response.successCount} ok, ${response.failureCount} failed`);
}
/**
 * When IT Admin creates a user doc with pendingPassword, provision Firebase Auth.
 */
exports.provisionAppUser = (0, firestore_1.onDocumentWritten)('users/{userId}', async (event) => {
    const uid = event.params.userId;
    if (!event.data?.after.exists) {
        try {
            await admin.auth().deleteUser(uid);
        }
        catch {
            /* user may not exist in Auth */
        }
        return;
    }
    const after = event.data.after.data();
    if (!after)
        return;
    if (after['pendingPassword']) {
        const password = String(after['pendingPassword']);
        const email = String(after['email'] ?? '');
        const displayName = String(after['fullName'] ?? '');
        try {
            await admin.auth().getUser(uid);
            await admin.auth().updateUser(uid, { email, password, displayName });
        }
        catch (e) {
            const code = e?.code;
            if (code === 'auth/user-not-found') {
                await admin.auth().createUser({ uid, email, password, displayName });
            }
            else {
                throw e;
            }
        }
        await event.data.after.ref.update({
            pendingPassword: admin.firestore.FieldValue.delete(),
            authProvisioned: true,
        });
        v2_1.logger.info(`Auth provisioned for ${email}`);
        return;
    }
    if (after['active'] === false) {
        await admin.auth().updateUser(uid, { disabled: true }).catch(() => undefined);
    }
    else if (after['active'] === true) {
        await admin.auth().updateUser(uid, { disabled: false }).catch(() => undefined);
    }
});
/**
 * New visitor → create approval + notify department head(s).
 * Tenant-scoped: visitors/approvals live under organizations/{orgId}/...
 */
exports.onVisitorRegistered = (0, firestore_1.onDocumentCreated)('organizations/{orgId}/visitors/{visitorId}', async (event) => {
    const visitor = event.data?.data();
    if (!visitor)
        return;
    const orgId = event.params.orgId;
    const visitorId = event.params.visitorId;
    const department = String(visitor['department'] ?? '');
    await db.collection('organizations').doc(orgId).collection('approvals').add({
        visitorId,
        visitorName: visitor['fullName'],
        department,
        personVisited: visitor['personVisited'],
        purpose: visitor['purpose'],
        decision: 'Pending',
        requestedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    const tokens = await collectFcmTokens(orgId, 'Department Officer', department);
    await sendPush(tokens, 'Visitor approval needed', `${visitor['fullName']} → ${department}`, { type: 'approval_new', orgId, visitorId, department });
    v2_1.logger.info(`Approval routed to ${department} in ${orgId}`);
});
/**
 * Approval decision → mirror visitor status + notify security.
 * Tenant-scoped: visitors/approvals live under organizations/{orgId}/...
 */
exports.onApprovalDecision = (0, firestore_1.onDocumentUpdated)('organizations/{orgId}/approvals/{approvalId}', async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after)
        return;
    if (before['decision'] === after['decision'])
        return;
    const orgId = event.params.orgId;
    await db
        .collection('organizations')
        .doc(orgId)
        .collection('visitors')
        .doc(String(after['visitorId']))
        .update({
        status: after['decision'],
        ...(after['decision'] === 'Approved' ? { checkInTime: admin.firestore.FieldValue.serverTimestamp() } : {}),
    });
    const tokens = await collectFcmTokens(orgId, 'Security Officer');
    await sendPush(tokens, `Visitor ${after['decision']}`, `${after['visitorName']} — ${after['department']}`, {
        type: 'approval_decided',
        orgId,
        approvalId: event.params.approvalId,
        visitorId: String(after['visitorId'] ?? ''),
        decision: String(after['decision'] ?? ''),
    });
    v2_1.logger.info(`Visitor ${after['visitorName']} → ${after['decision']} in ${orgId}`);
});
//# sourceMappingURL=index.js.map