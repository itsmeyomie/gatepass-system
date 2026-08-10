package com.dessra.gatepass.data

object VisitStatus {
    const val PENDING = "Pending"
    const val APPROVED = "Approved"
    const val REJECTED = "Rejected"
    const val ON_HOLD = "On Hold"
    const val CHECKED_OUT = "Checked Out"
}

data class Visitor(
    val id: String = "",
    val fullName: String,
    val idType: String,
    val idNumber: String,
    val company: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val purpose: String,
    val department: String,
    val personVisited: String,
    val photoUrl: String? = null,
    val status: String = VisitStatus.PENDING,
    val vehiclePlate: String? = null,
    val vehicleMake: String? = null,
    val vehicleModel: String? = null,
    val vehicleColor: String? = null,
    val driverName: String? = null,
    val badgeNumber: String? = null,
    val checkInTime: Long? = null,
    val checkOutTime: Long? = null,
    val registeredBy: String,
    val transportMode: String = "Vehicle",
    val createdAt: Long = System.currentTimeMillis(),
)

enum class CheckInMode { ON_FOOT, WITH_VEHICLE }

object GatePassDepartments {
    val names = listOf(
        "Procurement",
        "Finance",
        "Human Resources",
        "ICT",
        "Operations",
        "Warehouse",
    )
}
