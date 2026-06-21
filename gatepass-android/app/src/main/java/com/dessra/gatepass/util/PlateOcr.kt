package com.dessra.gatepass.util

object PlateOcr {
    /**
     * Extract a plate-like token from ML Kit OCR text.
     * Mirrors the web app's Kenyan plate heuristic.
     */
    fun extractPlate(text: String): String {
        val cleaned = text.uppercase()
            .replace(Regex("[^A-Z0-9\\s]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()

        val kePattern = Regex("\\b([A-Z]{3})\\s?(\\d{3})\\s?([A-Z])\\b")
        val keMatch = kePattern.find(cleaned)
        if (keMatch != null) {
            return "${keMatch.groupValues[1]} ${keMatch.groupValues[2]}${keMatch.groupValues[3]}"
        }

        val tokens = cleaned.split(" ").filter { it.length in 5..8 }
        val candidate = tokens
            .filter { it.any { c -> c.isLetter() } && it.any { c -> c.isDigit() } }
            .maxByOrNull { it.length }

        return candidate ?: cleaned.replace(" ", "").take(8)
    }
}
