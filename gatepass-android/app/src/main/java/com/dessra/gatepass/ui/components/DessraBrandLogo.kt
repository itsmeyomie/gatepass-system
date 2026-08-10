package com.dessra.gatepass.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.R
import com.dessra.gatepass.ui.theme.GatePassColors

@Composable
fun DessraBrandLogo(
    modifier: Modifier = Modifier,
    height: Dp = 56.dp,
    onBrandBackground: Boolean = true,
    showCompanyName: Boolean = false,
) {
    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        val logoSurface = if (onBrandBackground) {
            Modifier
                .clip(RoundedCornerShape(14.dp))
                .background(Color.White)
                .padding(horizontal = 14.dp, vertical = 10.dp)
        } else {
            Modifier
        }

        Box(contentAlignment = Alignment.Center) {
            Image(
                painter = painterResource(R.drawable.dessra_logo),
                contentDescription = "Dessra Ventures Limited",
                modifier = logoSurface.height(height),
                contentScale = ContentScale.Fit,
            )
        }

        if (showCompanyName) {
            Spacer(Modifier.height(8.dp))
            Text(
                text = "Dessra Ventures Limited",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Medium,
                color = if (onBrandBackground) Color.White.copy(alpha = 0.92f) else GatePassColors.TextMuted,
            )
        }
    }
}
