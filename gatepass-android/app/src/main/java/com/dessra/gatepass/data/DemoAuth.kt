package com.dessra.gatepass.data

object DemoAuth {
    const val DEMO_PASSWORD = "demo123"

    val demoUsers: List<AppUser> = listOf(
        AppUser("u_security", "James Mwangi", "security@acmelogistics.com", "Security Officer"),
        AppUser("u_supervisor", "Peter Otieno", "supervisor@acmelogistics.com", "Security Supervisor"),
        AppUser("u_admin", "Hamisi Amani", "admin@acmelogistics.com", "IT Administrator"),
        AppUser("u_department", "Aisha Hassan", "dept@acmelogistics.com", "Department Officer", "Procurement"),
        AppUser("u_procurement", "Aisha Hassan", "procurement@acmelogistics.com", "Department Officer", "Procurement"),
        AppUser("u_finance", "Daniel Kipchoge", "finance@acmelogistics.com", "Department Officer", "Finance"),
        AppUser("u_hr", "Mary Achieng", "hr@acmelogistics.com", "Department Officer", "Human Resources"),
        AppUser("u_ict", "Brian Mutua", "ict@acmelogistics.com", "Department Officer", "ICT"),
        AppUser("u_operations", "Faith Njeri", "operations@acmelogistics.com", "Department Officer", "Operations"),
        AppUser("u_warehouse", "Samuel Barasa", "warehouse@acmelogistics.com", "Department Officer", "Warehouse"),
        AppUser("u_management", "Grace Wanjiku", "management@acmelogistics.com", "Management"),
    )

    val departmentOfficerAccounts: List<AppUser> = demoUsers.filter { it.role == "Department Officer" }

    private val allowedRoles = setOf(
        "Security Officer",
        "Security Supervisor",
        "IT Administrator",
        "Department Officer",
        "Management",
    )

    fun login(email: String, password: String): Result<AppUser> {
        val normalized = email.trim().lowercase()
        val user = demoUsers.find { it.email.lowercase() == normalized }
            ?: return Result.failure(IllegalArgumentException("No account found for that email."))

        if (password != DEMO_PASSWORD) {
            return Result.failure(IllegalArgumentException("Incorrect password. Demo password is demo123."))
        }

        if (user.role !in allowedRoles) {
            return Result.failure(IllegalArgumentException("This account is not authorized for the field app."))
        }

        return Result.success(user)
    }

    fun serializeSession(user: AppUser): String =
        listOf(user.uid, user.fullName, user.email, user.role, user.department.orEmpty()).joinToString("|")

    fun deserializeSession(raw: String): AppUser? {
        val parts = raw.split("|")
        if (parts.size < 4) return null
        val department = parts.getOrNull(4)?.takeIf { it.isNotBlank() }
        return AppUser(parts[0], parts[1], parts[2], parts[3], department)
    }
}
