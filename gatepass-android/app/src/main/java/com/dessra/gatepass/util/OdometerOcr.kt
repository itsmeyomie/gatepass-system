package com.dessra.gatepass.util

object OdometerOcr {
    /** Extract the most likely odometer reading (km) from OCR text. */
    fun extractOdometer(text: String): Double? {
        val normalized = text.replace(Regex("[^\\d.,\\s]"), " ")
        val tokens = Regex("\\d[\\d,.\\s]{1,}\\d|\\d{3,7}").findAll(normalized).map { it.value }

        val values = tokens.mapNotNull { token ->
            val digits = token.replace(Regex("[^\\d.]"), "")
            digits.toDoubleOrNull()?.takeIf { it in 0.0..9_999_999.0 }
        }.toList()

        if (values.isEmpty()) return null

        val plausible = values.filter { it >= 100 }
        val pool = plausible.ifEmpty { values }
        return kotlin.math.round(pool.maxOrNull()!! * 10) / 10.0
    }
}
