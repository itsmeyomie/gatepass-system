package com.dessra.gatepass.ui.approvals

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Inbox
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.AppRoles
import com.dessra.gatepass.data.Approval
import com.dessra.gatepass.data.ApprovalDecisions
import com.dessra.gatepass.data.ApprovalRepository
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.ui.components.DecisionStatusBadge
import com.dessra.gatepass.ui.components.GatePassTopBar
import com.dessra.gatepass.ui.theme.GatePassColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ApprovalListScreen(
    authRepository: AuthRepository,
    approvalRepository: ApprovalRepository,
    onBack: () -> Unit,
    onOpenDetail: (String) -> Unit,
    onLogout: () -> Unit,
) {
    val currentUser by authRepository.currentUser.collectAsState()
    val allApprovals by approvalRepository.approvals.collectAsState()
    var showPending by remember { mutableStateOf(true) }

    val filtered = remember(allApprovals, currentUser) {
        ApprovalRepository.filterByDepartment(allApprovals, AppRoles.departmentFilterFor(currentUser))
    }
    val displayed = remember(filtered, showPending) {
        ApprovalRepository.filterByTab(filtered, showPending)
    }
    val scopeLabel = if (AppRoles.seesAllDepartments(currentUser?.role)) "All departments" else currentUser?.department
    val canAction = AppRoles.canApproveVisitors(currentUser?.role)
    val snackbarHostState = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    Scaffold(
        topBar = {
            GatePassTopBar(
                title = "Visitor Approvals",
                subtitle = scopeLabel,
                onBack = onBack,
                onLogout = onLogout,
            )
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(GatePassColors.AppBackgroundBrush),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilterChip(
                    selected = showPending,
                    onClick = { showPending = true },
                    label = { Text("Pending") },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = GatePassColors.Pink.copy(alpha = 0.15f),
                        selectedLabelColor = GatePassColors.Pink,
                    ),
                )
                FilterChip(
                    selected = !showPending,
                    onClick = { showPending = false },
                    label = { Text("Processed") },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = GatePassColors.Purple.copy(alpha = 0.15f),
                        selectedLabelColor = GatePassColors.Purple,
                    ),
                )
            }

            if (displayed.isEmpty()) {
                EmptyApprovalsState(pending = showPending, modifier = Modifier.weight(1f))
            } else {
                LazyColumn(
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(displayed, key = { it.id }) { approval ->
                        ApprovalCard(
                            approval = approval,
                            canQuickAction = !showPending && canAction && approval.decision == ApprovalDecisions.ON_HOLD,
                            onClick = { onOpenDetail(approval.id) },
                            onApprove = {
                                val officer = currentUser?.fullName ?: "Officer"
                                scope.launch {
                                    approvalRepository.approve(approval.id, officer, null).fold(
                                        onSuccess = {
                                            snackbarHostState.showSnackbar("${it.visitorName} approved")
                                        },
                                        onFailure = {
                                            snackbarHostState.showSnackbar(it.message ?: "Action failed")
                                        },
                                    )
                                }
                            },
                            onReject = {
                                val officer = currentUser?.fullName ?: "Officer"
                                scope.launch {
                                    approvalRepository.reject(approval.id, officer, null).fold(
                                        onSuccess = {
                                            snackbarHostState.showSnackbar("${it.visitorName} denied entry")
                                        },
                                        onFailure = {
                                            snackbarHostState.showSnackbar(it.message ?: "Action failed")
                                        },
                                    )
                                }
                            },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ApprovalCard(
    approval: Approval,
    canQuickAction: Boolean,
    onClick: () -> Unit,
    onApprove: () -> Unit,
    onReject: () -> Unit,
) {
    Card(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = approval.visitorName,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                )
                DepartmentBadge(approval.department)
            }
            Spacer(Modifier.height(6.dp))
            Text(
                text = approval.purpose,
                style = MaterialTheme.typography.bodyMedium,
                color = GatePassColors.TextMuted,
            )
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Visiting: ${approval.personVisited}",
                    style = MaterialTheme.typography.bodySmall,
                    color = GatePassColors.TextMuted,
                    modifier = Modifier.weight(1f),
                )
                Text(
                    text = formatTimeAgo(approval.requestedAt),
                    style = MaterialTheme.typography.bodySmall,
                    color = GatePassColors.TextMuted.copy(alpha = 0.8f),
                )
            }
            Spacer(Modifier.height(8.dp))
            DecisionStatusBadge(approval.decision)
            approval.decidedBy?.let { officer ->
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "By $officer",
                    style = MaterialTheme.typography.bodySmall,
                    color = GatePassColors.TextMuted,
                )
            }
            if (canQuickAction) {
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "Release from hold with a final decision",
                    style = MaterialTheme.typography.bodySmall,
                    color = GatePassColors.Hold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Button(
                        onClick = onApprove,
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.buttonColors(containerColor = GatePassColors.Success),
                    ) {
                        Text("Approve", maxLines = 1)
                    }
                    OutlinedButton(
                        onClick = onReject,
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = GatePassColors.Rejected),
                    ) {
                        Text("Deny", maxLines = 1)
                    }
                }
            }
        }
    }
}

@Composable
private fun DepartmentBadge(department: String) {
    Text(
        text = department,
        modifier = Modifier
            .background(GatePassColors.BrandGradientSoft, RoundedCornerShape(8.dp))
            .padding(horizontal = 10.dp, vertical = 4.dp),
        style = MaterialTheme.typography.labelSmall,
        fontWeight = FontWeight.Bold,
        color = GatePassColors.Purple,
    )
}

@Composable
private fun EmptyApprovalsState(pending: Boolean, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(
            Icons.Default.Inbox,
            contentDescription = null,
            tint = GatePassColors.TextMuted.copy(alpha = 0.4f),
            modifier = Modifier.height(64.dp),
        )
        Spacer(Modifier.height(16.dp))
        Text(
            text = if (pending) "No pending approvals" else "No processed approvals",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.SemiBold,
        )
        Text(
            text = if (pending) "New visitor requests will appear here." else "Processed requests will show here.",
            style = MaterialTheme.typography.bodyMedium,
            color = GatePassColors.TextMuted,
        )
    }
}
