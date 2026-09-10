package com.dessra.gatepass.ui.theme

import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color

/** Dessra Ventures brand palette — matches web app (styles.scss / BRD). */
object GatePassColors {
    val Purple = Color(0xFF6D28D9)
    val PurpleDark = Color(0xFF4C1D95)
    val PurpleDeep = Color(0xFF2E1065)
    val PurpleLight = Color(0xFFA78BFA)
    val PurpleTint = Color(0xFFF4F1FC)
    val Pink = Color(0xFFDB2777)
    val PinkDark = Color(0xFF9D174D)
    val PinkLight = Color(0xFFF9A8D4)

    val Surface = Color.White
    val Background = Color(0xFFF7F6FB)
    val BackgroundMuted = Color(0xFFF1EEF8)
    val TextPrimary = Color(0xFF1A1723)
    val TextMuted = Color(0xFF635D75)
    val TextTertiary = Color(0xFF9892A8)
    val Border = Color(0xFFE6E2F0)
    val BorderStrong = Color(0xFFD6D0E6)

    val Success = Color(0xFF047857)
    val SuccessBg = Color(0xFFD1FAE5)
    val Pending = Color(0xFFB45309)
    val PendingBg = Color(0xFFFEF3C7)
    val Rejected = Color(0xFFB91C1C)
    val RejectedBg = Color(0xFFFEE2E2)
    val Hold = Color(0xFF9A3412)
    val HoldBg = Color(0xFFFFEDD5)

    /** Reserved for a single hero moment (login screen) — not general chrome. */
    val HeroGradient = Brush.linearGradient(listOf(PurpleDeep, Color(0xFF241056), Color(0xFF0F0F14)))
    val BrandGradientSoft = Brush.linearGradient(
        listOf(Purple.copy(alpha = 0.08f), Pink.copy(alpha = 0.08f)),
    )

    /**
     * Ambient screen background — a soft diagonal aurora through faint brand
     * tints, mirroring the web app's animated mesh. Kept static (no runtime
     * animation) since continuously animating a full-screen gradient behind
     * every Compose screen has a real battery/recomposition cost on mobile;
     * a still gradient still reads as considered rather than a flat fill.
     */
    val AppBackgroundBrush = Brush.linearGradient(
        colors = listOf(
            Background,
            Color(0xFFF1ECFB),
            Background,
            Color(0xFFFBEFF5),
            Background,
        ),
    )
}
