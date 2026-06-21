package com.dessra.gatepass.data

import android.content.Context
import android.graphics.Bitmap
import android.os.Build
import android.util.Base64
import com.dessra.gatepass.BuildConfig
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.storage.FirebaseStorage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.util.UUID

class PlateCaptureRepository(
    private val context: Context,
    private val authRepository: AuthRepository,
) {
    private val prefs = context.getSharedPreferences("gatepass_captures", Context.MODE_PRIVATE)
    private val testRelayUrl: String = BuildConfig.TEST_RELAY_URL.trim()
    private val useTestRelay: Boolean = testRelayUrl.isNotEmpty()

    private val firestore: FirebaseFirestore? = if (authRepository.isDemoMode && !useTestRelay) null else FirebaseFirestore.getInstance()
    private val storage: FirebaseStorage? = if (authRepository.isDemoMode && !useTestRelay) null else FirebaseStorage.getInstance()

    private val _captures = MutableStateFlow<List<PlateCapture>>(emptyList())
    val captures: StateFlow<List<PlateCapture>> = _captures.asStateFlow()

    private val _uploading = MutableStateFlow(false)
    val uploading: StateFlow<Boolean> = _uploading.asStateFlow()

    init {
        refreshCaptures()
    }

    fun refreshCaptures() {
        val user = authRepository.currentUser.value ?: return
        if (authRepository.isDemoMode) {
            _captures.value = readDemoCaptures(user.uid)
        }
    }

    suspend fun uploadCapture(
        bitmap: Bitmap,
        plateNumber: String?,
        ocrConfidence: Float? = null,
    ): Result<PlateCapture> = withContext(Dispatchers.IO) {
        val user = authRepository.currentUser.value
            ?: return@withContext Result.failure(IllegalStateException("Not signed in"))

        _uploading.value = true
        try {
            when {
                useTestRelay -> TestRelayClient.uploadCapture(
                    relayBaseUrl = testRelayUrl,
                    user = user,
                    bitmap = bitmap,
                    plateNumber = plateNumber,
                    deviceInfo = deviceInfo(),
                    ocrConfidence = ocrConfidence,
                ).onSuccess { capture ->
                    _captures.value = listOf(capture) + _captures.value
                }
                authRepository.isDemoMode -> Result.success(saveDemoCapture(user, bitmap, plateNumber, ocrConfidence))
                else -> uploadToFirebase(user, bitmap, plateNumber, ocrConfidence)
            }
        } catch (e: Exception) {
            Result.failure(e)
        } finally {
            _uploading.value = false
        }
    }

    private suspend fun uploadToFirebase(
        user: AppUser,
        bitmap: Bitmap,
        plateNumber: String?,
        ocrConfidence: Float?,
    ): Result<PlateCapture> {
        val fs = firestore ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        val st = storage ?: return Result.failure(IllegalStateException("Storage unavailable"))

        val filename = "${System.currentTimeMillis()}_${UUID.randomUUID()}.jpg"
        val storagePath = "plate-captures/${user.uid}/$filename"

        val baos = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, 85, baos)
        val bytes = baos.toByteArray()

        val ref = st.reference.child(storagePath)
        ref.putBytes(bytes).await()
        val imageUrl = ref.downloadUrl.await().toString()

        val docData = hashMapOf(
            "imageUrl" to imageUrl,
            "storagePath" to storagePath,
            "plateNumber" to plateNumber,
            "capturedBy" to user.uid,
            "capturedByName" to user.fullName,
            "capturedAt" to FieldValue.serverTimestamp(),
            "status" to "pending",
            "deviceInfo" to deviceInfo(),
            "ocrConfidence" to ocrConfidence,
        )

        val docRef = fs.collection("plateCaptures").add(docData).await()
        val capture = PlateCapture(
            id = docRef.id,
            imageUrl = imageUrl,
            storagePath = storagePath,
            plateNumber = plateNumber,
            capturedBy = user.uid,
            capturedByName = user.fullName,
            capturedAt = System.currentTimeMillis(),
            status = PlateCaptureStatus.PENDING,
            deviceInfo = deviceInfo(),
            ocrConfidence = ocrConfidence,
        )

        _captures.value = listOf(capture) + _captures.value
        return Result.success(capture)
    }

    private fun saveDemoCapture(
        user: AppUser,
        bitmap: Bitmap,
        plateNumber: String?,
        ocrConfidence: Float?,
    ): PlateCapture {
        val baos = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, 80, baos)
        val base64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
        val imageUrl = "data:image/jpeg;base64,$base64"

        val capture = PlateCapture(
            id = "pc_${System.currentTimeMillis()}",
            imageUrl = imageUrl,
            storagePath = "demo/${user.uid}/${System.currentTimeMillis()}.jpg",
            plateNumber = plateNumber,
            capturedBy = user.uid,
            capturedByName = user.fullName,
            capturedAt = System.currentTimeMillis(),
            status = PlateCaptureStatus.PENDING,
            deviceInfo = deviceInfo(),
            ocrConfidence = ocrConfidence,
        )

        val all = readAllDemoCaptures()
        val updated = listOf(capture) + all
        writeAllDemoCaptures(updated)
        _captures.value = updated.filter { it.capturedBy == user.uid }
        return capture
    }

    private fun readDemoCaptures(uid: String): List<PlateCapture> =
        readAllDemoCaptures().filter { it.capturedBy == uid }

    private fun readAllDemoCaptures(): List<PlateCapture> {
        val raw = prefs.getString("captures", null) ?: return emptyList()
        return raw.split("\n").filter { it.isNotBlank() }.mapNotNull { line ->
            val parts = line.split("|")
            if (parts.size < 9) return@mapNotNull null
            PlateCapture(
                id = parts[0],
                imageUrl = parts[1],
                storagePath = parts[2],
                plateNumber = parts[3].ifBlank { null },
                capturedBy = parts[4],
                capturedByName = parts[5],
                capturedAt = parts[6].toLongOrNull() ?: 0L,
                status = PlateCaptureStatus.valueOf(parts[7]),
                deviceInfo = parts[8].ifBlank { null },
            )
        }.sortedByDescending { it.capturedAt }
    }

    private fun writeAllDemoCaptures(captures: List<PlateCapture>) {
        val serialized = captures.joinToString("\n") { c ->
            listOf(
                c.id,
                c.imageUrl,
                c.storagePath,
                c.plateNumber ?: "",
                c.capturedBy,
                c.capturedByName,
                c.capturedAt.toString(),
                c.status.name,
                c.deviceInfo ?: "",
            ).joinToString("|")
        }
        prefs.edit().putString("captures", serialized).apply()
    }

    private fun deviceInfo(): String =
        "${Build.MANUFACTURER} ${Build.MODEL} (Android ${Build.VERSION.RELEASE})"
}
