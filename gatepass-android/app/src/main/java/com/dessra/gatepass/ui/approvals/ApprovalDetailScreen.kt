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
import androidx.compose.ui.Alignment
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.AppRoles
import com.dessra.gatepass.data.ApprovalDecisions
import com.dessra.gatepass.data.ApprovalRepository
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.data.VisitStatus
import com.dessra.gatepass.data.VisitorRepository
import com.dessra.gatepass.ui.components.DecisionStatusBadge
import com.dessra.gatepass.ui.components.GatePassTopBar
import com.dessra.gatepass.ui.components.gateDecisionNotification
import com.dessra.gatepass.ui.theme.GatePassColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ApprovalDetailScreen(
    approvalId: String,
    authRepository: AuthRepository,
    approvalRepository: ApprovalRepository,
    visitorRepository: VisitorRepository,
    onBack: () -> Unit,
    onLogout: () -> Unit,
) {
    val currentUser by authRepository.currentUser.collectAsState()
    val allApprovals by approvalRepository.approvals.collectAsState()
    val allVisitors by visitorRepository.visitors.collectAsState()
    val approval = allApprovals.find { it.id == approvalId }
    val visitor = approval?.visitorId?.let { id -> allVisitors.find { it.id == id } }
    val canAction = AppRoles.canApproveVisitors(currentUser?.role)
    val canViewGate = AppRoles.canViewGateStatus(currentUser?.role)
    val canCheckOut = AppRoles.canCheckOutVisitors(currentUser?.role)

    var showDialog by remember { mutableStateOf<String?>(null) }
    var remarks by remember { mutableStateOf("") }
    val snackbarHostState = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    Scaffold(
        topBar = {
            GatePassTopBar(title = "Request Details", onBack = onBack, onLogout = onLogout)
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { padding ->
        if (approval == null) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(24.dp),
            ) {
                Text("Approval not found.")
            }
            return@Scaffold
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(GatePassColors.AppBackgroundBrush)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            ) {
                Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        text = approval.visitorName,
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = GatePassColors.TextPrimary,
                    )
                    DetailRow("Department", approval.department)
                    DetailRow("Person Visited", approval.personVisited)
                    DetailRow("Purpose", approval.purpose)
                    DetailRow("Requested", formatDateTime(approval.requestedAt))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column {
                            Text(
                                text = "Status",
                                style = MaterialTheme.typography.labelMedium,
                                color = GatePassColors.TextMuted,
                            )
                            Spacer(Modifier.height(4.dp))
                            DecisionStatusBadge(approval.decision)
                        }
                    }
                    if (canViewGate && ApprovalDecisions.isFinal(approval.decision)) {
                        val (_, instruction) = gateDecisionNotification(approval.decision)
                        Text(
                            text = instruction,
                            style = MaterialTheme.typography.bodyMedium,
                            color = GatePassColors.TextPrimary,
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(GatePassColors.BackgroundMuted, RoundedCornerShape(12.dp))
                                .padding(12.dp),
                        )
                    }
                    approval.decidedBy?.let { DetailRow("Decided By", it) }
                    approval.decisionTime?.let { DetailRow("Decision Time", formatDateTime(it)) }
                    approval.remarks?.let { DetailRow("Remarks", it) }
                }
            }

            if (ApprovalDecisions.canAction(approval.decision) && canAction) {
                if (approval.decision == ApprovalDecisions.ON_HOLD) {
                    Text(
                        text = "On hold — release with Approve or Deny so security can act at the gate.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = GatePassColors.Hold,
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(GatePassColors.HoldBg, RoundedCornerShape(12.dp))
                            .padding(12.dp),
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Button(
                        onClick = { showDialog = "approve" },
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.buttonColors(containerColor = GatePassColors.Success),
                    ) {
                        Text("Approve")
                    }
                    if (approval.decision == ApprovalDecisions.PENDING) {
                        OutlinedButton(
                            onClick = { showDialog = "hold" },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = GatePassColors.Hold),
                        ) {
                            Text("Hold")
                        }
                    }
                    OutlinedButton(
                        onClick = { showDialog = "reject" },
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = GatePassColors.Rejected),
                    ) {
                        Text("Deny")
                    }
                }
            }

            if (canCheckOut && visitor?.status == VisitStatus.APPROVED) {
                Button(
                    onClick = {
                        scope.launch {
                            visitorRepository.checkOut(visitor.id)
                                .onSuccess {
                                    snackbarHostState.showSnackbar("${visitor.fullName} checked out.")
                                    onBack()
                                }
                                .onFailure {
                                    snackbarHostState.showSnackbar(it.message ?: "Check-out failed")
                                }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = GatePassColors.Purple),
                ) {
                    Text("Check Out Visitor")
                }
            }
        }
    }

    if (showDialog != null) {
        val dialogKind = showDialog!!
        val isApprove = dialogKind == "approve"
        val isHold = dialogKind == "hold"
        AlertDialog(
            onDismissRequest = { showDialog = null },
            title = {
                Text(
                    when {
                        isApprove -> "Approve Visitor"
                        isHold -> "Put Visitor On Hold"
                        else -> "Deny Entry"
                    },
                )
            },
            text = {
                Column {
                    Text(
                        text = when {
                            isApprove -> "Confirm approval for ${approval?.visitorName}?"
                            isHold -> "Put ${approval?.visitorName} on hold? Security will wait for your update."
                            else -> "Confirm entry denial for ${approval?.visitorName}?"
                        },
                    )
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(
                        value = remarks,
                        onValueChange = { remarks = it },
                        label = { Text("Remarks (optional)") },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 2,
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        val officer = currentUser?.fullName ?: "Officer"
                        showDialog = null
                        val remarkText = remarks
                        remarks = ""
                        scope.launch {
                            val result = when (dialogKind) {
                                "approve" -> approvalRepository.approve(approvalId, officer, remarkText)
                                "hold" -> approvalRepository.hold(approvalId, officer, remarkText)
                                else -> approvalRepository.reject(approvalId, officer, remarkText)
                            }
                            result.fold(
                                onSuccess = {
                                    snackbarHostState.showSnackbar(
                                        when (dialogKind) {
                                            "approve" -> "${it.visitorName} approved"
                                            "hold" -> "${it.visitorName} put on hold"
                                            else -> "${it.visitorName} denied entry"
                                        },
                                    )
                                    onBack()
                                },
                                onFailure = {
                                    snackbarHostState.showSnackbar(it.message ?: "Action failed")
                                },
                            )
                        }
                    },
                ) {
                    Text(
                        when (dialogKind) {
                            "approve" -> "Approve"
                            "hold" -> "Put on hold"
                            else -> "Deny entry"
                        },
                        color = when (dialogKind) {
                            "approve" -> GatePassColors.Success
                            "hold" -> GatePassColors.Hold
                            else -> GatePassColors.Rejected
                        },
                    )
                }
            },
            dismissButton = {
                TextButton(onClick = { showDialog = null; remarks = "" }) {
                    Text("Cancel")
                }
            },
        )
    }
}

@Composable
private fun DetailRow(label: String, value: String) {
    Column {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = GatePassColors.TextMuted,
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodyLarge,
            fontWeight = FontWeight.Medium,
        )
    }
}
