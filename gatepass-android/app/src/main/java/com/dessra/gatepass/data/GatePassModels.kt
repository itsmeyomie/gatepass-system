package com.dessra.gatepass.data

import java.util.Date

enum class GatePassType(val label: String) {
    Visitor("Visitor"),
    Employee("Employee"),
    CompanyCar("Company Car"),
    Asset("Asset"),
}

enum class GatePassStatus {
    Active,
    Returned,
    Revoked,
}

enum class MileageEvent {
    Entry,
    Exit,
}

data class MileageRecord(
    val id: String,
    val event: MileageEvent,
    val odometerKm: Double,
    val recordedAt: Date,
    val recordedBy: String,
    val tripKm: Double? = null,
    val localPhotoPath: String? = null,
)

data class CompanyCar(
    val id: String,
    val plateNumber: String,
    val make: String,
    val model: String? = null,
    val department: String? = null,
    val lastOdometerKm: Double,
    val active: Boolean = true,
)

data class GatePass(
    val id: String,
    val passNumber: String,
    val type: GatePassType,
    val holderName: String,
    val referenceId: String? = null,
    val department: String? = null,
    val destination: String? = null,
    val plateNumber: String? = null,
    val driverName: String? = null,
    val authorizedBy: String,
    val status: GatePassStatus,
    val issuedAt: Date,
    val returnedAt: Date? = null,
    val mileageLogs: List<MileageRecord> = emptyList(),
)
