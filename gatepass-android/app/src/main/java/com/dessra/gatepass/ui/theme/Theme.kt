package com.dessra.gatepass.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

private val DessraColors = lightColorScheme(
    primary = GatePassColors.Purple,
    onPrimary = Color.White,
    primaryContainer = GatePassColors.PurpleLight,
    secondary = GatePassColors.Pink,
    onSecondary = Color.White,
    background = GatePassColors.Background,
    surface = GatePassColors.Surface,
    onSurface = GatePassColors.TextPrimary,
    onSurfaceVariant = GatePassColors.TextMuted,
    outline = GatePassColors.Border,
)

private val DessraTypography = Typography(
    headlineLarge = TextStyle(fontWeight = FontWeight.Bold, fontSize = 28.sp, letterSpacing = (-0.5).sp),
    headlineMedium = TextStyle(fontWeight = FontWeight.Bold, fontSize = 22.sp),
    titleLarge = TextStyle(fontWeight = FontWeight.SemiBold, fontSize = 20.sp),
    titleMedium = TextStyle(fontWeight = FontWeight.SemiBold, fontSize = 16.sp),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontWeight = FontWeight.Medium, fontSize = 14.sp, letterSpacing = 0.5.sp),
)

@Composable
fun GatePassTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DessraColors,
        typography = DessraTypography,
        content = content,
    )
}
