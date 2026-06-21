package com.dessra.gatepass.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ApprovalRepositoryTest {

    private val seed = ApprovalRepository.seedDemoApprovals()

    @Test
    fun filterByDepartment_returnsAllWhenDepartmentNull() {
        val result = ApprovalRepository.filterByDepartment(seed, null)
        assertEquals(seed.size, result.size)
    }

    @Test
    fun filterByDepartment_returnsOnlyMatchingDepartment() {
        val result = ApprovalRepository.filterByDepartment(seed, "Procurement")
        assertEquals(2, result.size)
        assertTrue(result.all { it.department == "Procurement" })
    }

    @Test
    fun filterByDepartment_financeOfficerSeesOnlyFinance() {
        val result = ApprovalRepository.filterByDepartment(seed, "Finance")
        assertEquals(1, result.size)
        assertEquals("Sarah Lee", result[0].visitorName)
    }

    @Test
    fun filterByTab_pendingShowsOnlyPending() {
        val result = ApprovalRepository.filterByTab(seed, pending = true)
        assertEquals(2, result.size)
        assertTrue(result.all { it.decision == ApprovalDecisions.PENDING })
    }

    @Test
    fun filterByTab_processedExcludesPending() {
        val result = ApprovalRepository.filterByTab(seed, pending = false)
        assertEquals(4, result.size)
        assertTrue(result.none { it.decision == ApprovalDecisions.PENDING })
    }

    @Test
    fun seedDemoApprovals_matchesWebRecordCount() {
        assertEquals(6, seed.size)
    }
}
