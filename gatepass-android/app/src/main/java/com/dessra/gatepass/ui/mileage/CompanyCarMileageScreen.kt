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
import androidx.compose.runtime.LaunchedEffect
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
import com.dessra.gatepass.data.CloudinaryClient
import com.dessra.gatepass.data.GatePassRepository
import com.dessra.gatepass.data.MileageEvent
import com.dessra.gatepass.data.PlateCaptureRepository
import com.dessra.gatepass.util.CameraCaptureUtils
import com.dessra.gatepass.util.OdometerOcr
import com.dessra.gatepass.util.PhotoSaver
import com.dessra.gatepass.util.PlateOcrRunner
import com.dessra.gatepass.util.TextRecognitionHelper
import com.dessra.gatepass.ui.theme.GatePassColors
import com.dessra.gatepass.util.rememberCameraPermissionState
import kotlinx.coroutines.launch
import java.text.NumberFormat

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun CompanyCarMileageScreen(
    authRepository: AuthRepository,
    gatePassRepository: GatePassRepository,
    plateCaptureRepository: PlateCaptureRepository,
    onBack: () -> Unit,
    onViewPasses: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }
    val currentUser by authRepository.currentUser.collectAsState()
    val fleet by gatePassRepository.companyCars.collectAsState()
    val gatePasses by gatePassRepository.gatePasses.collectAsState()
    val activeFleet = fleet.filter { it.active }.sortedBy { it.plateNumber }

    var selectedCarId by remember { mutableStateOf("") }
    var eventType by remember { mutableStateOf(MileageEvent.Entry) }
    var driverName by remember { mutableStateOf("") }
    var destination by remember { mutableStateOf("") }
    var odometerText by remember { mutableStateOf("") }
    var capturedPlateNumber by remember { mutableStateOf("") }
    var plateOcrHint by remember { mutableStateOf("") }
    var plateBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var odometerBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var scanningPlate by remember { mutableStateOf(false) }
    var scanningOdometer by remember { mutableStateOf(false) }
    var ocrHint by remember { mutableStateOf("") }
    var carMenuExpanded by remember { mutableStateOf(false) }
    var submitting by remember { mutableStateOf(false) }
    val cameraPermission = rememberCameraPermissionState(requestOnLaunch = true)
    var pendingPlateCapture by remember { mutableStateOf(false) }
    var pendingOdometerCapture by remember { mutableStateOf(false) }

    val selectedCar = activeFleet.find { it.id == selectedCarId }
    val activePass = selectedCarId.takeIf { it.isNotBlank() }?.let { gatePassRepository.activePassForCar(it) }
    val hasPassHistory = selectedCarId.takeIf { it.isNotBlank() }?.let {
        gatePassRepository.hasAnyPassHistory(it)
    } ?: false
    val entryEnabled = activePass == null
    val exitEnabled = activePass != null || !hasPassHistory
    val pendingEntryKm = activePass?.let { gatePassRepository.lastEntryMileage(it) }
    val cumulativeKm = selectedCarId.takeIf { it.isNotBlank() }?.let {
        gatePassRepository.cumulativeTripKm(it)
    } ?: 0.0

    fun syncEventForCar(carId: String) {
        eventType = if (gatePassRepository.activePassForCar(carId) != null) {
            MileageEvent.Exit
        } else {
            MileageEvent.Entry
        }
        activeFleet.find { it.id == carId }?.let { car ->
            odometerText = car.lastOdometerKm.toLong().toString()
            capturedPlateNumber = car.plateNumber
        }
    }

    LaunchedEffect(activeFleet.map { it.id }) {
        if (activeFleet.isEmpty()) {
            selectedCarId = ""
            return@LaunchedEffect
        }
        if (selectedCarId.isBlank() || activeFleet.none { it.id == selectedCarId }) {
            val car = activeFleet.first()
            selectedCarId = car.id
            syncEventForCar(car.id)
        }
    }

    LaunchedEffect(activePass?.id, selectedCarId) {
        selectedCarId.takeIf { it.isNotBlank() }?.let { syncEventForCar(it) }
    }

    fun runPlateOcr(bitmap: Bitmap) {
        scope.launch {
            scanningPlate = true
            plateOcrHint = "Reading number plate…"
            try {
                val result = PlateOcrRunner.runEnhanced(bitmap)
                if (result != null) {
                    capturedPlateNumber = result.plate
                    plateOcrHint = "Detected plate: ${result.plate} (${(result.confidence * 100).toInt()}%)"
                    result.plate.takeIf { it.isNotBlank() }?.let { plate ->
                        gatePassRepository.findCarByPlate(plate)?.let { matched ->
                            selectedCarId = matched.id
                            syncEventForCar(matched.id)
                        }
                    }
                } else {
                    plateOcrHint = "Could not read plate — enter manually."
                }
            } catch (_: Exception) {
                plateOcrHint = "Could not read plate — enter manually."
            } finally {
                scanningPlate = false
            }
        }
    }

    fun runOdometerOcr(bitmap: Bitmap) {
        scope.launch {
            scanningOdometer = true
            ocrHint = "Reading odometer from photo…"
            try {
                val text = TextRecognitionHelper.recognizeText(bitmap)
                val km = OdometerOcr.extractOdometer(text)
                if (km != null) {
                    odometerText = if (km % 1.0 == 0.0) km.toLong().toString() else km.toString()
                    ocrHint = "Detected ${NumberFormat.getIntegerInstance().format(km)} km"
                } else {
                    ocrHint = "Could not detect a reading — enter manually."
                }
            } catch (_: Exception) {
                ocrHint = "Could not detect a reading — enter manually."
            } finally {
                scanningOdometer = false
            }
        }
    }

    val takePlateLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicturePreview(),
    ) { bitmap ->
        if (bitmap != null) {
            plateBitmap = bitmap
            runPlateOcr(bitmap)
        }
    }

    val takeOdometerLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicturePreview(),
    ) { bitmap ->
        if (bitmap != null) {
            odometerBitmap = bitmap
            runOdometerOcr(bitmap)
        }
    }

    fun launchPlateCamera() {
        if (!cameraPermission.granted) {
            pendingPlateCapture = true
            cameraPermission.request()
            return
        }
        takePlateLauncher.launch(null)
    }

    fun launchOdometerCamera() {
        if (!cameraPermission.granted) {
            pendingOdometerCapture = true
            cameraPermission.request()
            return
        }
        takeOdometerLauncher.launch(null)
    }

    LaunchedEffect(cameraPermission.granted) {
        if (!cameraPermission.granted) return@LaunchedEffect
        if (pendingPlateCapture) {
            pendingPlateCapture = false
            takePlateLauncher.launch(null)
        } else if (pendingOdometerCapture) {
            pendingOdometerCapture = false
            takeOdometerLauncher.launch(null)
        }
    }

    val pickPlateLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val bitmap = loadBitmapFromUri(context, uri)
            if (bitmap != null) {
                plateBitmap = bitmap
                runPlateOcr(bitmap)
            } else {
                snackbar.showSnackbar("Could not load plate image")
            }
        }
    }

    val pickOdometerLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val bitmap = loadBitmapFromUri(context, uri)
            if (bitmap != null) {
                odometerBitmap = bitmap
                runOdometerOcr(bitmap)
            } else {
                snackbar.showSnackbar("Could not load odometer image")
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
                    containerColor = GatePassColors.Purple,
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
                .padding(padding),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = "Capture number plate and odometer at entry and exit",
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
                        activeFleet.forEach { car ->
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

                if (activeFleet.isEmpty()) {
                    Text(
                        "No company cars in fleet. IT Admin can seed vehicles in Firestore.",
                        color = MaterialTheme.colorScheme.error,
                    )
                }
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp)
                    .padding(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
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
                        enabled = entryEnabled,
                    )
                    FilterChip(
                        selected = eventType == MileageEvent.Exit,
                        onClick = { eventType = MileageEvent.Exit },
                        label = { Text("Exit") },
                        enabled = exitEnabled,
                    )
                }
                if (!entryEnabled && hasPassHistory) {
                    Text(
                        "Vehicle already inside.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f),
                    )
                }
                if (!exitEnabled && hasPassHistory) {
                    Text(
                        "Record entry first to enable exit.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f),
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

                if (!cameraPermission.granted) {
                    Text(
                        "Camera permission is required for plate and odometer photos.",
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall,
                    )
                    OutlinedButton(onClick = cameraPermission.request) {
                        Text("Grant camera access")
                    }
                }

                Text("Number Plate Photo", fontWeight = FontWeight.SemiBold)
                PhotoCaptureBox(
                    bitmap = plateBitmap,
                    scanning = scanningPlate,
                    scanLabel = "Reading plate…",
                    placeholder = "Take or upload plate photo",
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Button(onClick = { launchPlateCamera() }) {
                        Icon(Icons.Default.CameraAlt, contentDescription = null)
                        Text("  Plate Photo", modifier = Modifier.padding(start = 4.dp))
                    }
                    OutlinedButton(onClick = { pickPlateLauncher.launch("image/*") }) {
                        Text("Upload Plate")
                    }
                }
                OutlinedTextField(
                    value = capturedPlateNumber,
                    onValueChange = { capturedPlateNumber = it.uppercase() },
                    label = { Text("Captured Plate Number") },
                    modifier = Modifier.fillMaxWidth(),
                    supportingText = {
                        if (plateOcrHint.isNotBlank()) Text(plateOcrHint)
                        else if (capturedPlateNumber.isNotBlank() &&
                            !gatePassRepository.platesMatch(car.plateNumber, capturedPlateNumber)
                        ) {
                            Text(
                                "Plate does not match fleet record (${car.plateNumber})",
                                color = MaterialTheme.colorScheme.error,
                            )
                        }
                    },
                )

                Text("Dashboard Photo", fontWeight = FontWeight.SemiBold)
                PhotoCaptureBox(
                    bitmap = odometerBitmap,
                    scanning = scanningOdometer,
                    scanLabel = "Reading odometer…",
                    placeholder = "Take or upload odometer photo",
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Button(onClick = { launchOdometerCamera() }) {
                        Icon(Icons.Default.CameraAlt, contentDescription = null)
                        Text("  Odometer Photo", modifier = Modifier.padding(start = 4.dp))
                    }
                    OutlinedButton(onClick = { pickOdometerLauncher.launch("image/*") }) {
                        Text("Upload Odometer")
                    }
                    odometerBitmap?.let { bmp ->
                        OutlinedButton(onClick = {
                            val uri = PhotoSaver.saveBitmap(
                                context,
                                bmp,
                                "odometer_${System.currentTimeMillis()}.jpg",
                            )
                            scope.launch {
                                snackbar.showSnackbar(
                                    if (uri != null) "Photo saved to Pictures/UpstackSmartGate"
                                    else "Could not save photo",
                                )
                            }
                        }) {
                            Icon(Icons.Default.Download, contentDescription = null)
                            Text("  Save", modifier = Modifier.padding(start = 4.dp))
                        }
                    }
                }

                if (ocrHint.isNotBlank()) {
                    Text(ocrHint, style = MaterialTheme.typography.bodySmall, color = GatePassColors.Purple)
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
                            color = GatePassColors.Pink,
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
                        if (capturedPlateNumber.isBlank()) {
                            scope.launch { snackbar.showSnackbar("Capture or enter the number plate") }
                            return@Button
                        }
                        if (!gatePassRepository.platesMatch(car.plateNumber, capturedPlateNumber)) {
                            scope.launch {
                                snackbar.showSnackbar(
                                    "Plate must match fleet vehicle (${car.plateNumber})",
                                )
                            }
                            return@Button
                        }
                        if (plateBitmap == null) {
                            scope.launch { snackbar.showSnackbar("Take a plate photo before submitting") }
                            return@Button
                        }

                        val recordedBy = currentUser?.fullName ?: "Officer"
                        submitting = true
                        scope.launch {
                            val platePhotoUrl = uploadPhoto(plateBitmap, plateCaptureRepository, "plates")
                            val odometerPhotoUrl = uploadPhoto(
                                odometerBitmap,
                                plateCaptureRepository,
                                "odometer",
                            )
                            val localOdometerPath = odometerBitmap?.let { bmp ->
                                PhotoSaver.saveBitmap(context, bmp, "odometer_${System.currentTimeMillis()}.jpg")
                                    ?.toString()
                            }

                            val result = if (eventType == MileageEvent.Exit) {
                                val pass = activePass
                                when {
                                    pass != null -> {
                                        gatePassRepository.recordExitMileage(
                                            passId = pass.id,
                                            odometerKm = km,
                                            recordedBy = recordedBy,
                                            capturedPlateNumber = capturedPlateNumber.trim(),
                                            platePhotoUrl = platePhotoUrl,
                                            odometerPhotoUrl = odometerPhotoUrl ?: localOdometerPath,
                                        )
                                    }
                                    !hasPassHistory -> {
                                        gatePassRepository.recordInitialExitMileage(
                                            carId = car.id,
                                            odometerKm = km,
                                            recordedBy = recordedBy,
                                            capturedPlateNumber = capturedPlateNumber.trim(),
                                            platePhotoUrl = platePhotoUrl,
                                            odometerPhotoUrl = odometerPhotoUrl ?: localOdometerPath,
                                        )
                                    }
                                    else -> {
                                        snackbar.showSnackbar("Record entry first")
                                        Result.failure<Unit>(IllegalStateException("No entry"))
                                    }
                                }
                            } else {
                                if (driverName.isBlank()) {
                                    snackbar.showSnackbar("Enter driver name")
                                    Result.failure(IllegalArgumentException("No driver"))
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
                                        capturedPlateNumber = capturedPlateNumber.trim(),
                                        platePhotoUrl = platePhotoUrl,
                                        odometerPhotoUrl = odometerPhotoUrl ?: localOdometerPath,
                                    ).map { }
                                }
                            }

                            submitting = false
                            result.onSuccess {
                                plateBitmap = null
                                odometerBitmap = null
                                ocrHint = ""
                                plateOcrHint = ""
                                driverName = ""
                                destination = ""
                                syncEventForCar(car.id)
                                snackbar.showSnackbar(
                                    if (eventType == MileageEvent.Exit) "Exit recorded"
                                    else "Entry recorded · gate pass issued",
                                )
                            }.onFailure { err ->
                                snackbar.showSnackbar(err.message ?: "Could not save record")
                            }
                        }
                    },
                    enabled = !submitting,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (submitting) {
                        CircularProgressIndicator(
                            modifier = Modifier.height(20.dp),
                            color = Color.White,
                            strokeWidth = 2.dp,
                        )
                    } else {
                        Text(if (eventType == MileageEvent.Entry) "Record Entry" else "Record Exit")
                    }
                }
            }
            }
        }
    }
}

@Composable
private fun PhotoCaptureBox(
    bitmap: Bitmap?,
    scanning: Boolean,
    scanLabel: String,
    placeholder: String,
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .aspectRatio(4f / 3f)
            .background(Color(0xFFF3F4F6), RoundedCornerShape(12.dp)),
        contentAlignment = Alignment.Center,
    ) {
        bitmap?.let { bmp ->
            Image(
                bitmap = bmp.asImageBitmap(),
                contentDescription = null,
                modifier = Modifier.fillMaxSize(),
                contentScale = ContentScale.Fit,
            )
        } ?: run {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(Icons.Default.Photo, contentDescription = null, tint = Color.Gray)
                Text(placeholder, color = Color.Gray)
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
                    CircularProgressIndicator(color = GatePassColors.Pink)
                    Spacer(Modifier.height(8.dp))
                    Text(scanLabel, color = Color.White)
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
            containerColor = if (highlight) GatePassColors.Pink.copy(alpha = 0.08f) else GatePassColors.Purple.copy(alpha = 0.08f),
        ),
    ) {
        Column(Modifier.padding(12.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall)
            Text(value, fontWeight = FontWeight.Bold, color = GatePassColors.Purple)
        }
    }
}

private suspend fun uploadPhoto(
    bitmap: Bitmap?,
    plateCaptureRepository: PlateCaptureRepository,
    subfolder: String,
): String? {
    if (bitmap == null) return null
    if (CloudinaryClient.isConfigured()) {
        return CloudinaryClient.uploadBitmap(
            bitmap,
            "dessra-gatepass/$subfolder",
        ).getOrNull()?.imageUrl
    }
    plateCaptureRepository.uploadCapture(bitmap, plateNumber = null).getOrNull()?.imageUrl
    return null
}

private fun loadBitmapFromUri(context: android.content.Context, uri: android.net.Uri): Bitmap? {
    return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val source = ImageDecoder.createSource(context.contentResolver, uri)
            ImageDecoder.decodeBitmap(source) { decoder, _, _ ->
                decoder.isMutableRequired = false
                decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            }
        } else {
            context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
        }?.let { CameraCaptureUtils.downscaleForProcessing(it) }
    } catch (_: Exception) {
        null
    }
}
