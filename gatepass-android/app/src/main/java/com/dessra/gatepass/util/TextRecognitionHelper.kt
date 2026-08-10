package com.dessra.gatepass.util

import android.graphics.Bitmap
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.tasks.await

object TextRecognitionHelper {
    suspend fun recognizeText(bitmap: Bitmap): String {
        return try {
            val scaled = CameraCaptureUtils.downscaleForProcessing(bitmap)
            val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
            val image = InputImage.fromBitmap(scaled, 0)
            recognizer.process(image).await().text
        } catch (_: OutOfMemoryError) {
            ""
        } catch (_: Exception) {
            ""
        }
    }
}
