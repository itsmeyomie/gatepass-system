package com.dessra.gatepass.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DemoAuthTest {

    @Test
    fun login_succeedsForSecurityOfficer() {
        val result = DemoAuth.login("security@dessra.com", DemoAuth.DEMO_PASSWORD)

        assertTrue(result.isSuccess)
        assertEquals("James Mwangi", result.getOrNull()?.fullName)
        assertEquals("Security Officer", result.getOrNull()?.role)
    }

    @Test
    fun login_succeedsForSupervisor() {
        val result = DemoAuth.login("supervisor@dessra.com", DemoAuth.DEMO_PASSWORD)

        assertTrue(result.isSuccess)
        assertEquals("Security Supervisor", result.getOrNull()?.role)
    }

    @Test
    fun login_succeedsForDepartmentOfficer() {
        val result = DemoAuth.login("procurement@dessra.com", DemoAuth.DEMO_PASSWORD)

        assertTrue(result.isSuccess)
        assertEquals("Department Officer", result.getOrNull()?.role)
        assertEquals("Procurement", result.getOrNull()?.department)
    }

    @Test
    fun login_succeedsForFinanceOfficer() {
        val result = DemoAuth.login("finance@dessra.com", DemoAuth.DEMO_PASSWORD)

        assertTrue(result.isSuccess)
        assertEquals("Finance", result.getOrNull()?.department)
    }

    @Test
    fun login_rejectsWrongPassword() {
        val result = DemoAuth.login("security@dessra.com", "wrong-password")

        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message?.contains("Incorrect password") == true)
    }

    @Test
    fun login_rejectsUnknownEmail() {
        val result = DemoAuth.login("unknown@dessra.com", DemoAuth.DEMO_PASSWORD)

        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message?.contains("No account found") == true)
    }

    @Test
    fun sessionRoundTrip_preservesUserFieldsIncludingDepartment() {
        val user = DemoAuth.demoUsers.first { it.role == "Department Officer" }
        val restored = DemoAuth.deserializeSession(DemoAuth.serializeSession(user))

        assertEquals(user, restored)
    }

    @Test
    fun sessionRoundTrip_legacyFourPartPayloadStillWorks() {
        val legacy = "u_security|James Mwangi|security@dessra.com|Security Officer"
        val restored = DemoAuth.deserializeSession(legacy)

        assertEquals("James Mwangi", restored?.fullName)
        assertEquals(null, restored?.department)
    }

    @Test
    fun deserializeSession_returnsNullForInvalidPayload() {
        assertEquals(null, DemoAuth.deserializeSession("invalid"))
    }
}
