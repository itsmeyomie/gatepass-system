package com.dessra.gatepass.data

import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.FirebaseFirestore

/**
 * Tenant-scoped Firestore path helper — mirrors the web app's
 * core/utils/org-path.util.ts. Every operational collection (visitors,
 * approvals, gatePasses, companyCars, companyCarLogs, plateCaptures, ...)
 * lives under organizations/{orgId}/... — orgId is a required argument here
 * so a missed call site fails to compile rather than silently reading/writing
 * the wrong tenant's data.
 */
fun FirebaseFirestore.orgCollection(orgId: String, collectionName: String): CollectionReference =
    collection("organizations").document(orgId).collection(collectionName)
