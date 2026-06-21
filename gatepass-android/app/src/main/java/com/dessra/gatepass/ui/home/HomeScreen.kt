package com.dessra.gatepass.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.DirectionsCar
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.AuthRepository

private val Purple = Color(0xFF7C3AED)
private val Pink = Color(0xFFE91E63)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    authRepository: AuthRepository,
    onCapturePlate: () -> Unit,
    onViewCaptures: () -> Unit,
    onCompanyCarMileage: () -> Unit,
    onViewGatePasses: () -> Unit,
    onLogout: () -> Unit,
) {
    val currentUser by authRepository.currentUser.collectAsState()

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Dessra GatePass") },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Purple,
                    titleContentColor = Color.White,
                ),
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(
                    Brush.verticalGradient(
                        listOf(Color(0xFFF8F9FA), Color.White),
                    ),
                )
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                text = "Welcome, ${currentUser?.fullName ?: "Officer"}",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = currentUser?.role ?: "Security Officer",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
            )

            if (authRepository.isDemoMode) {
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "Demo mode — photos saved on this phone only",
                    style = MaterialTheme.typography.labelMedium,
                    color = Pink,
                )
            }

            Spacer(Modifier.height(32.dp))

            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        text = "What would you like to do?",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                    )

                    Button(
                        onClick = onCapturePlate,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Purple),
                    ) {
                        Icon(Icons.Default.CameraAlt, contentDescription = null)
                        Text("  Capture Number Plate", modifier = Modifier.padding(start = 8.dp))
                    }

                    OutlinedButton(
                        onClick = onViewCaptures,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Default.History, contentDescription = null)
                        Text("  View Recent Captures", modifier = Modifier.padding(start = 8.dp))
                    }

                    Button(
                        onClick = onCompanyCarMileage,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Pink),
                    ) {
                        Icon(Icons.Default.DirectionsCar, contentDescription = null)
                        Text("  Company Car Mileage", modifier = Modifier.padding(start = 8.dp))
                    }

                    OutlinedButton(
                        onClick = onViewGatePasses,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("  View Gate Passes")
                    }

                    OutlinedButton(
                        onClick = onLogout,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null)
                        Text("  Sign Out", modifier = Modifier.padding(start = 8.dp))
                    }
                }
            }
        }
    }
}
