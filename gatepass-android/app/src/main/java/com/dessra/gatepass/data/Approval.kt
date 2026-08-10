package com.dessra.gatepass.data

data class Approval(
    val id: String,
    val visitorId: String,
    val visitorName: String,
    val department: String,
    val personVisited: String,
    val purpose: String,
    val decision: String,
    val requestedAt: Long,
    val decisionTime: Long? = null,
    val decidedBy: String? = null,
    val remarks: String? = null,
)

object ApprovalDecisions {
    const val PENDING = "Pending"
    const val APPROVED = "Approved"
    const val REJECTED = "Rejected"
    const val ON_HOLD = "On Hold"

    fun isFinal(decision: String): Boolean =
        decision != PENDING && decision.isNotBlank()

    /** Pending and on-hold requests can still be actioned by department officers. */
    fun canAction(decision: String): Boolean =
        decision == PENDING || decision == ON_HOLD

    /** Valid officer transitions (hold may later be approved or denied). */
    fun allowsTransition(from: String, to: String): Boolean = when (from) {
        PENDING -> to == APPROVED || to == REJECTED || to == ON_HOLD
        ON_HOLD -> to == APPROVED || to == REJECTED
        else -> false
    }

    /** Security should be alerted when a gate-relevant outcome changes. */
    fun shouldNotifyGate(previous: String, next: String): Boolean =
        (previous == PENDING && isFinal(next)) ||
            (previous == ON_HOLD && (next == APPROVED || next == REJECTED))
}
