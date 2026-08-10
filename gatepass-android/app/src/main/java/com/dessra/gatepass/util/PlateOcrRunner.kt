package com.dessra.gatepass.util

import android.graphics.Bitmap
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.tasks.await

object PlateOcrRunner {
    suspend fun runEnhanced(bitmap: Bitmap): PlateOcrResult? {
        return try {
            val scaled = CameraCaptureUtils.downscaleForProcessing(bitmap)
            val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
            var best: PlateOcrResult? = null
            for (variant in PlateImageProcessor.variants(scaled)) {
                val text = runCatching {
                    recognizer.process(InputImage.fromBitmap(variant, 0)).await().text
                }.getOrNull() ?: continue
                val candidate = PlateOcr.extractBest(text) ?: continue
                if (best == null || candidate.confidence > best!!.confidence) {
                    best = candidate
                }
                if (candidate.confidence >= 0.96f) break
            }
            best
        } catch (_: OutOfMemoryError) {
            null
        } catch (_: Exception) {
            null
        }
    }

    suspend fun runSimple(bitmap: Bitmap): String {
        return try {
            val scaled = CameraCaptureUtils.downscaleForProcessing(bitmap)
            val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
            val result = recognizer.process(InputImage.fromBitmap(scaled, 0)).await()
            PlateOcr.extractPlate(result.text)
        } catch (_: Exception) {
            ""
        }
    }
}
