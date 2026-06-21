package com.dessra.gatepass.ui.mileage

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Photo
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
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
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.data.GatePassRepository
import com.dessra.gatepass.data.MileageEvent
import com.dessra.gatepass.util.OdometerOcr
import com.dessra.gatepass.util.PhotoSaver
import com.dessra.gatepass.util.TextRecognitionHelper
import kotlinx.coroutines.launch
import java.text.NumberFormat

private val Purple = Color(0xFF7C3AED)
private val Pink = Color(0xFFE91E63)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun CompanyCarMileageScreen(
    authRepository: AuthRepository,
    gatePassRepository: GatePassRepository,
    onBack: () -> Unit,
    onViewPasses: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }
    val currentUser by authRepository.currentUser.collectAsState()
    val fleet = gatePassRepository.activeFleet()

    var selectedCarId by remember { mutableStateOf(fleet.firstOrNull()?.id.orEmpty()) }
    var eventType by remember { mutableStateOf(MileageEvent.Entry) }
    var driverName by remember { mutableStateOf("") }
    var destination by remember { mutableStateOf("") }
    var odometerText by remember { mutableStateOf("") }
    var capturedBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var scanning by remember { mutableStateOf(false) }
    var ocrHint by remember { mutableStateOf("") }
    var carMenuExpanded by remember { mutableStateOf(false) }
    var submitting by remember { mutableStateOf(false) }

    val selectedCar = fleet.find { it.id == selectedCarId }
    val awaitingPass = selectedCarId.takeIf { it.isNotBlank() }?.let {
        gatePassRepository.findAwaitingExitPass(it)
    }
    val pendingEntryKm = awaitingPass?.let { gatePassRepository.lastEntryMileage(it) }
    val cumulativeKm = selectedCarId.takeIf { it.isNotBlank() }?.let {
        gatePassRepository.cumulativeTripKm(it)
    } ?: 0.0

    fun syncEventForCar(carId: String) {
        eventType = if (gatePassRepository.findAwaitingExitPass(carId) != null) {
            MileageEvent.Exit
        } else {
            MileageEvent.Entry
        }
        fleet.find { it.id == carId }?.let { car ->
            odometerText = car.lastOdometerKm.toLong().toString()
        }
    }

    fun runOcr(bitmap: Bitmap) {
        scope.launch {
            scanning = true
            ocrHint = "Reading odometer from photo…"
            val text = TextRecognitionHelper.recognizeText(bitmap)
            val km = OdometerOcr.extractOdometer(text)
            if (km != null) {
                odometerText = if (km % 1.0 == 0.0) km.toLong().toString() else km.toString()
                ocrHint = "Detected ${NumberFormat.getIntegerInstance().format(km)} km"
            } else {
                ocrHint = "Could not detect a reading — enter manually."
            }
            scanning = false
        }
    }

    val takePhotoLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicturePreview(),
    ) { bitmap ->
        if (bitmap != null) {
            capturedBitmap = bitmap
            runOcr(bitmap)
        }
    }

    val pickPhotoLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val bitmap = loadBitmapFromUri(context, uri)
            if (bitmap != null) {
                capturedBitmap = bitmap
                runOcr(bitmap)
            } else {
                snackbar.showSnackbar("Could not load image")
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Company Car Mileage") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    OutlinedButton(onClick = onViewPasses) {
                        Text("Gate Passes")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Purple,
                    titleContentColor = Color.White,
                    navigationIconContentColor = Color.White,
                    actionIconContentColor = Color.White,
                ),
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = "Take photo, upload, or save — same workflow as plate capture",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
            )

            ExposedDropdownMenuBox(
                expanded = carMenuExpanded,
                onExpandedChange = { carMenuExpanded = it },
            ) {
                OutlinedTextField(
                    value = selectedCar?.let { "${it.plateNumber} — ${it.make} ${it.model.orEmpty()}".trim() }
                        ?: "Select company car",
                    onValueChange = {},
                    readOnly = true,
                    label = { Text("Company Car") },
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = carMenuExpanded) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .menuAnchor(),
                )
                ExposedDropdownMenu(
                    expanded = carMenuExpanded,
                    onDismissRequest = { carMenuExpanded = false },
                ) {
                    fleet.forEach { car ->
                        DropdownMenuItem(
                            text = {
                                Text("${car.plateNumber} — ${car.make} ${car.model.orEmpty()}".trim())
                            },
                            onClick = {
                                selectedCarId = car.id
                                carMenuExpanded = false
                                syncEventForCar(car.id)
                            },
                        )
                    }
                }
            }

            selectedCar?.let { car ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    StatCard(
                        label = "Previous",
                        value = "${NumberFormat.getIntegerInstance().format(car.lastOdometerKm.toLong())} km",
                        modifier = Modifier.weight(1f),
                    )
                    StatCard(
                        label = "Cumulative",
                        value = "${NumberFormat.getIntegerInstance().format(cumulativeKm.toLong())} km",
                        modifier = Modifier.weight(1f),
                    )
                }

                pendingEntryKm?.let { entry ->
                    StatCard(
                        label = "Open entry",
                        value = "${NumberFormat.getIntegerInstance().format(entry.toLong())} km",
                        highlight = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                Text("Event", fontWeight = FontWeight.SemiBold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = eventType == MileageEvent.Entry,
                        onClick = { eventType = MileageEvent.Entry },
                        label = { Text("Entry") },
                        enabled = awaitingPass == null,
                    )
                    FilterChip(
                        selected = eventType == MileageEvent.Exit,
                        onClick = { eventType = MileageEvent.Exit },
                        label = { Text("Exit") },
                        enabled = awaitingPass != null,
                    )
                }

                if (eventType == MileageEvent.Entry) {
                    OutlinedTextField(
                        value = driverName,
                        onValueChange = { driverName = it },
                        label = { Text("Driver Name") },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = destination,
                        onValueChange = { destination = it },
                        label = { Text("Destination (optional)") },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                Text("Dashboard Photo", fontWeight = FontWeight.SemiBold)

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(4f / 3f)
                        .background(Color(0xFFF3F4F6), RoundedCornerShape(12.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    capturedBitmap?.let { bitmap ->
                        Image(
                            bitmap = bitmap.asImageBitmap(),
                            contentDescription = "Odometer dashboard",
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Fit,
                        )
                    } ?: run {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Icon(Icons.Default.Photo, contentDescription = null, tint = Color.Gray)
                            Text("Take or upload odometer photo", color = Color.Gray)
                        }
                    }
                    if (scanning) {
                        Box(
                            Modifier
                                .fillMaxSize()
                                .background(Color.Black.copy(alpha = 0.45f)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                CircularProgressIndicator(color = Pink)
                                Spacer(Modifier.height(8.dp))
                                Text("Reading odometer…", color = Color.White)
                            }
                        }
                    }
                }

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Button(onClick = { takePhotoLauncher.launch(null) }) {
                        Icon(Icons.Default.CameraAlt, contentDescription = null)
                        Text("  Take Photo", modifier = Modifier.padding(start = 4.dp))
                    }
                    OutlinedButton(onClick = { pickPhotoLauncher.launch("image/*") }) {
                        Text("Upload Photo")
                    }
                    if (capturedBitmap != null) {
                        OutlinedButton(onClick = {
                            capturedBitmap = null
                            ocrHint = ""
                        }) {
                            Text("Retake")
                        }
                        OutlinedButton(onClick = {
                            val bmp = capturedBitmap ?: return@OutlinedButton
                            val uri = PhotoSaver.saveBitmap(
                                context,
                                bmp,
                                "odometer_${System.currentTimeMillis()}.jpg",
                            )
                            scope.launch {
                                snackbar.showSnackbar(
                                    if (uri != null) "Photo saved to Pictures/DessraGatePass"
                                    else "Could not save photo",
                                )
                            }
                        }) {
                            Icon(Icons.Default.Download, contentDescription = null)
                            Text("  Save Photo", modifier = Modifier.padding(start = 4.dp))
                        }
                    }
                }

                if (ocrHint.isNotBlank()) {
                    Text(ocrHint, style = MaterialTheme.typography.bodySmall, color = Purple)
                }

                OutlinedTextField(
                    value = odometerText,
                    onValueChange = { odometerText = it.filter { c -> c.isDigit() || c == '.' } },
                    label = { Text("Current Odometer (km)") },
                    modifier = Modifier.fillMaxWidth(),
                )

                if (eventType == MileageEvent.Exit && pendingEntryKm != null) {
                    val current = odometerText.toDoubleOrNull()
                    if (current != null && current >= pendingEntryKm) {
                        Text(
                            "Trip: ${NumberFormat.getIntegerInstance().format((current - pendingEntryKm).toLong())} km",
                            color = Pink,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }

                Button(
                    onClick = {
                        val km = odometerText.toDoubleOrNull()
                        if (km == null) {
                            scope.launch { snackbar.showSnackbar("Enter odometer reading") }
                            return@Button
                        }
                        if (km < car.lastOdometerKm) {
                            scope.launch {
                                snackbar.showSnackbar(
                                    "Reading cannot be less than ${car.lastOdometerKm.toLong()} km",
                                )
                            }
                            return@Button
                        }
                        val recordedBy = currentUser?.fullName ?: "Officer"
                        submitting = true
                        scope.launch {
                            val ok = if (eventType == MileageEvent.Exit) {
                                val pass = awaitingPass
                                if (pass == null) {
                                    snackbar.showSnackbar("Record entry first")
                                    false
                                } else {
                                    gatePassRepository.recordExitMileage(pass.id, km, recordedBy)
                                }
                            } else {
                                if (driverName.isBlank()) {
                                    snackbar.showSnackbar("Enter driver name")
                                    false
                                } else {
                                    gatePassRepository.issueCompanyCarEntry(
                                        carId = car.id,
                                        holderName = driverName.trim(),
                                        driverName = driverName.trim(),
                                        department = car.department,
                                        plateNumber = car.plateNumber,
                                        destination = destination.trim().ifBlank { null },
                                        odometerKm = km,
                                        authorizedBy = recordedBy,
                                        recordedBy = recordedBy,
                                    ) != null
                                }
                            }
                            submitting = false
                            if (ok) {
                                capturedBitmap = null
                                ocrHint = ""
                                driverName = ""
                                destination = ""
                                syncEventForCar(car.id)
                                snackbar.showSnackbar(
                                    if (eventType == MileageEvent.Exit) "Exit recorded"
                                    else "Entry recorded · gate pass issued",
                                )
                            } else if (eventType == MileageEvent.Exit && awaitingPass != null) {
                                snackbar.showSnackbar("Could not record exit")
                            } else if (eventType == MileageEvent.Entry) {
                                snackbar.showSnackbar("Could not record entry")
                            }
                        }
                    },
                    enabled = !submitting,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(if (eventType == MileageEvent.Entry) "Record Entry" else "Record Exit")
                }
            }
        }
    }
}

@Composable
private fun StatCard(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    highlight: Boolean = false,
) {
    Card(
        modifier = modifier,
        colors = CardDefaults.cardColors(
            containerColor = if (highlight) Pink.copy(alpha = 0.08f) else Purple.copy(alpha = 0.08f),
        ),
    ) {
        Column(Modifier.padding(12.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall)
            Text(value, fontWeight = FontWeight.Bold, color = Purple)
        }
    }
}

private fun loadBitmapFromUri(context: android.content.Context, uri: android.net.Uri): Bitmap? {
    return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri))
        } else {
            context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
        }
    } catch (_: Exception) {
        null
    }
}
