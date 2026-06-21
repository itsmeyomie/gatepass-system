package com.dessra.gatepass.data

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.util.Date
import java.util.concurrent.TimeUnit
import kotlin.math.round

class GatePassRepository(
) {
    private val _companyCars = MutableStateFlow(seedCompanyCars())
    val companyCars: StateFlow<List<CompanyCar>> = _companyCars.asStateFlow()

    private val _gatePasses = MutableStateFlow(seedGatePasses())
    val gatePasses: StateFlow<List<GatePass>> = _gatePasses.asStateFlow()

    fun activeFleet(): List<CompanyCar> =
        _companyCars.value.filter { it.active }.sortedBy { it.plateNumber }

    fun getCar(id: String): CompanyCar? = _companyCars.value.find { it.id == id }

    fun cumulativeTripKm(carId: String): Double {
        var total = 0.0
        for (pass in _gatePasses.value) {
            if (pass.referenceId != carId || pass.type != GatePassType.CompanyCar) continue
            for (log in pass.mileageLogs) {
                log.tripKm?.let { total += it }
            }
        }
        return round(total * 10) / 10.0
    }

    fun findAwaitingExitPass(carId: String): GatePass? =
        _gatePasses.value.find { pass ->
            pass.type == GatePassType.CompanyCar &&
                pass.referenceId == carId &&
                pass.status == GatePassStatus.Active &&
                isAwaitingExit(pass)
        }

    fun isAwaitingExit(pass: GatePass): Boolean {
        if (pass.type != GatePassType.CompanyCar || pass.status != GatePassStatus.Active) return false
        val lastEntry = pass.mileageLogs.lastOrNull { it.event == MileageEvent.Entry } ?: return false
        return pass.mileageLogs.none {
            it.event == MileageEvent.Exit && !it.recordedAt.before(lastEntry.recordedAt)
        }
    }

    fun lastEntryMileage(pass: GatePass): Double? =
        pass.mileageLogs.lastOrNull { it.event == MileageEvent.Entry }?.odometerKm

    fun recordExitMileage(
        passId: String,
        odometerKm: Double,
        recordedBy: String,
        localPhotoPath: String? = null,
    ): Boolean {
        val pass = _gatePasses.value.find { it.id == passId } ?: return false
        if (pass.type != GatePassType.CompanyCar || pass.status != GatePassStatus.Active) return false

        val lastEntry = pass.mileageLogs.lastOrNull { it.event == MileageEvent.Entry } ?: return false
        if (odometerKm < lastEntry.odometerKm) return false
        if (pass.mileageLogs.any {
                it.event == MileageEvent.Exit && !it.recordedAt.before(lastEntry.recordedAt)
            }
        ) {
            return false
        }

        val tripKm = round((odometerKm - lastEntry.odometerKm) * 10) / 10.0
        val exitLog = MileageRecord(
            id = newId("ml"),
            event = MileageEvent.Exit,
            odometerKm = odometerKm,
            recordedAt = Date(),
            recordedBy = recordedBy,
            tripKm = tripKm,
            localPhotoPath = localPhotoPath,
        )

        _gatePasses.update { list ->
            list.map { p ->
                if (p.id == passId) {
                    p.copy(
                        mileageLogs = p.mileageLogs + exitLog,
                        status = GatePassStatus.Returned,
                        returnedAt = Date(),
                    )
                } else {
                    p
                }
            }
        }

        pass.referenceId?.let { updateLastOdometer(it, odometerKm) }
        return true
    }

    fun issueCompanyCarEntry(
        carId: String,
        holderName: String,
        driverName: String,
        department: String?,
        plateNumber: String,
        destination: String?,
        odometerKm: Double,
        authorizedBy: String,
        recordedBy: String,
        localPhotoPath: String? = null,
    ): GatePass? {
        val car = getCar(carId) ?: return null
        if (odometerKm < car.lastOdometerKm) return null
        if (findAwaitingExitPass(carId) != null) return null

        val entryLog = MileageRecord(
            id = newId("ml"),
            event = MileageEvent.Entry,
            odometerKm = odometerKm,
            recordedAt = Date(),
            recordedBy = recordedBy,
            localPhotoPath = localPhotoPath,
        )

        val pass = GatePass(
            id = newId("gp"),
            passNumber = generatePassNumber(GatePassType.CompanyCar),
            type = GatePassType.CompanyCar,
            holderName = holderName,
            referenceId = carId,
            department = department,
            destination = destination,
            plateNumber = plateNumber,
            driverName = driverName,
            authorizedBy = authorizedBy,
            status = GatePassStatus.Active,
            issuedAt = Date(),
            mileageLogs = listOf(entryLog),
        )

        _gatePasses.update { current -> listOf(pass) + current }
        updateLastOdometer(carId, odometerKm)
        return pass
    }

    private fun updateLastOdometer(carId: String, km: Double) {
        _companyCars.update { list ->
            list.map { c -> if (c.id == carId) c.copy(lastOdometerKm = km) else c }
        }
    }

    private fun generatePassNumber(type: GatePassType): String {
        val prefix = when (type) {
            GatePassType.Visitor -> "GP-V"
            GatePassType.Employee -> "GP-E"
            GatePassType.CompanyCar -> "GP-CC"
            GatePassType.Asset -> "GP-A"
        }
        return "$prefix-${1000 + _gatePasses.value.size + 1}"
    }

    private fun newId(prefix: String): String =
        "${prefix}_${System.currentTimeMillis().toString(36)}"

    private fun hoursAgo(hours: Long): Date =
        Date(System.currentTimeMillis() - TimeUnit.HOURS.toMillis(hours))

    private fun daysAgo(days: Long, hour: Int = 0): Date {
        val cal = java.util.Calendar.getInstance()
        cal.add(java.util.Calendar.DAY_OF_YEAR, -days.toInt())
        cal.set(java.util.Calendar.HOUR_OF_DAY, hour)
        cal.set(java.util.Calendar.MINUTE, 0)
        cal.set(java.util.Calendar.SECOND, 0)
        return cal.time
    }

    private fun seedCompanyCars(): List<CompanyCar> = listOf(
        CompanyCar("cc1", "KDA 100D", "Toyota", "Hilux", "Operations", 45230.0),
        CompanyCar("cc2", "KDB 220X", "Nissan", "Navara", "Procurement", 78120.0),
        CompanyCar("cc3", "KDC 445M", "Isuzu", "D-Max", "Warehouse", 120450.0),
    )

    private fun seedGatePasses(): List<GatePass> {
        val entryTime = hoursAgo(2)
        return listOf(
            GatePass(
                id = "gp2",
                passNumber = "GP-CC-2001",
                type = GatePassType.CompanyCar,
                holderName = "Faith Njeri",
                referenceId = "cc1",
                plateNumber = "KDA 100D",
                driverName = "Faith Njeri",
                department = "Operations",
                destination = "Supplier site — Industrial Area",
                authorizedBy = "Peter Otieno",
                status = GatePassStatus.Active,
                issuedAt = entryTime,
                mileageLogs = listOf(
                    MileageRecord(
                        id = "ml1",
                        event = MileageEvent.Entry,
                        odometerKm = 45230.0,
                        recordedAt = entryTime,
                        recordedBy = "James Mwangi",
                    ),
                ),
            ),
            GatePass(
                id = "gp6",
                passNumber = "GP-CC-2002",
                type = GatePassType.CompanyCar,
                holderName = "Daniel Kipchoge",
                referenceId = "cc2",
                plateNumber = "KDB 220X",
                driverName = "Daniel Kipchoge",
                department = "Finance",
                authorizedBy = "Peter Otieno",
                status = GatePassStatus.Returned,
                issuedAt = daysAgo(1, 8),
                returnedAt = daysAgo(1, 17),
                mileageLogs = listOf(
                    MileageRecord(
                        id = "ml2",
                        event = MileageEvent.Entry,
                        odometerKm = 78010.0,
                        recordedAt = daysAgo(1, 8),
                        recordedBy = "James Mwangi",
                    ),
                    MileageRecord(
                        id = "ml3",
                        event = MileageEvent.Exit,
                        odometerKm = 78120.0,
                        recordedAt = daysAgo(1, 17),
                        recordedBy = "James Mwangi",
                        tripKm = 110.0,
                    ),
                ),
            ),
        )
    }
}
