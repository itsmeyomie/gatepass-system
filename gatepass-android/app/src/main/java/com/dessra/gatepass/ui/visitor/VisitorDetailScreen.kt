package com.dessra.gatepass.ui.visitor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.AppRoles
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.data.VisitStatus
import com.dessra.gatepass.data.VisitorRepository
import com.dessra.gatepass.ui.approvals.formatDateTime
import com.dessra.gatepass.ui.components.DecisionStatusBadge
import com.dessra.gatepass.ui.components.GatePassTopBar
import com.dessra.gatepass.ui.theme.GatePassColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VisitorDetailScreen(
    visitorId: String,
    authRepository: AuthRepository,
    visitorRepository: VisitorRepository,
    onBack: () -> Unit,
    onLogout: () -> Unit,
) {
    val currentUser by authRepository.currentUser.collectAsState()
    val allVisitors by visitorRepository.visitors.collectAsState()
    val visitor = allVisitors.find { it.id == visitorId }
    val canCheckOut = AppRoles.canCheckOutVisitors(currentUser?.role)
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    Scaffold(
        topBar = {
            GatePassTopBar(title = "Visitor Details", onBack = onBack, onLogout = onLogout)
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        if (visitor == null) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(24.dp),
            ) {
                Text("Visitor not found.")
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
                        text = visitor.fullName,
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                    )
                    Row {
                        DecisionStatusBadge(visitor.status)
                    }
                    DetailRow("Purpose", visitor.purpose)
                    DetailRow("Department", visitor.department)
                    DetailRow("Person Visited", visitor.personVisited)
                    DetailRow("ID", "${visitor.idType}: ${visitor.idNumber}")
                    visitor.company?.let { DetailRow("Company", it) }
                    visitor.badgeNumber?.let { DetailRow("Badge", it) }
                    visitor.vehiclePlate?.let { DetailRow("Vehicle Plate", it) }
                    DetailRow("Registered By", visitor.registeredBy)
                    DetailRow("Registered", formatDateTime(visitor.createdAt))
                    visitor.checkInTime?.let { DetailRow("Check-in", formatDateTime(it)) }
                    DetailRow(
                        "Check-out",
                        visitor.checkOutTime?.let { formatDateTime(it) } ?: "—",
                    )
                }
            }

            if (canCheckOut && visitor.status == VisitStatus.APPROVED) {
                Button(
                    onClick = {
                        scope.launch {
                            visitorRepository.checkOut(visitor.id)
                                .onSuccess {
                                    snackbar.showSnackbar("${visitor.fullName} checked out.")
                                    onBack()
                                }
                                .onFailure { err ->
                                    snackbar.showSnackbar(err.message ?: "Check-out failed")
                                }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = GatePassColors.Purple),
                ) {
                    Text("Check Out")
                }
            }
        }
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
