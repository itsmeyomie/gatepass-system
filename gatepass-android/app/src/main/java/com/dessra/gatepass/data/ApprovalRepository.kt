package com.dessra.gatepass.data

import android.content.Context
import com.dessra.gatepass.BuildConfig
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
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
        if (useTestRelay) emptyList() else seedDemoApprovals(),
    )
    val approvals: StateFlow<List<Approval>> = _approvals.asStateFlow()

    val relayActive: Boolean get() = useTestRelay

    private val isDemoMode: Boolean
        get() = authRepository.isDemoMode || BuildConfig.USE_DEMO_MODE

    init {
        if (useTestRelay) {
            scope.launch {
                while (isActive) {
                    syncFromRelay()
                    delay(3_000)
                }
            }
        }
    }

    fun filteredForUser(user: AppUser?): List<Approval> {
        val department = if (user?.role == "Department Officer") user.department else null
        return filterByDepartment(_approvals.value, department)
    }

    fun getById(id: String): Approval? = _approvals.value.find { it.id == id }

    suspend fun approve(id: String, officerName: String, remarks: String? = null): Result<Approval> =
        updateDecision(id, ApprovalDecisions.APPROVED, officerName, remarks)

    suspend fun reject(id: String, officerName: String, remarks: String? = null): Result<Approval> =
        updateDecision(id, ApprovalDecisions.REJECTED, officerName, remarks)

    private suspend fun updateDecision(
        id: String,
        decision: String,
        officerName: String,
        remarks: String?,
    ): Result<Approval> {
        val existing = _approvals.value.find { it.id == id }
            ?: return Result.failure(IllegalArgumentException("Approval not found"))

        if (existing.decision != ApprovalDecisions.PENDING) {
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

        val updated = existing.copy(
            decision = decision,
            decidedBy = officerName,
            decisionTime = System.currentTimeMillis(),
            remarks = remarks?.takeIf { it.isNotBlank() },
        )

        if (!isDemoMode && firestore != null) {
            // Production Firestore update would be wired here.
        }

        _approvals.value = _approvals.value.map { if (it.id == id) updated else it }
        return Result.success(updated)
    }

    private suspend fun syncFromRelay() {
        TestRelayClient.fetchApprovals(testRelayUrl)
            .onSuccess { remote ->
                _approvals.value = remote.sortedByDescending { it.requestedAt }
            }
    }

    companion object {
        fun filterByDepartment(approvals: List<Approval>, department: String?): List<Approval> {
            if (department.isNullOrBlank()) return approvals
            return approvals.filter { it.department == department }
        }

        fun filterByTab(approvals: List<Approval>, pending: Boolean): List<Approval> =
            if (pending) {
                approvals.filter { it.decision == ApprovalDecisions.PENDING }
            } else {
                approvals.filter { it.decision != ApprovalDecisions.PENDING }
            }

        /** Matches web `data-store.service.ts` seed data. */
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
