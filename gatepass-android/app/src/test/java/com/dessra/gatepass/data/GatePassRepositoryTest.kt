package com.dessra.gatepass.data

import kotlinx.coroutines.runBlocking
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
    fun hasAnyPassHistory_detectsPriorPasses() {
        assertTrue(repo.hasAnyPassHistory("cc1"))
        assertTrue(repo.hasAnyPassHistory("cc2"))
        assertTrue(!repo.hasAnyPassHistory("cc3"))
    }

    @Test
    fun hasActiveEntry_reflectsOpenPass() {
        assertTrue(repo.hasActiveEntry("cc1"))
        assertTrue(!repo.hasActiveEntry("cc2"))
        assertTrue(!repo.hasActiveEntry("cc3"))
    }

    @Test
    fun activePassForCar_returnsAwaitingExitPass() {
        assertNotNull(repo.activePassForCar("cc1"))
        assertTrue(repo.activePassForCar("cc2") == null)
    }

    @Test
    fun recordInitialExitMileage_createsReturnedPass() {
        val result = runBlocking {
            repo.recordInitialExitMileage(
                carId = "cc3",
                odometerKm = 120500.0,
                recordedBy = "Officer",
                capturedPlateNumber = "KDC 445M",
            )
        }
        assertTrue(result.isSuccess)
        assertTrue(repo.hasAnyPassHistory("cc3"))
        assertTrue(!repo.hasActiveEntry("cc3"))
    }

    @Test
    fun issueCompanyCarEntry_createsActivePass() {
        val result = runBlocking {
            repo.issueCompanyCarEntry(
                carId = "cc3",
                holderName = "Test Driver",
                driverName = "Test Driver",
                department = "Warehouse",
                plateNumber = "KDC 445M",
                destination = "Town",
                odometerKm = 120500.0,
                authorizedBy = "Officer",
                recordedBy = "Officer",
                capturedPlateNumber = "KDC 445M",
            )
        }
        assertTrue(result.isSuccess)
        assertTrue(repo.findAwaitingExitPass("cc3") != null)
    }
}
