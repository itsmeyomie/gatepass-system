package com.dessra.gatepass.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val Purple = Color(0xFF7C3AED)
private val Pink = Color(0xFFE91E63)
private val DarkBg = Color(0xFF1A1A2E)

private val LightColors = lightColorScheme(
    primary = Purple,
    secondary = Pink,
    background = Color(0xFFF8F9FA),
    surface = Color.White,
)

private val DarkColors = darkColorScheme(
    primary = Purple,
    secondary = Pink,
    background = DarkBg,
    surface = Color(0xFF252540),
)

@Composable
fun GatePassTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LightColors,
        content = content,
    )
}
