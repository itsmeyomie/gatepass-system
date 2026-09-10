package com.dessra.gatepass.data

enum class PlateCaptureStatus {
    PENDING,
    PROCESSED,
    MATCHED,
}

data class PlateCapture(
    val id: String,
    val imageUrl: String,
    val storagePath: String,
    val plateNumber: String?,
    val capturedBy: String,
    val capturedByName: String,
    val capturedAt: Long,
    val status: PlateCaptureStatus,
    val deviceInfo: String? = null,
    val ocrConfidence: Float? = null,
)

data class AppUser(
    val uid: String,
    val fullName: String,
    val email: String,
    val role: String,
    val department: String? = null,
    /** Tenant this user belongs to — operational Firestore paths live under organizations/{orgId}/... */
    val orgId: String = "demo-org",
)
