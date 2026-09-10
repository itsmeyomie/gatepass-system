package com.dessra.gatepass.ui.login

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.data.DemoAuth
import com.dessra.gatepass.ui.components.DessraBrandLogo
import com.dessra.gatepass.ui.theme.GatePassColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LoginScreen(
    authRepository: AuthRepository,
    isDemoMode: Boolean,
    onLoggedIn: () -> Unit,
) {
    var email by remember { mutableStateOf(if (isDemoMode) "security@acmelogistics.com" else "") }
    var password by remember { mutableStateOf(if (isDemoMode) AuthRepository.DEMO_PASSWORD else "") }
    var showPassword by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    var activateMode by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(GatePassColors.HeroGradient)
                .padding(horizontal = 24.dp, vertical = 40.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            DessraBrandLogo(
                height = 72.dp,
                onBrandBackground = true,
                showCompanyName = true,
            )
            Spacer(Modifier.height(16.dp))
            Text(
                text = "Upstack Smart Gate System",
                style = MaterialTheme.typography.headlineLarge,
                fontWeight = FontWeight.Bold,
                color = Color.White,
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Upstack Smart Gate — Field & Department App",
                style = MaterialTheme.typography.bodyLarge,
                color = Color.White.copy(alpha = 0.9f),
            )
            if (isDemoMode) {
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "Demo mode — matches web app credentials",
                    style = MaterialTheme.typography.labelMedium,
                    color = Color.White.copy(alpha = 0.75f),
                )
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            if (!isDemoMode) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    FilterChip(
                        selected = !activateMode,
                        onClick = { activateMode = false },
                        label = { Text("Sign In") },
                    )
                    FilterChip(
                        selected = activateMode,
                        onClick = { activateMode = true },
                        label = { Text("Activate Account") },
                    )
                }
                Spacer(Modifier.height(12.dp))
                if (activateMode) {
                    Text(
                        text = "First login — use the email and password IT gave you.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
                    )
                    Spacer(Modifier.height(8.dp))
                }
            }

            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
            )

            Spacer(Modifier.height(12.dp))

            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    IconButton(onClick = { showPassword = !showPassword }) {
                        Icon(
                            imageVector = if (showPassword) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                            contentDescription = if (showPassword) "Hide password" else "Show password",
                        )
                    }
                },
                shape = RoundedCornerShape(12.dp),
            )

            error?.let {
                Spacer(Modifier.height(8.dp))
                Text(text = it, color = MaterialTheme.colorScheme.error)
            }

            Spacer(Modifier.height(24.dp))

            Button(
                onClick = {
                    loading = true
                    error = null
                    scope.launch {
                        val result = if (activateMode && !isDemoMode) {
                            authRepository.activateAccount(email, password)
                        } else {
                            authRepository.login(email, password)
                        }
                        loading = false
                        result.fold(
                            onSuccess = { onLoggedIn() },
                            onFailure = { error = it.message ?: "Login failed" },
                        )
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                enabled = !loading,
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = GatePassColors.Purple),
            ) {
                if (loading) {
                    CircularProgressIndicator(modifier = Modifier.height(20.dp))
                } else {
                    Text(if (activateMode && !isDemoMode) "Activate Account" else "Sign In")
                }
            }

            if (isDemoMode) {
                Spacer(Modifier.height(28.dp))
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text("Quick demo access", fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "All accounts use password demo123",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f),
                        )
                        Spacer(Modifier.height(12.dp))

                        Text(
                            text = "Field Officers",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = GatePassColors.Purple,
                        )
                        Spacer(Modifier.height(6.dp))
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            DemoChip("Security", "security@acmelogistics.com") { email = it; password = DemoAuth.DEMO_PASSWORD }
                            DemoChip("Supervisor", "supervisor@acmelogistics.com") { email = it; password = DemoAuth.DEMO_PASSWORD }
                        }

                        Spacer(Modifier.height(16.dp))
                        Text(
                            text = "Administration",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = GatePassColors.Pink,
                        )
                        Spacer(Modifier.height(6.dp))
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            DemoChip("IT Admin", "admin@acmelogistics.com") { email = it; password = DemoAuth.DEMO_PASSWORD }
                            DemoChip("Management", "management@acmelogistics.com") { email = it; password = DemoAuth.DEMO_PASSWORD }
                        }

                        Spacer(Modifier.height(16.dp))
                        Text(
                            text = "Department Officers",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = GatePassColors.Purple,
                        )
                        Spacer(Modifier.height(6.dp))
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            DemoAuth.departmentOfficerAccounts.forEach { user ->
                                DemoChip(
                                    label = user.department ?: user.role,
                                    email = user.email,
                                ) { picked ->
                                    email = picked
                                    password = DemoAuth.DEMO_PASSWORD
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DemoChip(label: String, email: String, onPick: (String) -> Unit) {
    FilterChip(
        selected = false,
        onClick = { onPick(email) },
        label = { Text(label) },
        colors = FilterChipDefaults.filterChipColors(
            containerColor = Color(0xFFF3F4F6),
        ),
    )
}
