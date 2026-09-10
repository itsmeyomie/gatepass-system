import { CollectionReference, DocumentReference, Firestore, collection, doc } from '@angular/fire/firestore';

/**
 * Tenant-scoped Firestore path helpers. Every operational collection (visitors,
 * approvals, vehicles, employees, suppliers, gatePasses, companyCars,
 * companyCarLogs, plateCaptures, departments) lives under organizations/{orgId}/...
 * — `orgId` is a required argument here (not optional/defaulted) so a missed
 * update to a call site fails to compile instead of silently reading/writing
 * the wrong tenant's data.
 */
export function orgCollection(firestore: Firestore, orgId: string, collectionName: string): CollectionReference {
  return collection(firestore, 'organizations', orgId, collectionName);
}

export function orgDoc(firestore: Firestore, orgId: string, collectionName: string, docId: string): DocumentReference {
  return doc(firestore, 'organizations', orgId, collectionName, docId);
}

export function orgRootDoc(firestore: Firestore, orgId: string): DocumentReference {
  return doc(firestore, 'organizations', orgId);
}

export function subscriptionDoc(firestore: Firestore, orgId: string): DocumentReference {
  return doc(firestore, 'organizations', orgId, 'subscription', 'current');
}

export function paymentTransactionsCollection(firestore: Firestore, orgId: string): CollectionReference {
  return collection(firestore, 'organizations', orgId, 'paymentTransactions');
}

export function paymentTransactionDoc(firestore: Firestore, orgId: string, txId: string): DocumentReference {
  return doc(firestore, 'organizations', orgId, 'paymentTransactions', txId);
}
