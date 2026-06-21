package com.dessra.gatepass.ui.approvals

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
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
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
import com.dessra.gatepass.data.ApprovalDecisions
import com.dessra.gatepass.data.ApprovalRepository
import com.dessra.gatepass.data.AuthRepository
import kotlinx.coroutines.launch

private val Purple = Color(0xFF7C3AED)
private val Pink = Color(0xFFE91E63)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ApprovalDetailScreen(
    approvalId: String,
    authRepository: AuthRepository,
    approvalRepository: ApprovalRepository,
    onBack: () -> Unit,
) {
    val currentUser by authRepository.currentUser.collectAsState()
    val allApprovals by approvalRepository.approvals.collectAsState()
    val approval = allApprovals.find { it.id == approvalId }

    var showDialog by remember { mutableStateOf<String?>(null) }
    var remarks by remember { mutableStateOf("") }
    val snackbarHostState = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Request Details") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Purple,
                    titleContentColor = Color.White,
                    navigationIconContentColor = Color.White,
                ),
            )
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
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
            ) {
                Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        text = approval.visitorName,
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                    )
                    DetailRow("Department", approval.department)
                    DetailRow("Person Visited", approval.personVisited)
                    DetailRow("Purpose", approval.purpose)
                    DetailRow("Requested", formatDateTime(approval.requestedAt))
                    DetailRow("Status", approval.decision)
                    approval.decidedBy?.let { DetailRow("Decided By", it) }
                    approval.decisionTime?.let { DetailRow("Decision Time", formatDateTime(it)) }
                    approval.remarks?.let { DetailRow("Remarks", it) }
                }
            }

            if (approval.decision == ApprovalDecisions.PENDING) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Button(
                        onClick = { showDialog = "approve" },
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                    ) {
                        Text("Approve")
                    }
                    OutlinedButton(
                        onClick = { showDialog = "reject" },
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFDC2626)),
                    ) {
                        Text("Reject")
                    }
                }
            }
        }
    }

    if (showDialog != null) {
        val isApprove = showDialog == "approve"
        AlertDialog(
            onDismissRequest = { showDialog = null },
            title = { Text(if (isApprove) "Approve Visitor" else "Reject Visitor") },
            text = {
                Column {
                    Text(
                        text = if (isApprove) {
                            "Confirm approval for ${approval?.visitorName}?"
                        } else {
                            "Confirm rejection for ${approval?.visitorName}?"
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
                            val result = if (isApprove) {
                                approvalRepository.approve(approvalId, officer, remarkText)
                            } else {
                                approvalRepository.reject(approvalId, officer, remarkText)
                            }
                            result.fold(
                                onSuccess = {
                                    snackbarHostState.showSnackbar(
                                        if (isApprove) "${it.visitorName} approved" else "${it.visitorName} rejected",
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
                    Text(if (isApprove) "Approve" else "Reject", color = if (isApprove) Color(0xFF059669) else Color(0xFFDC2626))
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
            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.55f),
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodyLarge,
            fontWeight = FontWeight.Medium,
        )
    }
}
