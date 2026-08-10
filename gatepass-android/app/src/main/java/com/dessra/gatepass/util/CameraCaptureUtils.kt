package com.dessra.gatepass.util

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.ImageProxy
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.nio.ByteBuffer
import kotlin.math.max

object CameraCaptureUtils {
    fun hasCameraPermission(context: Context): Boolean =
        ContextCompat.checkSelfPermission(context, android.Manifest.permission.CAMERA) ==
            android.content.pm.PackageManager.PERMISSION_GRANTED

    fun imageProxyToBitmap(image: ImageProxy): Bitmap? {
        return try {
            val buffer: ByteBuffer = image.planes[0].buffer
            val bytes = ByteArray(buffer.remaining())
            buffer.get(bytes)
            val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
            val matrix = Matrix().apply { postRotate(image.imageInfo.rotationDegrees.toFloat()) }
            Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
        } catch (_: Exception) {
            null
        }
    }

    /** Downscale large camera frames before OCR to reduce OOM risk on low-RAM devices. */
    fun downscaleForProcessing(source: Bitmap, maxDimension: Int = 1600): Bitmap {
        val maxSide = max(source.width, source.height)
        if (maxSide <= maxDimension) return source
        val scale = maxDimension.toFloat() / maxSide
        val w = (source.width * scale).toInt().coerceAtLeast(1)
        val h = (source.height * scale).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(source, w, h, true)
    }

    /** Creates a FileProvider URI under app cache (Android 14+ compatible). */
    fun createCaptureUri(context: Context, prefix: String = "plate"): Uri? {
        return try {
            val dir = File(context.cacheDir, "captures").apply { mkdirs() }
            val file = File.createTempFile(prefix, ".jpg", dir)
            FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                file,
            )
        } catch (_: Exception) {
            null
        }
    }

    fun loadBitmapFromUri(context: Context, uri: Uri): Bitmap? {
        return try {
            context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
        } catch (_: Exception) {
            null
        }
    }
}

data class CameraPermissionState(
    val granted: Boolean,
    val request: () -> Unit,
)

@Composable
fun rememberCameraPermissionState(
    requestOnLaunch: Boolean = false,
): CameraPermissionState {
    val context = LocalContext.current
    var granted by remember {
        mutableStateOf(CameraCaptureUtils.hasCameraPermission(context))
    }
    val launcher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted = it }

    val request = remember {
        { launcher.launch(android.Manifest.permission.CAMERA) }
    }

    androidx.compose.runtime.LaunchedEffect(requestOnLaunch) {
        if (requestOnLaunch && !granted) {
            request()
        }
    }

    return CameraPermissionState(granted = granted, request = request)
}
