package com.dessra.gatepass.ui.gatepass

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Card
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.GatePass
import com.dessra.gatepass.data.GatePassRepository
import com.dessra.gatepass.data.GatePassType
import com.dessra.gatepass.ui.theme.GatePassColors
import java.text.SimpleDateFormat
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GatePassListScreen(
    gatePassRepository: GatePassRepository,
    onBack: () -> Unit,
) {
    val passes by gatePassRepository.gatePasses.collectAsState()
    val sorted = passes.sortedByDescending { it.issuedAt }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Gate Passes") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = GatePassColors.Purple,
                    titleContentColor = Color.White,
                    navigationIconContentColor = Color.White,
                ),
            )
        },
    ) { padding ->
        if (sorted.isEmpty()) {
            Column(
                Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(24.dp),
                verticalArrangement = Arrangement.Center,
            ) {
                Text("No gate passes yet.", color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f))
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                items(sorted, key = { it.id }) { pass ->
                    GatePassCard(pass, gatePassRepository)
                }
            }
        }
    }
}

@Composable
private fun GatePassCard(pass: GatePass, repo: GatePassRepository) {
    val fmt = SimpleDateFormat("MMM d, HH:mm", Locale.getDefault())
    Card(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(pass.passNumber, fontWeight = FontWeight.Bold, color = GatePassColors.Purple)
            Text("${pass.type.label} · ${pass.status.name}")
            Text("Holder: ${pass.holderName}")
            pass.plateNumber?.let { Text("Plate: $it") }
            pass.driverName?.let { Text("Driver: $it") }
            Text("Issued: ${fmt.format(pass.issuedAt)}", style = MaterialTheme.typography.bodySmall)
            if (pass.type == GatePassType.CompanyCar && pass.referenceId != null) {
                Text(
                    "Cumulative trips: ${repo.cumulativeTripKm(pass.referenceId)} km",
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.SemiBold,
                )
            }
            pass.mileageLogs.forEach { log ->
                Text(
                    "${log.event.name}: ${log.odometerKm} km" +
                        (log.tripKm?.let { " (trip $it km)" } ?: ""),
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
    }
}
