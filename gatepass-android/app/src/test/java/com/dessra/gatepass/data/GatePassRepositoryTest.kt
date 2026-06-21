package com.dessra.gatepass.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class GatePassRepositoryTest {
    private lateinit var repo: GatePassRepository

    @Before
    fun setup() {
        repo = GatePassRepository()
    }

    @Test
    fun activeFleet_hasThreeCars() {
        assertEquals(3, repo.activeFleet().size)
    }

    @Test
    fun findAwaitingExitPass_detectsOpenCompanyCarPass() {
        assertNotNull(repo.findAwaitingExitPass("cc1"))
    }

    @Test
    fun cumulativeTripKm_sumsCompletedTrips() {
        assertEquals(110.0, repo.cumulativeTripKm("cc2"), 0.01)
    }

    @Test
    fun issueCompanyCarEntry_createsActivePass() {
        val pass = repo.issueCompanyCarEntry(
            carId = "cc3",
            holderName = "Test Driver",
            driverName = "Test Driver",
            department = "Warehouse",
            plateNumber = "KDC 445M",
            destination = "Town",
            odometerKm = 120500.0,
            authorizedBy = "Officer",
            recordedBy = "Officer",
        )
        assertNotNull(pass)
        assertTrue(repo.findAwaitingExitPass("cc3") != null)
    }
}
