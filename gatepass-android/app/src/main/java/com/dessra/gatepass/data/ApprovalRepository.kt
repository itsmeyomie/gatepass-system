package com.dessra.gatepass.data

import android.content.Context
import com.dessra.gatepass.BuildConfig
import com.dessra.gatepass.LocalNotificationHelper
import com.dessra.gatepass.service.NotificationWatchCoordinator
import com.dessra.gatepass.ui.components.gateDecisionNotification
import com.google.firebase.FirebaseApp
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

class ApprovalRepository(
    private val context: Context,
    private val authRepository: AuthRepository,
) {
    private val firestore: FirebaseFirestore? = runCatching {
        FirebaseApp.initializeApp(context)
        FirebaseFirestore.getInstance()
    }.getOrNull()

    private val testRelayUrl: String = BuildConfig.TEST_RELAY_URL.trim()
    private val useTestRelay: Boolean = testRelayUrl.isNotEmpty()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val _approvals = MutableStateFlow(
        when {
            useTestRelay -> emptyList()
            authRepository.isDemoMode -> seedDemoApprovals()
            else -> emptyList()
        },
    )
    val approvals: StateFlow<List<Approval>> = _approvals.asStateFlow()

    val relayActive: Boolean get() = useTestRelay

    private var firestoreListener: ListenerRegistration? = null
    private val knownApprovalIds = mutableSetOf<String>()
    private val knownDecisions = mutableMapOf<String, String>()
    private var listenerInitialized = false

    init {
        when {
            useTestRelay -> scope.launch {
                while (isActive) {
                    syncFromRelay()
                    delay(3_000)
                }
            }
            !authRepository.isDemoMode && firestore != null -> scope.launch {
                authRepository.currentUser.collect { user ->
                    if (user != null) {
                        startFirestoreListener(user)
                    } else {
                        firestoreListener?.remove()
                        firestoreListener = null
                    }
                }
            }
        }
    }

    fun filteredForUser(user: AppUser?): List<Approval> =
        filterByDepartment(_approvals.value, AppRoles.departmentFilterFor(user))

    fun getById(id: String): Approval? = _approvals.value.find { it.id == id }

    suspend fun approve(id: String, officerName: String, remarks: String? = null): Result<Approval> =
        updateDecision(id, ApprovalDecisions.APPROVED, officerName, remarks)

    suspend fun reject(id: String, officerName: String, remarks: String? = null): Result<Approval> =
        updateDecision(id, ApprovalDecisions.REJECTED, officerName, remarks)

    suspend fun hold(id: String, officerName: String, remarks: String? = null): Result<Approval> =
        updateDecision(id, ApprovalDecisions.ON_HOLD, officerName, remarks)

    private suspend fun updateDecision(
        id: String,
        decision: String,
        officerName: String,
        remarks: String?,
    ): Result<Approval> {
        val existing = _approvals.value.find { it.id == id }
            ?: return Result.failure(IllegalArgumentException("Approval not found"))

        if (!ApprovalDecisions.allowsTransition(existing.decision, decision)) {
            return Result.failure(IllegalStateException("Approval already processed"))
        }

        if (useTestRelay) {
            return withContext(Dispatchers.IO) {
                TestRelayClient.updateApprovalDecision(
                    relayBaseUrl = testRelayUrl,
                    approvalId = id,
                    decision = decision,
                    officerName = officerName,
                    remarks = remarks,
                ).onSuccess { updated ->
                    _approvals.value = _approvals.value.map { if (it.id == id) updated else it }
                }
            }
        }

        val orgId = authRepository.orgId
        if (!authRepository.isDemoMode && firestore != null && orgId != null) {
            return withContext(Dispatchers.IO) {
                try {
                    firestore.orgCollection(orgId, "approvals").document(id).update(
                        mapOf(
                            "decision" to decision,
                            "approvingOfficer" to officerName,
                            "decidedBy" to officerName,
                            "decisionTime" to FieldValue.serverTimestamp(),
                            "remarks" to remarks?.trim()?.takeIf { it.isNotEmpty() },
                        ),
                    ).await()
                    syncVisitorStatus(orgId, existing.visitorId, decision)
                    val updated = existing.copy(
                        decision = decision,
                        decidedBy = officerName,
                        decisionTime = System.currentTimeMillis(),
                        remarks = remarks?.takeIf { it.isNotBlank() },
                    )
                    _approvals.value = _approvals.value.map { if (it.id == id) updated else it }
                    Result.success(updated)
                } catch (e: Exception) {
                    Result.failure(e)
                }
            }
        }

        val updated = existing.copy(
            decision = decision,
            decidedBy = officerName,
            decisionTime = System.currentTimeMillis(),
            remarks = remarks?.takeIf { it.isNotBlank() },
        )
        _approvals.value = _approvals.value.map { if (it.id == id) updated else it }
        return Result.success(updated)
    }

    private fun startFirestoreListener(user: AppUser) {
        val fs = firestore ?: return
        val query: Query = fs.orgCollection(user.orgId, "approvals").orderBy("requestedAt", Query.Direction.DESCENDING)
        firestoreListener?.remove()
        listenerInitialized = false
        knownApprovalIds.clear()
        knownDecisions.clear()
        firestoreListener = query.addSnapshotListener { snapshot, error ->
            if (error != null || snapshot == null) return@addSnapshotListener
            val mapped = snapshot.documents.mapNotNull { doc ->
                mapApproval(doc.id, doc.data ?: return@mapNotNull null)
            }.filter { approval ->
                user.role != "Department Officer" ||
                    user.department.isNullOrBlank() ||
                    DepartmentUtil.matches(approval.department, user.department)
            }
            if (listenerInitialized) {
                if (user.role in DEPT_NOTIFY_ROLES && !NotificationWatchCoordinator.watchActive) {
                    mapped.filter { it.decision == ApprovalDecisions.PENDING }
                        .filter { it.id !in knownApprovalIds }
                        .forEach { approval ->
                            LocalNotificationHelper.showApprovalAlert(
                                context,
                                "Visitor approval needed",
                                "${approval.visitorName} → ${approval.department}",
                                approval.id,
                            )
                        }
                }
                if (user.role in SECURITY_NOTIFY_ROLES && !NotificationWatchCoordinator.watchActive) {
                    mapped.forEach { approval ->
                        val previous = knownDecisions[approval.id] ?: ApprovalDecisions.PENDING
                        if (ApprovalDecisions.shouldNotifyGate(previous, approval.decision)) {
                            val (title, body) = gateDecisionNotification(approval.decision)
                            LocalNotificationHelper.showGateDecisionAlert(
                                context,
                                "$title — ${approval.visitorName}",
                                body,
                                approval.id,
                            )
                        }
                    }
                }
            } else {
                listenerInitialized = true
            }
            knownApprovalIds.clear()
            knownApprovalIds.addAll(mapped.map { it.id })
            knownDecisions.clear()
            mapped.forEach { knownDecisions[it.id] = it.decision }
            _approvals.value = mapped
        }
    }

    private suspend fun syncVisitorStatus(orgId: String, visitorId: String, decision: String) {
        if (visitorId.isBlank() || firestore == null) return
        val payload = mutableMapOf<String, Any>("status" to decision)
        if (decision == ApprovalDecisions.APPROVED) {
            payload["checkInTime"] = FieldValue.serverTimestamp()
        }
        firestore.orgCollection(orgId, "visitors").document(visitorId).update(payload).await()
    }

    private fun mapApproval(id: String, data: Map<String, Any?>): Approval {
        val requestedAt = when (val v = data["requestedAt"]) {
            is Timestamp -> v.toDate().time
            is Number -> v.toLong()
            else -> System.currentTimeMillis()
        }
        val decisionTime = when (val v = data["decisionTime"]) {
            is Timestamp -> v.toDate().time
            is Number -> v.toLong()
            else -> null
        }
        return Approval(
            id = id,
            visitorId = data["visitorId"] as? String ?: "",
            visitorName = data["visitorName"] as? String ?: "",
            department = DepartmentUtil.normalize(data["department"] as? String),
            personVisited = data["personVisited"] as? String ?: "",
            purpose = data["purpose"] as? String ?: "",
            decision = data["decision"] as? String ?: ApprovalDecisions.PENDING,
            requestedAt = requestedAt,
            decisionTime = decisionTime,
            decidedBy = (data["approvingOfficer"] as? String) ?: (data["decidedBy"] as? String),
            remarks = data["remarks"] as? String,
        )
    }

    private suspend fun syncFromRelay() {
        TestRelayClient.fetchApprovals(testRelayUrl)
            .onSuccess { remote ->
                _approvals.value = remote.sortedByDescending { it.requestedAt }
            }
    }

    companion object {
        private val DEPT_NOTIFY_ROLES = setOf(
            "Department Officer",
            "IT Administrator",
            "Security Supervisor",
            "Management",
        )

        private val SECURITY_NOTIFY_ROLES = setOf(
            "Security Officer",
            "Security Supervisor",
            "IT Administrator",
        )

        fun filterByDepartment(approvals: List<Approval>, department: String?): List<Approval> {
            if (department.isNullOrBlank()) return approvals
            return approvals.filter { DepartmentUtil.matches(it.department, department) }
        }

        fun filterByTab(approvals: List<Approval>, pending: Boolean): List<Approval> =
            if (pending) {
                approvals.filter { it.decision == ApprovalDecisions.PENDING }
            } else {
                approvals.filter { it.decision != ApprovalDecisions.PENDING }
            }

        fun filterByGateStatus(approvals: List<Approval>, statusFilter: String?): List<Approval> =
            when (statusFilter) {
                ApprovalDecisions.PENDING -> approvals.filter { it.decision == ApprovalDecisions.PENDING }
                ApprovalDecisions.APPROVED -> approvals.filter { it.decision == ApprovalDecisions.APPROVED }
                ApprovalDecisions.REJECTED -> approvals.filter { it.decision == ApprovalDecisions.REJECTED }
                ApprovalDecisions.ON_HOLD -> approvals.filter { it.decision == ApprovalDecisions.ON_HOLD }
                else -> approvals
            }

        fun seedDemoApprovals(): List<Approval> {
            val now = System.currentTimeMillis()
            fun hoursAgo(h: Int) = now - h * 3_600_000L
            fun daysAgo(d: Int, hour: Int = 9): Long {
                val cal = java.util.Calendar.getInstance()
                cal.add(java.util.Calendar.DAY_OF_YEAR, -d)
                cal.set(java.util.Calendar.HOUR_OF_DAY, hour)
                cal.set(java.util.Calendar.MINUTE, 0)
                cal.set(java.util.Calendar.SECOND, 0)
                cal.set(java.util.Calendar.MILLISECOND, 0)
                return cal.timeInMillis
            }

            return listOf(
                Approval(
                    id = "a1",
                    visitorId = "v1",
                    visitorName = "John Kamau",
                    department = "Procurement",
                    personVisited = "Aisha Hassan",
                    purpose = "Delivery of office supplies",
                    decision = ApprovalDecisions.APPROVED,
                    requestedAt = hoursAgo(2),
                    decisionTime = hoursAgo(2),
                    decidedBy = "Aisha Hassan",
                    remarks = "Expected delivery",
                ),
                Approval(
                    id = "a2",
                    visitorId = "v2",
                    visitorName = "Sarah Lee",
                    department = "Finance",
                    personVisited = "Daniel Kipchoge",
                    purpose = "Contract discussion",
                    decision = ApprovalDecisions.PENDING,
                    requestedAt = hoursAgo(1),
                ),
                Approval(
                    id = "a3",
                    visitorId = "v3",
                    visitorName = "Musa Ali",
                    department = "ICT",
                    personVisited = "Brian Mutua",
                    purpose = "Equipment maintenance",
                    decision = ApprovalDecisions.PENDING,
                    requestedAt = hoursAgo(1),
                ),
                Approval(
                    id = "a4",
                    visitorId = "v4",
                    visitorName = "Halima Said",
                    department = "Human Resources",
                    personVisited = "Mary Achieng",
                    purpose = "Job interview",
                    decision = ApprovalDecisions.APPROVED,
                    requestedAt = daysAgo(0, 8),
                    decisionTime = daysAgo(0, 8),
                    decidedBy = "Mary Achieng",
                ),
                Approval(
                    id = "a5",
                    visitorId = "v5",
                    visitorName = "Robert Otieno",
                    department = "Operations",
                    personVisited = "Faith Njeri",
                    purpose = "Personal meeting",
                    decision = ApprovalDecisions.REJECTED,
                    requestedAt = daysAgo(1),
                    decisionTime = daysAgo(1),
                    decidedBy = "Faith Njeri",
                    remarks = "No prior appointment",
                ),
                Approval(
                    id = "a6",
                    visitorId = "v6",
                    visitorName = "Nancy Wairimu",
                    department = "Procurement",
                    personVisited = "Aisha Hassan",
                    purpose = "Invoice follow-up",
                    decision = ApprovalDecisions.APPROVED,
                    requestedAt = hoursAgo(4),
                    decisionTime = hoursAgo(4),
                    decidedBy = "Aisha Hassan",
                ),
            )
        }
    }
}
