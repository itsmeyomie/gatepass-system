package com.dessra.gatepass.util

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import kotlin.math.max
import kotlin.math.min

object PlateImageProcessor {
    /** Builds enhanced variants to improve OCR on plates in varied lighting. */
    fun variants(source: Bitmap): List<Bitmap> {
        val list = mutableListOf<Bitmap>()
        list.add(source)
        list.add(toGrayscale(source))
        list.add(highContrast(source))
        centerCrop(source, 0.72f)?.let { crop ->
            list.add(crop)
            list.add(highContrast(crop))
        }
        return list.distinctBy { it.width to it.height }
    }

    private fun toGrayscale(source: Bitmap): Bitmap {
        val out = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val paint = Paint().apply {
            colorFilter = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(0f) })
        }
        canvas.drawBitmap(source, 0f, 0f, paint)
        return out
    }

    private fun highContrast(source: Bitmap): Bitmap {
        val out = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val cm = ColorMatrix(
            floatArrayOf(
                1.35f, 0f, 0f, 0f, -35f,
                0f, 1.35f, 0f, 0f, -35f,
                0f, 0f, 1.35f, 0f, -35f,
                0f, 0f, 0f, 1f, 0f,
            ),
        )
        val paint = Paint().apply { colorFilter = ColorMatrixColorFilter(cm) }
        canvas.drawBitmap(source, 0f, 0f, paint)
        return out
    }

    private fun centerCrop(source: Bitmap, fraction: Float): Bitmap? {
        val w = (source.width * fraction).toInt().coerceAtLeast(1)
        val h = (source.height * fraction).toInt().coerceAtLeast(1)
        val x = max(0, (source.width - w) / 2)
        val y = max(0, (source.height - h) / 2)
        return runCatching {
            Bitmap.createBitmap(source, x, y, min(w, source.width - x), min(h, source.height - y))
        }.getOrNull()
    }
}
