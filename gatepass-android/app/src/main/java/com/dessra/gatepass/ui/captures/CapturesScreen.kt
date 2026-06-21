package com.dessra.gatepass.ui.captures

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.dessra.gatepass.data.PlateCapture
import com.dessra.gatepass.data.PlateCaptureRepository
import com.dessra.gatepass.data.PlateCaptureStatus
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CapturesScreen(
    plateCaptureRepository: PlateCaptureRepository,
    onBack: () -> Unit,
) {
    val captures by plateCaptureRepository.captures.collectAsState()

    LaunchedEffect(Unit) {
        plateCaptureRepository.refreshCaptures()
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Recent Captures") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
            )
        },
    ) { padding ->
        if (captures.isEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(24.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text("No captures yet", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Take a photo from the camera screen",
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f),
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                items(captures, key = { it.id }) { capture ->
                    CaptureCard(capture)
                }
            }
        }
    }
}

@Composable
private fun CaptureCard(capture: PlateCapture) {
    val formatter = rememberDateFormatter()
    Card(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            AsyncImage(
                model = capture.imageUrl,
                contentDescription = "Plate capture",
                modifier = Modifier.size(80.dp),
                contentScale = ContentScale.Crop,
            )
            Column(modifier = Modifier.padding(start = 12.dp)) {
                Text(
                    text = capture.plateNumber ?: "Plate pending",
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = formatter.format(Date(capture.capturedAt)),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f),
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = statusLabel(capture.status),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
        }
    }
}

@Composable
private fun rememberDateFormatter(): SimpleDateFormat {
    return SimpleDateFormat("MMM d, yyyy h:mm a", Locale.getDefault())
}

private fun statusLabel(status: PlateCaptureStatus): String = when (status) {
    PlateCaptureStatus.PENDING -> "Pending"
    PlateCaptureStatus.PROCESSED -> "Processed"
    PlateCaptureStatus.MATCHED -> "Matched"
}
