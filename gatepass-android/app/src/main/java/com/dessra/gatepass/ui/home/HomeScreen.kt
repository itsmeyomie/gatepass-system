package com.dessra.gatepass.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.DirectionsCar
import androidx.compose.material.icons.filled.DirectionsWalk
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.PendingActions
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material3.BadgedBox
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
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.AppRoles
import com.dessra.gatepass.data.ApprovalDecisions
import com.dessra.gatepass.data.ApprovalRepository
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.ui.components.DessraBrandLogo
import com.dessra.gatepass.ui.components.GatePassTopBar
import com.dessra.gatepass.ui.theme.GatePassColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    authRepository: AuthRepository,
    approvalRepository: ApprovalRepository,
    onWalkInCheckIn: () -> Unit,
    onVehicleCheckIn: () -> Unit,
    onViewApprovals: () -> Unit,
    onViewGateStatus: () -> Unit,
    onViewCaptures: () -> Unit,
    onCompanyCarMileage: () -> Unit,
    onViewGatePasses: () -> Unit,
    onViewVisitors: () -> Unit,
    onLogout: () -> Unit,
) {
    val currentUser by authRepository.currentUser.collectAsState()
    val allApprovals by approvalRepository.approvals.collectAsState()
    val role = currentUser?.role
    val canRegister = AppRoles.canRegisterVisitors(role)
    val canListVisitors = AppRoles.canListVisitors(role)
    val canApprove = AppRoles.canApproveVisitors(role)
    val canViewGateStatus = AppRoles.canViewGateStatus(role)

    val filteredApprovals = remember(allApprovals, currentUser) {
        ApprovalRepository.filterByDepartment(allApprovals, AppRoles.departmentFilterFor(currentUser))
    }
    val pendingCount = filteredApprovals.count { it.decision == ApprovalDecisions.PENDING }
    val gateApprovedCount = allApprovals.count { it.decision == ApprovalDecisions.APPROVED }
    val gateDeniedCount = allApprovals.count { it.decision == ApprovalDecisions.REJECTED }
    val gateOnHoldCount = allApprovals.count { it.decision == ApprovalDecisions.ON_HOLD }
    val gateWaitingCount = allApprovals.count { it.decision == ApprovalDecisions.PENDING }

    val tools = buildList {
        if (canListVisitors) {
            add(ToolItem("Visitors", Icons.Default.People, onViewVisitors))
        }
        if (canRegister) {
            add(ToolItem("Recent plates", Icons.Default.History, onViewCaptures))
            add(ToolItem("Company cars", Icons.Default.DirectionsCar, onCompanyCarMileage))
            add(ToolItem("Gate passes", Icons.Default.PersonAdd, onViewGatePasses))
        }
    }

    Scaffold(
        topBar = {
            GatePassTopBar(
                title = "Upstack Smart Gate",
                subtitle = AppRoles.consoleTitle(role),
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
                .padding(20.dp),
        ) {
            HeroCard(
                name = currentUser?.fullName ?: "Officer",
                role = role ?: "Officer",
                subtitle = when {
                    role == "IT Administrator" ->
                        "Full access for testing — register visitors, review approvals, and run every gate workflow."
                    canApprove && canRegister ->
                        "Register visitors at the gate and action approval requests."
                    canApprove ->
                        "Review and approve visitor requests across the organisation."
                    else ->
                        "Register walk-in and vehicle visitors at the gate."
                },
            )

            if (canViewGateStatus) {
                Spacer(Modifier.height(20.dp))
                SectionLabel("Gate desk — visitor status")
                Spacer(Modifier.height(10.dp))
                GateStatusCard(
                    waitingCount = gateWaitingCount,
                    approvedCount = gateApprovedCount,
                    deniedCount = gateDeniedCount,
                    onHoldCount = gateOnHoldCount,
                    onViewGateStatus = onViewGateStatus,
                )
            }

            if (canApprove) {
                Spacer(Modifier.height(20.dp))
                SectionLabel("Visitor approvals")
                Spacer(Modifier.height(10.dp))
                ApprovalsCard(
                    pendingCount = pendingCount,
                    totalCount = filteredApprovals.size,
                    seesAll = AppRoles.seesAllDepartments(role),
                    onViewApprovals = onViewApprovals,
                )
            }

            if (canRegister) {
                Spacer(Modifier.height(20.dp))
                SectionLabel("Gate check-in")
                Spacer(Modifier.height(10.dp))

                CheckInCard(
                    icon = Icons.Default.DirectionsWalk,
                    iconTint = GatePassColors.Purple,
                    title = "Walk-in visitor",
                    description = "Pedestrians, couriers on foot, or guests without a vehicle.",
                    buttonLabel = "Register on foot",
                    buttonColor = GatePassColors.Purple,
                    buttonContentColor = Color.White,
                    onClick = onWalkInCheckIn,
                )

                Spacer(Modifier.height(12.dp))

                CheckInCard(
                    icon = Icons.Default.CameraAlt,
                    iconTint = GatePassColors.Pink,
                    title = "Vehicle check-in",
                    description = "Capture the plate with enhanced OCR, then complete visitor details.",
                    buttonLabel = "Start vehicle check-in",
                    buttonColor = GatePassColors.Pink,
                    buttonContentColor = Color.White,
                    onClick = onVehicleCheckIn,
                )
            }

            if (tools.isNotEmpty()) {
                Spacer(Modifier.height(20.dp))
                SectionLabel("More tools")
                Spacer(Modifier.height(10.dp))
                LazyVerticalGrid(
                    columns = GridCells.Fixed(2),
                    modifier = Modifier.height(((tools.size + 1) / 2 * 110).dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    contentPadding = PaddingValues(bottom = 4.dp),
                    userScrollEnabled = false,
                ) {
                    items(tools) { tool ->
                        Card(
                            onClick = tool.onClick,
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = Color.White),
                            elevation = CardDefaults.cardElevation(2.dp),
                        ) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Icon(tool.icon, contentDescription = null, tint = GatePassColors.Purple)
                                Spacer(Modifier.height(8.dp))
                                Text(tool.label, fontWeight = FontWeight.Medium)
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(20.dp))
            OutlinedButton(onClick = onLogout, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null)
                Text("  Sign out", modifier = Modifier.padding(start = 8.dp))
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun SectionLabel(text: String) {
    Text(text, fontWeight = FontWeight.SemiBold, color = GatePassColors.TextPrimary)
}

@Composable
private fun HeroCard(name: String, role: String, subtitle: String) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.Transparent),
    ) {
        Column(
            modifier = Modifier
                .background(GatePassColors.HeroGradient)
                .padding(24.dp),
        ) {
            DessraBrandLogo(
                height = 48.dp,
                onBrandBackground = true,
                modifier = Modifier.padding(bottom = 16.dp),
            )
            Text(
                "Welcome, $name",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = Color.White,
            )
            Text(role, color = GatePassColors.PinkLight, modifier = Modifier.padding(top = 4.dp))
            Text(
                subtitle,
                color = Color.White.copy(alpha = 0.92f),
                style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.padding(top = 12.dp),
            )
        }
    }
}

@Composable
private fun GateStatusCard(
    waitingCount: Int,
    approvedCount: Int,
    deniedCount: Int,
    onHoldCount: Int,
    onViewGateStatus: () -> Unit,
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(4.dp),
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Text(
                "Know when to allow or deny entry",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
            )
            Text(
                "Departments approve, deny, or hold visitors you register. You'll get a notification when the status changes.",
                style = MaterialTheme.typography.bodySmall,
                color = GatePassColors.TextMuted,
                modifier = Modifier.padding(top = 6.dp, bottom = 14.dp),
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                GateStatPill("Waiting", waitingCount, GatePassColors.Pending, Modifier.weight(1f))
                GateStatPill("Approved", approvedCount, GatePassColors.Success, Modifier.weight(1f))
                GateStatPill("Denied", deniedCount, GatePassColors.Rejected, Modifier.weight(1f))
                GateStatPill("Hold", onHoldCount, GatePassColors.Hold, Modifier.weight(1f))
            }
            Spacer(Modifier.height(16.dp))
            Button(
                onClick = onViewGateStatus,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = GatePassColors.Purple),
            ) {
                Text("View visitor status")
            }
        }
    }
}

@Composable
private fun GateStatPill(label: String, count: Int, color: Color, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .background(color.copy(alpha = 0.12f), RoundedCornerShape(10.dp))
            .padding(vertical = 10.dp, horizontal = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            count.toString(),
            fontWeight = FontWeight.Bold,
            color = color,
            style = MaterialTheme.typography.titleMedium,
        )
        Text(label, style = MaterialTheme.typography.labelSmall, color = GatePassColors.TextMuted)
    }
}

@Composable
private fun ApprovalsCard(
    pendingCount: Int,
    totalCount: Int,
    seesAll: Boolean,
    onViewApprovals: () -> Unit,
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(4.dp),
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    BadgedBox(
                        badge = {
                            if (pendingCount > 0) {
                                Box(
                                    modifier = Modifier
                                        .size(20.dp)
                                        .clip(CircleShape)
                                        .background(GatePassColors.Pink),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(
                                        if (pendingCount > 9) "9+" else pendingCount.toString(),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = Color.White,
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                            }
                        },
                    ) {
                        Icon(
                            Icons.Default.PendingActions,
                            contentDescription = null,
                            tint = GatePassColors.Purple,
                            modifier = Modifier.size(32.dp),
                        )
                    }
                    Column(modifier = Modifier.padding(start = 12.dp)) {
                        Text("Approvals", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text(
                            if (seesAll) "All departments" else "Your department",
                            style = MaterialTheme.typography.bodySmall,
                            color = GatePassColors.TextMuted,
                        )
                    }
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        pendingCount.toString(),
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = GatePassColors.Pink,
                    )
                    Text("pending", style = MaterialTheme.typography.labelSmall, color = GatePassColors.TextMuted)
                }
            }

            Spacer(Modifier.height(8.dp))
            Text(
                "$totalCount total requests · Tap to review pending and processed visitors.",
                style = MaterialTheme.typography.bodySmall,
                color = GatePassColors.TextMuted,
                modifier = Modifier.padding(bottom = 16.dp),
            )

            Button(
                onClick = onViewApprovals,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = GatePassColors.Purple),
            ) {
                Icon(Icons.Default.PendingActions, contentDescription = null)
                Text("  Open approvals", modifier = Modifier.padding(start = 8.dp))
            }
        }
    }
}

@Composable
private fun CheckInCard(
    icon: ImageVector,
    iconTint: Color,
    title: String,
    description: String,
    buttonLabel: String,
    buttonColor: Color,
    buttonContentColor: Color,
    onClick: () -> Unit,
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(2.dp),
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Icon(icon, contentDescription = null, tint = iconTint)
            Spacer(Modifier.height(8.dp))
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text(
                description,
                style = MaterialTheme.typography.bodySmall,
                color = GatePassColors.TextMuted,
                modifier = Modifier.padding(top = 6.dp, bottom = 14.dp),
            )
            Button(
                onClick = onClick,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(
                    containerColor = buttonColor,
                    contentColor = buttonContentColor,
                ),
            ) {
                Text(buttonLabel, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

private data class ToolItem(val label: String, val icon: ImageVector, val onClick: () -> Unit)
