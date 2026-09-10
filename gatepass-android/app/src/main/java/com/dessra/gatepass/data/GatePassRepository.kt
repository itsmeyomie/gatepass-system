package com.dessra.gatepass.data

import android.content.Context
import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.util.Date
import java.util.concurrent.TimeUnit
import kotlin.math.round

class GatePassRepository(
    private val context: Context? = null,
    private val authRepository: AuthRepository? = null,
) {
    private val firestore: FirebaseFirestore? = runCatching {
        if (context != null && authRepository != null && !authRepository.isDemoMode) {
            FirebaseFirestore.getInstance()
        } else {
            null
        }
    }.getOrNull()

    private val useFirestore: Boolean = firestore != null && authRepository != null && !authRepository.isDemoMode
    private val scope = CoroutineScope(
        SupervisorJob() +
            Dispatchers.IO +
            CoroutineExceptionHandler { _, error ->
                Log.w(TAG, "GatePassRepository coroutine error", error)
            },
    )

    companion object {
        private const val TAG = "GatePassRepository"
    }

    private val _companyCars = MutableStateFlow(
        if (useFirestore) emptyList() else seedCompanyCars(),
    )
    val companyCars: StateFlow<List<CompanyCar>> = _companyCars.asStateFlow()

    private val _gatePasses = MutableStateFlow(
        if (useFirestore) emptyList() else seedGatePasses(),
    )
    val gatePasses: StateFlow<List<GatePass>> = _gatePasses.asStateFlow()

    private var carsListener: ListenerRegistration? = null
    private var passesListener: ListenerRegistration? = null
    private var fleetBootstrapped = false

    init {
        val auth = authRepository
        if (useFirestore && auth != null) {
            scope.launch {
                auth.currentUser.collect { user ->
                    if (user != null) {
                        syncFleetFromFirestore(user.orgId)
                    } else {
                        stopFirestoreListeners()
                    }
                }
            }
        }
    }

    private suspend fun syncFleetFromFirestore(orgId: String) {
        try {
            ensureFirestoreAuthReady()
            bootstrapFleetIfEmpty(orgId)
            startFirestoreListeners(orgId)
        } catch (error: Exception) {
            Log.w(TAG, "Company fleet Firestore sync failed; using local fallback", error)
            applyLocalFleetFallback()
            stopFirestoreListeners()
        }
    }

    private suspend fun ensureFirestoreAuthReady() {
        val firebaseUser = FirebaseAuth.getInstance().currentUser
            ?: error("Firebase Auth session not ready")
        firebaseUser.getIdToken(true).await()
    }

    private fun applyLocalFleetFallback() {
        if (_companyCars.value.isEmpty()) {
            _companyCars.value = seedCompanyCars()
        }
    }

    fun activeFleet(): List<CompanyCar> =
        _companyCars.value.filter { it.active }.sortedBy { it.plateNumber }

    fun getCar(id: String): CompanyCar? = _companyCars.value.find { it.id == id }

    fun findCarByPlate(plate: String): CompanyCar? {
        val normalized = normalizePlate(plate)
        return _companyCars.value.find { normalizePlate(it.plateNumber) == normalized }
    }

    fun platesMatch(expected: String, captured: String): Boolean =
        normalizePlate(expected) == normalizePlate(captured)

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

    fun findAwaitingExitPass(carId: String): GatePass? = activePassForCar(carId)

    /** Active company car pass with entry logged and exit still pending. */
    fun activePassForCar(carId: String): GatePass? =
        _gatePasses.value.find { pass ->
            pass.type == GatePassType.CompanyCar &&
                pass.referenceId == carId &&
                pass.status == GatePassStatus.Active &&
                isAwaitingExit(pass)
        }

    fun hasActiveEntry(carId: String): Boolean = activePassForCar(carId) != null

    fun hasAnyPassHistory(carId: String): Boolean =
        _gatePasses.value.any { pass ->
            pass.type == GatePassType.CompanyCar && pass.referenceId == carId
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

    suspend fun recordExitMileage(
        passId: String,
        odometerKm: Double,
        recordedBy: String,
        capturedPlateNumber: String? = null,
        platePhotoUrl: String? = null,
        odometerPhotoUrl: String? = null,
        localPhotoPath: String? = null,
    ): Result<Unit> = withContext(Dispatchers.IO) {
        val pass = _gatePasses.value.find { it.id == passId }
            ?: return@withContext Result.failure(IllegalArgumentException("Pass not found"))
        if (pass.type != GatePassType.CompanyCar || pass.status != GatePassStatus.Active) {
            return@withContext Result.failure(IllegalStateException("Invalid pass state"))
        }

        val lastEntry = pass.mileageLogs.lastOrNull { it.event == MileageEvent.Entry }
            ?: return@withContext Result.failure(IllegalStateException("No entry log"))
        if (odometerKm < lastEntry.odometerKm) {
            return@withContext Result.failure(IllegalArgumentException("Odometer below entry reading"))
        }
        if (pass.mileageLogs.any {
                it.event == MileageEvent.Exit && !it.recordedAt.before(lastEntry.recordedAt)
            }
        ) {
            return@withContext Result.failure(IllegalStateException("Exit already recorded"))
        }

        val tripKm = round((odometerKm - lastEntry.odometerKm) * 10) / 10.0
        val exitLog = MileageRecord(
            id = newId("ml"),
            event = MileageEvent.Exit,
            odometerKm = odometerKm,
            recordedAt = Date(),
            recordedBy = recordedBy,
            tripKm = tripKm,
            capturedPlateNumber = capturedPlateNumber?.trim()?.takeIf { it.isNotEmpty() },
            platePhotoUrl = platePhotoUrl,
            odometerPhotoUrl = odometerPhotoUrl ?: localPhotoPath,
        )

        val orgId = authRepository?.orgId
        if (useFirestore && firestore != null && orgId != null) {
            return@withContext runCatching {
                val passRef = firestore.orgCollection(orgId, "gatePasses").document(passId)
                val updatedLogs = pass.mileageLogs + exitLog
                passRef.update(
                    mapOf(
                        "mileageLogs" to updatedLogs.map { mileageRecordToMap(it) },
                        "status" to GatePassStatus.Returned.name,
                        "returnedAt" to FieldValue.serverTimestamp(),
                    ),
                ).await()

                pass.referenceId?.let { carId ->
                    firestore.orgCollection(orgId, "companyCars").document(carId).update(
                        mapOf(
                            "lastOdometerKm" to odometerKm,
                            "lastUpdated" to FieldValue.serverTimestamp(),
                        ),
                    ).await()
                }

                applyExitMileageLocally(passId, exitLog, odometerKm, pass.referenceId)

                try {
                    writeCompanyCarLog(
                        orgId = orgId,
                        carId = pass.referenceId ?: "",
                        passId = passId,
                        fleetPlateNumber = pass.plateNumber,
                        capturedPlateNumber = capturedPlateNumber ?: pass.plateNumber,
                        odometerReading = odometerKm,
                        direction = "exit",
                        platePhotoUrl = platePhotoUrl,
                        odometerPhotoUrl = odometerPhotoUrl ?: localPhotoPath,
                        capturedBy = recordedBy,
                        tripKm = tripKm,
                    )
                } catch (error: Exception) {
                    Log.w(TAG, "companyCarLogs exit write failed; exit still recorded", error)
                }
                Unit
            }
        }

        applyExitMileageLocally(passId, exitLog, odometerKm, pass.referenceId)
        Result.success(Unit)
    }

    suspend fun issueCompanyCarEntry(
        carId: String,
        holderName: String,
        driverName: String,
        department: String?,
        plateNumber: String,
        destination: String?,
        odometerKm: Double,
        authorizedBy: String,
        recordedBy: String,
        capturedPlateNumber: String? = null,
        platePhotoUrl: String? = null,
        odometerPhotoUrl: String? = null,
        localPhotoPath: String? = null,
    ): Result<GatePass> = withContext(Dispatchers.IO) {
        val car = getCar(carId)
            ?: return@withContext Result.failure(IllegalArgumentException("Car not found"))
        if (odometerKm < car.lastOdometerKm) {
            return@withContext Result.failure(IllegalArgumentException("Odometer below last reading"))
        }
        if (findAwaitingExitPass(carId) != null) {
            return@withContext Result.failure(IllegalStateException("Car already has open entry"))
        }

        val entryLog = MileageRecord(
            id = newId("ml"),
            event = MileageEvent.Entry,
            odometerKm = odometerKm,
            recordedAt = Date(),
            recordedBy = recordedBy,
            capturedPlateNumber = capturedPlateNumber?.trim()?.takeIf { it.isNotEmpty() }
                ?: plateNumber,
            platePhotoUrl = platePhotoUrl,
            odometerPhotoUrl = odometerPhotoUrl ?: localPhotoPath,
        )

        val passNumber = generatePassNumber(GatePassType.CompanyCar)

        val orgId = authRepository?.orgId
        if (useFirestore && firestore != null && orgId != null) {
            return@withContext runCatching {
                val passData = hashMapOf(
                    "passNumber" to passNumber,
                    "type" to GatePassType.CompanyCar.label,
                    "holderName" to holderName,
                    "referenceId" to carId,
                    "department" to department,
                    "destination" to destination,
                    "plateNumber" to plateNumber,
                    "driverName" to driverName,
                    "authorizedBy" to authorizedBy,
                    "status" to GatePassStatus.Active.name,
                    "issuedAt" to FieldValue.serverTimestamp(),
                    "mileageLogs" to listOf(mileageRecordToMap(entryLog)),
                )
                val docRef = firestore.orgCollection(orgId, "gatePasses").add(passData).await()

                firestore.orgCollection(orgId, "companyCars").document(carId).update(
                    mapOf(
                        "lastOdometerKm" to odometerKm,
                        "lastUpdated" to FieldValue.serverTimestamp(),
                    ),
                ).await()

                val pass = GatePass(
                    id = docRef.id,
                    passNumber = passNumber,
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
                applyCompanyCarEntryLocally(pass, carId, odometerKm)

                try {
                    writeCompanyCarLog(
                        orgId = orgId,
                        carId = carId,
                        passId = docRef.id,
                        fleetPlateNumber = plateNumber,
                        capturedPlateNumber = capturedPlateNumber ?: plateNumber,
                        odometerReading = odometerKm,
                        direction = "entry",
                        platePhotoUrl = platePhotoUrl,
                        odometerPhotoUrl = odometerPhotoUrl ?: localPhotoPath,
                        capturedBy = recordedBy,
                    )
                } catch (error: Exception) {
                    Log.w(TAG, "companyCarLogs entry write failed; gate pass still active", error)
                }

                pass
            }
        }

        val pass = GatePass(
            id = newId("gp"),
            passNumber = passNumber,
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

        applyCompanyCarEntryLocally(pass, carId, odometerKm)
        Result.success(pass)
    }

    /** First gate log for a vehicle already on site — synthetic entry at last odometer, then exit. */
    suspend fun recordInitialExitMileage(
        carId: String,
        odometerKm: Double,
        recordedBy: String,
        capturedPlateNumber: String? = null,
        platePhotoUrl: String? = null,
        odometerPhotoUrl: String? = null,
        localPhotoPath: String? = null,
    ): Result<Unit> = withContext(Dispatchers.IO) {
        val car = getCar(carId)
            ?: return@withContext Result.failure(IllegalArgumentException("Car not found"))
        if (hasAnyPassHistory(carId)) {
            return@withContext Result.failure(IllegalStateException("Vehicle has pass history"))
        }
        if (hasActiveEntry(carId)) {
            return@withContext Result.failure(IllegalStateException("Car already has open entry"))
        }
        if (odometerKm < car.lastOdometerKm) {
            return@withContext Result.failure(IllegalArgumentException("Odometer below last reading"))
        }

        val now = Date()
        val entryKm = car.lastOdometerKm
        val tripKm = round((odometerKm - entryKm) * 10) / 10.0
        val plate = capturedPlateNumber?.trim()?.takeIf { it.isNotEmpty() } ?: car.plateNumber

        val entryLog = MileageRecord(
            id = newId("ml"),
            event = MileageEvent.Entry,
            odometerKm = entryKm,
            recordedAt = now,
            recordedBy = recordedBy,
            capturedPlateNumber = plate,
            platePhotoUrl = platePhotoUrl,
            odometerPhotoUrl = odometerPhotoUrl ?: localPhotoPath,
        )
        val exitLog = MileageRecord(
            id = newId("ml"),
            event = MileageEvent.Exit,
            odometerKm = odometerKm,
            recordedAt = now,
            recordedBy = recordedBy,
            tripKm = tripKm,
            capturedPlateNumber = plate,
            platePhotoUrl = platePhotoUrl,
            odometerPhotoUrl = odometerPhotoUrl ?: localPhotoPath,
        )

        val passNumber = generatePassNumber(GatePassType.CompanyCar)

        val orgId = authRepository?.orgId
        if (useFirestore && firestore != null && orgId != null) {
            return@withContext runCatching {
                val passData = hashMapOf(
                    "passNumber" to passNumber,
                    "type" to GatePassType.CompanyCar.label,
                    "holderName" to "On-site vehicle",
                    "referenceId" to carId,
                    "department" to car.department,
                    "plateNumber" to car.plateNumber,
                    "authorizedBy" to recordedBy,
                    "status" to GatePassStatus.Returned.name,
                    "issuedAt" to FieldValue.serverTimestamp(),
                    "returnedAt" to FieldValue.serverTimestamp(),
                    "mileageLogs" to listOf(
                        mileageRecordToMap(entryLog),
                        mileageRecordToMap(exitLog),
                    ),
                )
                val docRef = firestore.orgCollection(orgId, "gatePasses").add(passData).await()

                firestore.orgCollection(orgId, "companyCars").document(carId).update(
                    mapOf(
                        "lastOdometerKm" to odometerKm,
                        "lastUpdated" to FieldValue.serverTimestamp(),
                    ),
                ).await()

                val pass = GatePass(
                    id = docRef.id,
                    passNumber = passNumber,
                    type = GatePassType.CompanyCar,
                    holderName = "On-site vehicle",
                    referenceId = carId,
                    department = car.department,
                    plateNumber = car.plateNumber,
                    authorizedBy = recordedBy,
                    status = GatePassStatus.Returned,
                    issuedAt = now,
                    returnedAt = now,
                    mileageLogs = listOf(entryLog, exitLog),
                )
                _gatePasses.update { listOf(pass) + it }
                updateLastOdometer(carId, odometerKm)

                try {
                    writeCompanyCarLog(
                        orgId = orgId,
                        carId = carId,
                        passId = docRef.id,
                        fleetPlateNumber = car.plateNumber,
                        capturedPlateNumber = plate,
                        odometerReading = odometerKm,
                        direction = "exit",
                        platePhotoUrl = platePhotoUrl,
                        odometerPhotoUrl = odometerPhotoUrl ?: localPhotoPath,
                        capturedBy = recordedBy,
                        tripKm = tripKm,
                    )
                } catch (error: Exception) {
                    Log.w(TAG, "companyCarLogs initial exit write failed; exit still recorded", error)
                }
                Unit
            }
        }

        val pass = GatePass(
            id = newId("gp"),
            passNumber = passNumber,
            type = GatePassType.CompanyCar,
            holderName = "On-site vehicle",
            referenceId = carId,
            department = car.department,
            plateNumber = car.plateNumber,
            authorizedBy = recordedBy,
            status = GatePassStatus.Returned,
            issuedAt = now,
            returnedAt = now,
            mileageLogs = listOf(entryLog, exitLog),
        )
        _gatePasses.update { listOf(pass) + it }
        updateLastOdometer(carId, odometerKm)
        Result.success(Unit)
    }

    private suspend fun writeCompanyCarLog(
        orgId: String,
        carId: String,
        passId: String,
        fleetPlateNumber: String?,
        capturedPlateNumber: String?,
        odometerReading: Double,
        direction: String,
        platePhotoUrl: String?,
        odometerPhotoUrl: String?,
        capturedBy: String,
        tripKm: Double? = null,
    ) {
        val fs = firestore ?: return
        val user = authRepository?.currentUser?.value
        fs.orgCollection(orgId, "companyCarLogs").add(
            mapOf(
                "carId" to carId,
                "passId" to passId,
                "fleetPlateNumber" to fleetPlateNumber,
                "plateNumber" to capturedPlateNumber,
                "odometerReading" to odometerReading,
                "direction" to direction,
                "platePhotoUrl" to platePhotoUrl,
                "odometerPhotoUrl" to odometerPhotoUrl,
                "photoUrl" to (platePhotoUrl ?: odometerPhotoUrl),
                "capturedBy" to user?.uid,
                "capturedByName" to capturedBy,
                "tripKm" to tripKm,
                "timestamp" to FieldValue.serverTimestamp(),
            ),
        ).await()
    }

    private fun updateLastOdometer(carId: String, km: Double) {
        _companyCars.update { list ->
            list.map { c ->
                if (c.id == carId) c.copy(lastOdometerKm = km, lastUpdated = Date()) else c
            }
        }
    }

    private fun applyCompanyCarEntryLocally(pass: GatePass, carId: String, odometerKm: Double) {
        _gatePasses.update { current ->
            listOf(pass) + current.filter { existing ->
                !(existing.type == GatePassType.CompanyCar &&
                    existing.referenceId == carId &&
                    existing.status == GatePassStatus.Active)
            }
        }
        updateLastOdometer(carId, odometerKm)
    }

    private fun applyExitMileageLocally(
        passId: String,
        exitLog: MileageRecord,
        odometerKm: Double,
        carId: String?,
    ) {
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
        carId?.let { updateLastOdometer(it, odometerKm) }
    }

    private suspend fun bootstrapFleetIfEmpty(orgId: String) {
        val fs = firestore ?: return
        if (fleetBootstrapped) return
        val snap = fs.orgCollection(orgId, "companyCars").limit(1).get().await()
        if (snap.isEmpty) {
            seedDefaultFleetToFirestore(orgId)
        }
        fleetBootstrapped = true
    }

    private suspend fun seedDefaultFleetToFirestore(orgId: String) {
        val fs = firestore ?: return
        for (car in seedCompanyCars()) {
            fs.orgCollection(orgId, "companyCars").document(car.id).set(
                mapOf(
                    "plateNumber" to car.plateNumber,
                    "make" to car.make,
                    "model" to car.model,
                    "color" to car.color,
                    "department" to car.department,
                    "lastOdometerKm" to car.lastOdometerKm,
                    "active" to car.active,
                    "lastUpdated" to FieldValue.serverTimestamp(),
                    "createdAt" to FieldValue.serverTimestamp(),
                ),
            ).await()
        }
    }

    private fun stopFirestoreListeners() {
        carsListener?.remove()
        carsListener = null
        passesListener?.remove()
        passesListener = null
    }

    private fun startFirestoreListeners(orgId: String) {
        val fs = firestore ?: return
        stopFirestoreListeners()

        carsListener = fs.orgCollection(orgId, "companyCars")
            .orderBy("plateNumber", Query.Direction.ASCENDING)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    Log.w(TAG, "companyCars listener error", error)
                    if (error.code == FirebaseFirestoreException.Code.PERMISSION_DENIED) {
                        applyLocalFleetFallback()
                    }
                    return@addSnapshotListener
                }
                if (snap == null) return@addSnapshotListener
                _companyCars.value = snap.documents.mapNotNull { doc ->
                    val data = doc.data ?: return@mapNotNull null
                    CompanyCar(
                        id = doc.id,
                        plateNumber = data["plateNumber"] as? String ?: return@mapNotNull null,
                        make = data["make"] as? String ?: "",
                        model = data["model"] as? String,
                        color = data["color"] as? String,
                        department = data["department"] as? String,
                        lastOdometerKm = (data["lastOdometerKm"] as? Number)?.toDouble() ?: 0.0,
                        active = data["active"] as? Boolean ?: true,
                        lastUpdated = (data["lastUpdated"] as? Timestamp)?.toDate(),
                    )
                }
            }

        passesListener = fs.orgCollection(orgId, "gatePasses")
            .whereEqualTo("type", GatePassType.CompanyCar.label)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    Log.w(TAG, "gatePasses listener error", error)
                    return@addSnapshotListener
                }
                if (snap == null) return@addSnapshotListener
                _gatePasses.value = snap.documents.mapNotNull { doc ->
                    mapGatePass(doc.id, doc.data ?: return@mapNotNull null)
                }.sortedByDescending { it.issuedAt }
            }
    }

    private fun mapGatePass(id: String, data: Map<String, Any>): GatePass? {
        val typeLabel = data["type"] as? String ?: return null
        val type = GatePassType.entries.find { it.label == typeLabel } ?: return null
        val statusName = data["status"] as? String ?: GatePassStatus.Active.name
        val status = runCatching { GatePassStatus.valueOf(statusName) }.getOrDefault(GatePassStatus.Active)

        @Suppress("UNCHECKED_CAST")
        val logsRaw = data["mileageLogs"] as? List<Map<String, Any?>> ?: emptyList()

        return GatePass(
            id = id,
            passNumber = data["passNumber"] as? String ?: "",
            type = type,
            holderName = data["holderName"] as? String ?: "",
            referenceId = data["referenceId"] as? String,
            department = data["department"] as? String,
            destination = data["destination"] as? String,
            plateNumber = data["plateNumber"] as? String,
            driverName = data["driverName"] as? String,
            authorizedBy = data["authorizedBy"] as? String ?: "",
            status = status,
            issuedAt = (data["issuedAt"] as? Timestamp)?.toDate() ?: Date(),
            returnedAt = (data["returnedAt"] as? Timestamp)?.toDate(),
            mileageLogs = logsRaw.mapNotNull { mapMileageRecord(it) },
        )
    }

    private fun mapMileageRecord(data: Map<String, Any?>): MileageRecord? {
        val eventName = data["event"] as? String ?: return null
        val event = runCatching {
            if (eventName.equals("entry", true)) MileageEvent.Entry
            else if (eventName.equals("exit", true)) MileageEvent.Exit
            else MileageEvent.valueOf(eventName)
        }.getOrNull() ?: return null

        return MileageRecord(
            id = data["id"] as? String ?: newId("ml"),
            event = event,
            odometerKm = (data["odometerKm"] as? Number)?.toDouble() ?: return null,
            recordedAt = when (val ts = data["recordedAt"]) {
                is Timestamp -> ts.toDate()
                is Date -> ts
                else -> Date()
            },
            recordedBy = data["recordedBy"] as? String ?: "",
            tripKm = (data["tripKm"] as? Number)?.toDouble(),
            capturedPlateNumber = data["capturedPlateNumber"] as? String,
            platePhotoUrl = data["platePhotoUrl"] as? String,
            odometerPhotoUrl = (data["odometerPhotoUrl"] as? String)
                ?: (data["photoDataUrl"] as? String)
                ?: (data["localPhotoPath"] as? String),
        )
    }

    private fun mileageRecordToMap(record: MileageRecord): Map<String, Any?> = mapOf(
        "id" to record.id,
        "event" to record.event.name,
        "odometerKm" to record.odometerKm,
        "recordedAt" to Timestamp(record.recordedAt),
        "recordedBy" to record.recordedBy,
        "tripKm" to record.tripKm,
        "capturedPlateNumber" to record.capturedPlateNumber,
        "platePhotoUrl" to record.platePhotoUrl,
        "odometerPhotoUrl" to record.odometerPhotoUrl,
    )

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

    private fun normalizePlate(plate: String): String =
        plate.uppercase().replace(Regex("\\s+"), " ").trim()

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
        CompanyCar("cc1", "KDA 100D", "Toyota", "Hilux", "White", "Operations", 45230.0),
        CompanyCar("cc2", "KDB 220X", "Nissan", "Navara", "Silver", "Procurement", 78120.0),
        CompanyCar("cc3", "KDC 445M", "Isuzu", "D-Max", "Blue", "Warehouse", 120450.0),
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
                        capturedPlateNumber = "KDA 100D",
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
                        capturedPlateNumber = "KDB 220X",
                    ),
                    MileageRecord(
                        id = "ml3",
                        event = MileageEvent.Exit,
                        odometerKm = 78120.0,
                        recordedAt = daysAgo(1, 17),
                        recordedBy = "James Mwangi",
                        tripKm = 110.0,
                        capturedPlateNumber = "KDB 220X",
                    ),
                ),
            ),
        )
    }
}
