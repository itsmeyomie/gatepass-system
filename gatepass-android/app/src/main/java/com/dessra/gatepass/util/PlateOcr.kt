package com.dessra.gatepass.util

data class PlateOcrResult(
    val plate: String,
    val confidence: Float,
)

object PlateOcr {
    private val keStandard = Regex("\\b([A-Z]{3})\\s?(\\d{3})\\s?([A-Z])\\b")
    private val keCompact = Regex("\\b([A-Z]{3})(\\d{3})([A-Z])\\b")
    private val keOld = Regex("\\b([A-Z]{2})\\s?(\\d{4})\\s?([A-Z]?)\\b")
    private val gov = Regex("\\b(GK|KG|K[A-Z])\\s?(\\d{3,4})\\s?([A-Z]?)\\b")
    private val generic = Regex("\\b([A-Z0-9]{5,8})\\b")

    fun extractPlate(text: String): String = extractBest(text)?.plate.orEmpty()

    fun extractBest(text: String): PlateOcrResult? {
        val cleaned = text.uppercase()
            .replace(Regex("[^A-Z0-9\\s]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
        if (cleaned.isBlank()) return null

        val candidates = mutableListOf<PlateOcrResult>()

        keStandard.find(cleaned)?.let {
            candidates.add(PlateOcrResult(formatKe(it), 0.98f))
        }
        keCompact.find(cleaned.replace(" ", ""))?.let {
            candidates.add(PlateOcrResult("${it.groupValues[1]} ${it.groupValues[2]}${it.groupValues[3]}", 0.96f))
        }
        keOld.find(cleaned)?.let {
            val plate = "${it.groupValues[1]} ${it.groupValues[2]}${it.groupValues[3]}".trim()
            candidates.add(PlateOcrResult(plate, 0.88f))
        }
        gov.find(cleaned)?.let {
            candidates.add(PlateOcrResult("${it.groupValues[1]} ${it.groupValues[2]}${it.groupValues[3]}".trim(), 0.85f))
        }

        cleaned.split(" ").filter { it.length in 5..8 }
            .filter { token -> token.any { it.isLetter() } && token.any { it.isDigit() } }
            .forEach { token ->
                candidates.add(PlateOcrResult(token, 0.65f))
            }

        generic.findAll(cleaned.replace(" ", "")).forEach { match ->
            val token = match.groupValues[1]
            if (token.any { it.isLetter() } && token.any { it.isDigit() }) {
                candidates.add(PlateOcrResult(token, 0.55f))
            }
        }

        return candidates.maxByOrNull { it.confidence }
    }

    private fun formatKe(match: MatchResult): String =
        "${match.groupValues[1]} ${match.groupValues[2]}${match.groupValues[3]}"

    fun isLikelyValid(plate: String): Boolean {
        val p = plate.trim().uppercase()
        if (p.isBlank()) return false
        return keStandard.matches(p.replace("  ", " ")) ||
            keCompact.matches(p.replace(" ", "")) ||
            (p.any { it.isLetter() } && p.any { it.isDigit() } && p.length >= 5)
    }
}
