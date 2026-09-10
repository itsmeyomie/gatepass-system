package com.dessra.gatepass.data

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

class VisitorRepository(
    private val context: Context,
    private val authRepository: AuthRepository,
) {
    private val firestore: FirebaseFirestore? = runCatching {
        FirebaseApp.initializeApp(context)
        FirebaseFirestore.getInstance()
    }.getOrNull()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val _visitors = MutableStateFlow<List<Visitor>>(emptyList())
    val visitors: StateFlow<List<Visitor>> = _visitors.asStateFlow()

    private var visitorsListener: ListenerRegistration? = null

    init {
        if (!authRepository.isDemoMode && firestore != null) {
            scope.launch {
                authRepository.currentUser.collect { user ->
                    if (user != null) {
                        startFirestoreListener(user.orgId)
                    } else {
                        stopFirestoreListener()
                        _visitors.value = emptyList()
                    }
                }
            }
        }
    }

    fun getById(id: String): Visitor? = _visitors.value.find { it.id == id }

    suspend fun registerVisitor(input: Visitor): Result<String> {
        if (authRepository.isDemoMode || firestore == null) {
            return Result.failure(IllegalStateException("Visitor registration requires Firebase."))
        }

        val user = authRepository.currentUser.value
            ?: return Result.failure(IllegalStateException("Sign in required"))

        return try {
            val orgId = user.orgId
            val payload = hashMapOf(
                "fullName" to input.fullName.trim(),
                "idType" to input.idType,
                "idNumber" to input.idNumber.trim(),
                "company" to input.company?.trim()?.takeIf { it.isNotEmpty() },
                "phone" to input.phone?.trim()?.takeIf { it.isNotEmpty() },
                "email" to input.email?.trim()?.takeIf { it.isNotEmpty() },
                "purpose" to input.purpose.trim(),
                "department" to input.department,
                "personVisited" to input.personVisited.trim(),
                "photoUrl" to input.photoUrl,
                "vehiclePlate" to input.vehiclePlate?.trim()?.takeIf { it.isNotEmpty() },
                "vehicleMake" to input.vehicleMake?.trim()?.takeIf { it.isNotEmpty() },
                "vehicleModel" to input.vehicleModel?.trim()?.takeIf { it.isNotEmpty() },
                "vehicleColor" to input.vehicleColor?.trim()?.takeIf { it.isNotEmpty() },
                "driverName" to input.driverName?.trim()?.takeIf { it.isNotEmpty() },
                "transportMode" to input.transportMode,
                "registeredBy" to input.registeredBy.ifBlank { user.fullName },
                "status" to VisitStatus.PENDING,
                "badgeNumber" to "VB-${System.currentTimeMillis() % 100000}",
                "createdAt" to FieldValue.serverTimestamp(),
            )
            val ref = firestore.orgCollection(orgId, "visitors").add(payload).await()
            firestore.orgCollection(orgId, "approvals").add(
                hashMapOf(
                    "visitorId" to ref.id,
                    "visitorName" to input.fullName.trim(),
                    "department" to input.department,
                    "personVisited" to input.personVisited.trim(),
                    "purpose" to input.purpose.trim(),
                    "decision" to VisitStatus.PENDING,
                    "requestedAt" to FieldValue.serverTimestamp(),
                ),
            ).await()
            Result.success(ref.id)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /** Mark an approved visitor as checked out (BRD §5.1 — mirrors web visitor.service.checkOut). */
    suspend fun checkOut(visitorId: String): Result<Unit> = withContext(Dispatchers.IO) {
        if (visitorId.isBlank()) {
            return@withContext Result.failure(IllegalArgumentException("Visitor not found"))
        }
        val visitor = getById(visitorId)
        if (visitor != null && visitor.status != VisitStatus.APPROVED) {
            return@withContext Result.failure(IllegalStateException("Only approved visitors can be checked out"))
        }

        val orgId = authRepository.orgId
        if (authRepository.isDemoMode || firestore == null || orgId == null) {
            _visitors.value = _visitors.value.map { v ->
                if (v.id == visitorId) {
                    v.copy(status = VisitStatus.CHECKED_OUT, checkOutTime = System.currentTimeMillis())
                } else {
                    v
                }
            }
            return@withContext Result.success(Unit)
        }

        return@withContext runCatching {
            firestore.orgCollection(orgId, "visitors").document(visitorId).update(
                mapOf(
                    "status" to VisitStatus.CHECKED_OUT,
                    "checkOutTime" to FieldValue.serverTimestamp(),
                ),
            ).await()
            Unit
        }
    }

    private fun startFirestoreListener(orgId: String) {
        val fs = firestore ?: return
        stopFirestoreListener()
        visitorsListener = fs.orgCollection(orgId, "visitors")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) return@addSnapshotListener
                _visitors.value = snapshot.documents.mapNotNull { doc ->
                    mapVisitor(doc.id, doc.data ?: return@mapNotNull null)
                }
            }
    }

    private fun stopFirestoreListener() {
        visitorsListener?.remove()
        visitorsListener = null
    }

    private fun mapVisitor(id: String, data: Map<String, Any?>): Visitor? {
        val fullName = data["fullName"] as? String ?: return null
        return Visitor(
            id = id,
            fullName = fullName,
            idType = data["idType"] as? String ?: "National ID",
            idNumber = data["idNumber"] as? String ?: "",
            company = data["company"] as? String,
            phone = data["phone"] as? String,
            email = data["email"] as? String,
            purpose = data["purpose"] as? String ?: "",
            department = DepartmentUtil.normalize(data["department"] as? String),
            personVisited = data["personVisited"] as? String ?: "",
            photoUrl = data["photoUrl"] as? String,
            status = data["status"] as? String ?: VisitStatus.PENDING,
            vehiclePlate = data["vehiclePlate"] as? String,
            vehicleMake = data["vehicleMake"] as? String,
            vehicleModel = data["vehicleModel"] as? String,
            vehicleColor = data["vehicleColor"] as? String,
            driverName = data["driverName"] as? String,
            badgeNumber = data["badgeNumber"] as? String,
            checkInTime = firestoreMillis(data["checkInTime"]),
            checkOutTime = firestoreMillis(data["checkOutTime"]),
            registeredBy = data["registeredBy"] as? String ?: "",
            transportMode = data["transportMode"] as? String ?: "Vehicle",
            createdAt = firestoreMillis(data["createdAt"]) ?: System.currentTimeMillis(),
        )
    }

    private fun firestoreMillis(value: Any?): Long? = when (value) {
        is Timestamp -> value.toDate().time
        is Number -> value.toLong()
        else -> null
    }
}
