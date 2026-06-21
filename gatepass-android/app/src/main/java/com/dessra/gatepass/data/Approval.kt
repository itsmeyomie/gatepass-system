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
}
