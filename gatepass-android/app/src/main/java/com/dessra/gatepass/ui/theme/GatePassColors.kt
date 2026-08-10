package com.dessra.gatepass.ui.theme

import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color

/** Dessra Ventures brand palette — matches web app (styles.scss / BRD). */
object GatePassColors {
    val Purple = Color(0xFF7C3AED)
    val PurpleDark = Color(0xFF5B21B6)
    val PurpleLight = Color(0xFFA78BFA)
    val Pink = Color(0xFFEC4899)
    val PinkDark = Color(0xFFDB2777)
    val PinkLight = Color(0xFFF9A8D4)

    val Surface = Color.White
    val Background = Color(0xFFF5F3FB)
    val BackgroundMuted = Color(0xFFF3F0FA)
    val TextPrimary = Color(0xFF16121F)
    val TextMuted = Color(0xFF6B6580)
    val Border = Color(0xFFE8E3F2)

    val Success = Color(0xFF10B981)
    val SuccessBg = Color(0xFFD1FAE5)
    val Pending = Color(0xFFF59E0B)
    val PendingBg = Color(0xFFFEF3C7)
    val Rejected = Color(0xFFEF4444)
    val RejectedBg = Color(0xFFFEE2E2)
    val Hold = Color(0xFFD97706)
    val HoldBg = Color(0xFFFFEDD5)

    val BrandGradient = Brush.linearGradient(listOf(Purple, Pink))
    val BrandGradientSoft = Brush.linearGradient(
        listOf(Purple.copy(alpha = 0.12f), Pink.copy(alpha = 0.12f)),
    )
    val HeroGradient = Brush.linearGradient(listOf(PurpleDark, Purple, Pink))
    val HeaderGradient = Brush.horizontalGradient(listOf(Purple, Pink))
}
