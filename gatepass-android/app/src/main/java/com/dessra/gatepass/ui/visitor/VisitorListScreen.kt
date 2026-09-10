package com.dessra.gatepass.ui.visitor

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
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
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
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.data.VisitStatus
import com.dessra.gatepass.data.Visitor
import com.dessra.gatepass.data.VisitorRepository
import com.dessra.gatepass.ui.approvals.formatDateTime
import com.dessra.gatepass.ui.components.DecisionStatusBadge
import com.dessra.gatepass.ui.components.GatePassTopBar
import com.dessra.gatepass.ui.theme.GatePassColors
import kotlinx.coroutines.launch

private val STATUS_FILTERS = listOf(
    null to "All",
    VisitStatus.PENDING to "Pending",
    VisitStatus.ON_HOLD to "On Hold",
    VisitStatus.APPROVED to "Approved",
    VisitStatus.REJECTED to "Rejected",
    VisitStatus.CHECKED_OUT to "Checked Out",
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VisitorListScreen(
    authRepository: AuthRepository,
    visitorRepository: VisitorRepository,
    onBack: () -> Unit,
    onOpenDetail: (String) -> Unit,
    onLogout: () -> Unit,
) {
    val currentUser by authRepository.currentUser.collectAsState()
    val allVisitors by visitorRepository.visitors.collectAsState()
    var statusFilter by remember { mutableStateOf<String?>(null) }
    var search by remember { mutableStateOf("") }
    val canCheckOut = AppRoles.canCheckOutVisitors(currentUser?.role)
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    val displayed = remember(allVisitors, statusFilter, search) {
        val q = search.trim().lowercase()
        allVisitors.filter { visitor ->
            val matchStatus = statusFilter == null || visitor.status == statusFilter
            val matchSearch = q.isBlank() ||
                visitor.fullName.lowercase().contains(q) ||
                (visitor.company?.lowercase()?.contains(q) == true) ||
                visitor.idNumber.lowercase().contains(q) ||
                visitor.department.lowercase().contains(q)
            matchStatus && matchSearch
        }
    }

    Scaffold(
        topBar = {
            GatePassTopBar(
                title = "Visitors",
                subtitle = "Registered visitors and status",
                onBack = onBack,
                onLogout = onLogout,
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(GatePassColors.AppBackgroundBrush),
        ) {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                label = { Text("Search name, company, ID…") },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                singleLine = true,
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                STATUS_FILTERS.forEach { (key, label) ->
                    FilterChip(
                        selected = statusFilter == key,
                        onClick = { statusFilter = key },
                        label = { Text(label) },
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
                    Text("No visitors match your filters.", fontWeight = FontWeight.SemiBold)
                }
            } else {
                LazyColumn(
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(displayed, key = { it.id }) { visitor ->
                        VisitorListCard(
                            visitor = visitor,
                            canCheckOut = canCheckOut,
                            onOpenDetail = { onOpenDetail(visitor.id) },
                            onCheckOut = {
                                scope.launch {
                                    visitorRepository.checkOut(visitor.id)
                                        .onSuccess {
                                            snackbar.showSnackbar("${visitor.fullName} checked out.")
                                        }
                                        .onFailure { err ->
                                            snackbar.showSnackbar(err.message ?: "Check-out failed")
                                        }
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
private fun VisitorListCard(
    visitor: Visitor,
    canCheckOut: Boolean,
    onOpenDetail: () -> Unit,
    onCheckOut: () -> Unit,
) {
    Card(
        onClick = onOpenDetail,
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
                    text = visitor.fullName,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.weight(1f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                DecisionStatusBadge(visitor.status)
            }
            Spacer(Modifier.height(6.dp))
            Text(
                visitor.purpose,
                color = GatePassColors.TextMuted,
                style = MaterialTheme.typography.bodyMedium,
            )
            Spacer(Modifier.height(8.dp))
            Text(
                "${visitor.department} · Visiting ${visitor.personVisited}",
                style = MaterialTheme.typography.bodySmall,
                color = GatePassColors.TextMuted,
            )
            Text(
                "Registered ${formatDateTime(visitor.createdAt)}",
                style = MaterialTheme.typography.bodySmall,
                color = GatePassColors.TextMuted.copy(alpha = 0.85f),
            )
            if (canCheckOut && visitor.status == VisitStatus.APPROVED) {
                Spacer(Modifier.height(12.dp))
                OutlinedButton(
                    onClick = onCheckOut,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Check Out")
                }
            }
        }
    }
}
