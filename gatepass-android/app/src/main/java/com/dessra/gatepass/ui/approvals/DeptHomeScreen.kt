package com.dessra.gatepass.ui.approvals

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.PendingActions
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
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.BuildConfig
import com.dessra.gatepass.data.ApprovalDecisions
import com.dessra.gatepass.data.ApprovalRepository
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.ui.components.DessraBrandLogo
import com.dessra.gatepass.ui.components.GatePassTopBar
import com.dessra.gatepass.ui.theme.GatePassColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DeptHomeScreen(
    authRepository: AuthRepository,
    approvalRepository: ApprovalRepository,
    onViewApprovals: () -> Unit,
    onLogout: () -> Unit,
) {
    val currentUser by authRepository.currentUser.collectAsState()
    val allApprovals by approvalRepository.approvals.collectAsState()
    val filtered = ApprovalRepository.filterByDepartment(
        allApprovals,
        currentUser?.department,
    )
    val pendingCount = filtered.count { it.decision == ApprovalDecisions.PENDING }

    Scaffold(
        topBar = {
            GatePassTopBar(
                title = "Upstack Smart Gate",
                subtitle = "Department Console",
                onLogout = onLogout,
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(GatePassColors.AppBackgroundBrush)
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = Color.Transparent),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(GatePassColors.HeroGradient)
                        .padding(24.dp),
                ) {
                    DessraBrandLogo(
                        height = 48.dp,
                        onBrandBackground = true,
                        modifier = Modifier.padding(bottom = 16.dp),
                    )
                    Text(
                        text = "Welcome, ${currentUser?.fullName ?: "Officer"}",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = Color.White,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = currentUser?.department ?: "Department",
                        style = MaterialTheme.typography.titleMedium,
                        color = GatePassColors.PinkLight,
                    )
                    Text(
                        text = "Department Officer",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.8f),
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                StatCard(
                    modifier = Modifier.weight(1f),
                    label = "Pending",
                    value = pendingCount.toString(),
                    accent = GatePassColors.Pink,
                )
                StatCard(
                    modifier = Modifier.weight(1f),
                    label = "Total",
                    value = filtered.size.toString(),
                    accent = GatePassColors.Purple,
                )
            }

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
                    Icon(Icons.Default.PendingActions, contentDescription = null, tint = GatePassColors.Purple)
                    Text(
                        text = "Visitor Approvals",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        text = "Review and approve visitor requests routed to your department.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = GatePassColors.TextMuted,
                    )
                    Button(
                        onClick = onViewApprovals,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = GatePassColors.Purple),
                    ) {
                        Icon(Icons.Default.PendingActions, contentDescription = null)
                        Text("  Open Approvals", modifier = Modifier.padding(start = 8.dp))
                    }
                }
            }

            OutlinedButton(
                onClick = onLogout,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = GatePassColors.Purple),
            ) {
                Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null)
                Text("  Sign Out", modifier = Modifier.padding(start = 8.dp))
            }

            if (BuildConfig.DEBUG || BuildConfig.USE_DEMO_MODE) {
                if (approvalRepository.relayActive) {
                    Text(
                        text = "Wi-Fi sync active → ${BuildConfig.TEST_RELAY_URL}",
                        style = MaterialTheme.typography.labelMedium,
                        color = GatePassColors.Success,
                        modifier = Modifier.align(Alignment.CenterHorizontally),
                    )
                } else if (authRepository.isDemoMode) {
                    Text(
                        text = "Demo mode — local data only",
                        style = MaterialTheme.typography.labelMedium,
                        color = GatePassColors.Pink,
                        modifier = Modifier.align(Alignment.CenterHorizontally),
                    )
                }
            }
        }
    }
}

@Composable
private fun StatCard(
    modifier: Modifier = Modifier,
    label: String,
    value: String,
    accent: Color,
) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Icon(Icons.Default.CheckCircle, contentDescription = null, tint = accent)
            Spacer(Modifier.height(8.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold,
                color = accent,
            )
            Text(
                text = label,
                style = MaterialTheme.typography.bodySmall,
                color = GatePassColors.TextMuted,
            )
        }
    }
}
