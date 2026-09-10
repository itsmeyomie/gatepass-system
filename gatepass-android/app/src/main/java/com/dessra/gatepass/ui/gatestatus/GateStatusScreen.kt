package com.dessra.gatepass.ui.gatestatus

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
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.Approval
import com.dessra.gatepass.data.ApprovalDecisions
import com.dessra.gatepass.data.ApprovalRepository
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.ui.approvals.formatTimeAgo
import com.dessra.gatepass.ui.components.DecisionStatusBadge
import com.dessra.gatepass.ui.components.GatePassTopBar
import com.dessra.gatepass.ui.theme.GatePassColors

private data class GateFilter(val key: String?, val label: String)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GateStatusScreen(
    authRepository: AuthRepository,
    approvalRepository: ApprovalRepository,
    onBack: () -> Unit,
    onOpenDetail: (String) -> Unit,
    onLogout: () -> Unit,
) {
    val allApprovals by approvalRepository.approvals.collectAsState()
    var statusFilter by remember { mutableStateOf<String?>(null) }

    val filters = listOf(
        GateFilter(null, "All"),
        GateFilter(ApprovalDecisions.PENDING, "Waiting"),
        GateFilter(ApprovalDecisions.APPROVED, "Approved"),
        GateFilter(ApprovalDecisions.REJECTED, "Denied"),
        GateFilter(ApprovalDecisions.ON_HOLD, "On hold"),
    )

    val displayed = remember(allApprovals, statusFilter) {
        ApprovalRepository.filterByGateStatus(allApprovals, statusFilter)
    }

    Scaffold(
        topBar = {
            GatePassTopBar(
                title = "Gate desk status",
                subtitle = "Visitor approval outcomes",
                onBack = onBack,
                onLogout = onLogout,
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(GatePassColors.AppBackgroundBrush),
        ) {
            Text(
                text = "See when departments approve, deny, or hold visitors you registered.",
                style = MaterialTheme.typography.bodySmall,
                color = GatePassColors.TextMuted,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                filters.forEach { filter ->
                    FilterChip(
                        selected = statusFilter == filter.key,
                        onClick = { statusFilter = filter.key },
                        label = { Text(filter.label) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = GatePassColors.Purple.copy(alpha = 0.15f),
                            selectedLabelColor = GatePassColors.Purple,
                        ),
                    )
                }
            }

            if (displayed.isEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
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
                    Text("No visitors in this list yet.", fontWeight = FontWeight.SemiBold)
                    Text(
                        "Registered visitors appear here with their approval status.",
                        color = GatePassColors.TextMuted,
                    )
                }
            } else {
                LazyColumn(
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(displayed, key = { it.id }) { approval ->
                        GateStatusCard(approval = approval, onClick = { onOpenDetail(approval.id) })
                    }
                }
            }
        }
    }
}

@Composable
private fun GateStatusCard(approval: Approval, onClick: () -> Unit) {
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
                    modifier = Modifier.weight(1f),
                )
                DecisionStatusBadge(approval.decision)
            }
            Spacer(Modifier.height(6.dp))
            Text(approval.purpose, color = GatePassColors.TextMuted, style = MaterialTheme.typography.bodyMedium)
            Spacer(Modifier.height(8.dp))
            Text(
                "${approval.department} · Visiting ${approval.personVisited}",
                style = MaterialTheme.typography.bodySmall,
                color = GatePassColors.TextMuted,
            )
            if (approval.decidedBy != null) {
                Spacer(Modifier.height(4.dp))
                Text(
                    "By ${approval.decidedBy} · ${formatTimeAgo(approval.decisionTime ?: approval.requestedAt)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = GatePassColors.TextMuted.copy(alpha = 0.85f),
                )
            } else {
                Spacer(Modifier.height(4.dp))
                Text(
                    "Waiting since ${formatTimeAgo(approval.requestedAt)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = GatePassColors.Pending,
                )
            }
            approval.remarks?.takeIf { it.isNotBlank() }?.let { remarks ->
                Spacer(Modifier.height(6.dp))
                Text(
                    "Note: $remarks",
                    style = MaterialTheme.typography.bodySmall,
                    color = GatePassColors.TextPrimary,
                )
            }
        }
    }
}
