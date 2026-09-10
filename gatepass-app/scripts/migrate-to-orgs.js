#!/usr/bin/env node
/**
 * One-time migration: restructures the existing flat, single-tenant Firestore
 * collections into the multi-tenant organizations/{orgId}/... layout, treating
 * whatever data currently exists as the first tenant on Upstack Smart Gate System.
 *
 * Edit ORG_ID/ORG_NAME/ORG_EMAIL below to match the real company this data
 * belongs to before running.
 *
 * This is a LOCAL, MANUAL, one-shot script — never a deployed Cloud Function.
 * It does NOT delete the old flat collections; that is a separate, deliberate
 * step you take by hand only after verifying the migrated data.
 *
 * Usage:
 *   cd scripts
 *   npm install
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccountKey.json node migrate-to-orgs.js
 *
 * Get a service account key from:
 *   Firebase Console → Project Settings → Service Accounts → Generate new private key
 * Never commit that key file.
 */
const admin = require('firebase-admin');

const ORG_ID = 'acme-logistics';
const ORG_NAME = 'Acme Logistics Ltd';
const ORG_EMAIL = 'admin@acmelogistics.com';
const FLAT_COLLECTIONS = [
  'visitors',
  'approvals',
  'vehicles',
  'employees',
  'suppliers',
  'gatePasses',
  'companyCars',
  'companyCarLogs',
  'plateCaptures',
];
const BATCH_SIZE = 450; // stay under Firestore's 500-write batch cap

admin.initializeApp({ credential: admin.credential.applicationDefault() });
const db = admin.firestore();

async function main() {
  console.log(`Migrating flat collections into organizations/${ORG_ID}/...`);

  const orgRef = db.collection('organizations').doc(ORG_ID);
  const existing = await orgRef.get();
  if (existing.exists) {
    console.log(`organizations/${ORG_ID} already exists — aborting (idempotency guard).`);
    console.log('If you need to re-run, delete that org doc first and confirm you understand the consequences.');
    return;
  }

  // Find an existing IT Administrator to attribute createdBy to.
  const adminSnap = await db.collection('users').where('role', '==', 'IT Administrator').limit(1).get();
  const createdBy = adminSnap.empty ? 'migration-script' : adminSnap.docs[0].id;

  const now = admin.firestore.Timestamp.now();

  await orgRef.set({
    name: ORG_NAME,
    slug: ORG_ID,
    contactEmail: ORG_EMAIL,
    contactPhone: null,
    status: 'active',
    createdAt: now,
    createdBy,
  });
  console.log(`Created organizations/${ORG_ID}`);

  // This org is a genuine paying customer of Upstack like any other — give it
  // a normal 14-day trial rather than pre-activating it. Adjust here if you're
  // migrating a pilot customer you've already agreed separate terms with.
  const trialEndsAt = admin.firestore.Timestamp.fromMillis(now.toMillis() + 14 * 24 * 60 * 60 * 1000);
  await orgRef.collection('subscription').doc('current').set({
    orgId: ORG_ID,
    orgName: ORG_NAME,
    status: 'trialing',
    planCode: 'standard-per-user',
    pricePerUserKes: 1000,
    onboardingFeeKes: 80000,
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
  console.log('Created subscription/current (trialing)');

  for (const collectionName of FLAT_COLLECTIONS) {
    const snap = await db.collection(collectionName).get();
    if (snap.empty) {
      console.log(`  ${collectionName}: 0 docs, skipping`);
      continue;
    }

    let copied = 0;
    let batch = db.batch();
    let opsInBatch = 0;

    for (const doc of snap.docs) {
      const destRef = orgRef.collection(collectionName).doc(doc.id);
      batch.set(destRef, doc.data());
      opsInBatch += 1;
      copied += 1;

      if (opsInBatch >= BATCH_SIZE) {
        await batch.commit();
        batch = db.batch();
        opsInBatch = 0;
      }
    }
    if (opsInBatch > 0) {
      await batch.commit();
    }
    console.log(`  ${collectionName}: copied ${copied} docs (original doc IDs preserved)`);
  }

  // Patch users + userInvites in place — these stay top-level, just gain orgId.
  for (const collectionName of ['users', 'userInvites']) {
    const snap = await db.collection(collectionName).get();
    let patched = 0;
    let batch = db.batch();
    let opsInBatch = 0;

    for (const doc of snap.docs) {
      if (doc.data().orgId) continue; // already migrated / created post-signup
      batch.update(doc.ref, { orgId: ORG_ID });
      opsInBatch += 1;
      patched += 1;
      if (opsInBatch >= BATCH_SIZE) {
        await batch.commit();
        batch = db.batch();
        opsInBatch = 0;
      }
    }
    if (opsInBatch > 0) {
      await batch.commit();
    }
    console.log(`  ${collectionName}: patched orgId onto ${patched} docs`);
  }

  console.log('');
  console.log('Migration complete. The OLD flat collections were NOT deleted.');
  console.log('Verify the migrated data (doc counts, a real login, cross-tenant rule checks)');
  console.log('before deleting the old collections by hand.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
