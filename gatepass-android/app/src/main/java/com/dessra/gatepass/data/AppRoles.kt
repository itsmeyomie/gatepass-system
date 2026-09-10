package com.dessra.gatepass.data

/** Role capabilities for the field app — IT Admin can exercise every workflow for testing. */
object AppRoles {
    private val registerRoles = setOf(
        "Security Officer",
        "Security Supervisor",
        "IT Administrator",
    )

    private val approveRoles = setOf(
        "Department Officer",
        "IT Administrator",
        "Security Supervisor",
        "Management",
    )

    private val allDepartmentRoles = setOf(
        "IT Administrator",
        "Security Supervisor",
        "Management",
    )

    fun canRegisterVisitors(role: String?): Boolean = role in registerRoles

    fun canListVisitors(role: String?): Boolean = role in registerRoles

    fun canCheckOutVisitors(role: String?): Boolean = role in registerRoles

    fun canApproveVisitors(role: String?): Boolean = role in approveRoles

    /** Security at the gate — read visitor approval outcomes (no approve/reject). */
    fun canViewGateStatus(role: String?): Boolean = role in registerRoles

    fun seesAllDepartments(role: String?): Boolean = role in allDepartmentRoles

    fun consoleTitle(role: String?): String = when (role) {
        "IT Administrator" -> "Admin Console"
        "Security Supervisor" -> "Supervisor Console"
        "Management" -> "Executive Console"
        "Security Officer" -> "Security Console"
        else -> "Upstack Smart Gate"
    }

    fun departmentFilterFor(user: AppUser?): String? =
        if (user?.role == "Department Officer") user.department else null
}
