package com.dessra.gatepass.ui.checkin

import android.graphics.Bitmap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.concurrent.futures.await
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.data.CheckInMode
import com.dessra.gatepass.data.GatePassDepartments
import com.dessra.gatepass.data.PlateCaptureRepository
import com.dessra.gatepass.data.Visitor
import com.dessra.gatepass.data.VisitorRepository
import com.dessra.gatepass.ui.components.FormSectionCard
import com.dessra.gatepass.ui.components.GatePassTopBar
import com.dessra.gatepass.ui.components.StepProgressBar
import com.dessra.gatepass.ui.theme.GatePassColors
import com.dessra.gatepass.util.CameraCaptureUtils
import com.dessra.gatepass.util.PlateOcrRunner
import com.dessra.gatepass.util.rememberCameraPermissionState
import kotlinx.coroutines.launch
import java.util.concurrent.Executors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GateCheckInScreen(
    authRepository: AuthRepository,
    visitorRepository: VisitorRepository,
    plateCaptureRepository: PlateCaptureRepository,
    mode: CheckInMode = CheckInMode.WITH_VEHICLE,
    onBack: () -> Unit,
    onComplete: () -> Unit,
) {
    val isOnFoot = mode == CheckInMode.ON_FOOT
    val stepLabels = remember(isOnFoot) {
        if (isOnFoot) listOf("Visitor", "Visit details", "Review")
        else listOf("Plate photo", "Visitor", "Visit details", "Vehicle", "Review")
    }
    val screenTitle = if (isOnFoot) "Walk-in Check-In" else "Vehicle Check-In"

    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val scope = rememberCoroutineScope()
    val uploading by plateCaptureRepository.uploading.collectAsState()

    var step by remember { mutableIntStateOf(0) }
    var plateBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var plateNumber by remember { mutableStateOf("") }
    var plateConfidence by remember { mutableStateOf<Float?>(null) }
    var ocrRunning by remember { mutableStateOf(false) }
    var fullName by remember { mutableStateOf("") }
    var idNumber by remember { mutableStateOf("") }
    var company by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var purpose by remember { mutableStateOf("") }
    var department by remember { mutableStateOf(GatePassDepartments.names.first()) }
    var deptExpanded by remember { mutableStateOf(false) }
    var personVisited by remember { mutableStateOf("") }
    var vehicleMake by remember { mutableStateOf("") }
    var vehicleModel by remember { mutableStateOf("") }
    var vehicleColor by remember { mutableStateOf("") }
    var driverName by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var submitting by remember { mutableStateOf(false) }

    var imageCapture by remember { mutableStateOf<ImageCapture?>(null) }
    var cameraError by remember { mutableStateOf<String?>(null) }
    val cameraPermission = rememberCameraPermissionState(
        requestOnLaunch = !isOnFoot,
    )
    val hasCameraPermission = cameraPermission.granted
    val previewView = remember { PreviewView(context) }
    val captureExecutor = remember { Executors.newSingleThreadExecutor() }

    LaunchedEffect(hasCameraPermission, step, isOnFoot, lifecycleOwner) {
        if (isOnFoot || step != 0 || !hasCameraPermission) {
            cameraError = null
            return@LaunchedEffect
        }
        cameraError = null
        try {
            val provider = ProcessCameraProvider.getInstance(context).await()
            val preview = Preview.Builder().build().also { it.surfaceProvider = previewView.surfaceProvider }
            val capture = ImageCapture.Builder()
                .setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY)
                .build()
            imageCapture = capture
            provider.unbindAll()
            provider.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview, capture)
        } catch (e: Exception) {
            cameraError = e.message ?: "Camera unavailable"
            imageCapture = null
        }
    }

    fun capturePlate() {
        val capture = imageCapture
        if (capture == null) {
            error = cameraError ?: "Camera not ready. Grant permission or try again."
            return
        }
        capture.takePicture(
            captureExecutor,
            object : ImageCapture.OnImageCapturedCallback() {
                override fun onCaptureSuccess(image: ImageProxy) {
                    val bitmap = CameraCaptureUtils.imageProxyToBitmap(image)
                    image.close()
                    scope.launch {
                        if (bitmap == null) {
                            error = "Could not process photo. Try again."
                            return@launch
                        }
                        plateBitmap = bitmap
                        ocrRunning = true
                        error = null
                        try {
                            val result = PlateOcrRunner.runEnhanced(bitmap)
                            plateNumber = result?.plate.orEmpty()
                            plateConfidence = result?.confidence
                        } catch (e: Exception) {
                            error = "Could not read plate — enter manually."
                        } finally {
                            ocrRunning = false
                        }
                    }
                }

                override fun onError(exception: ImageCaptureException) {
                    scope.launch {
                        error = exception.message ?: "Capture failed"
                    }
                }
            },
        )
    }

    fun goBack() {
        error = null
        if (step > 0) step -= 1 else onBack()
    }

    fun submitVisitor() {
        submitting = true
        scope.launch {
            val officer = authRepository.currentUser.value?.fullName ?: "Security Officer"
            val visitor = Visitor(
                fullName = fullName.trim(),
                idType = "National ID",
                idNumber = idNumber.trim(),
                company = company.takeIf { it.isNotBlank() },
                phone = phone.takeIf { it.isNotBlank() },
                email = email.takeIf { it.isNotBlank() },
                purpose = purpose.trim(),
                department = department,
                personVisited = personVisited.trim(),
                vehiclePlate = plateNumber.takeIf { it.isNotBlank() && !isOnFoot },
                vehicleMake = vehicleMake.takeIf { it.isNotBlank() && !isOnFoot },
                vehicleModel = vehicleModel.takeIf { it.isNotBlank() && !isOnFoot },
                vehicleColor = vehicleColor.takeIf { it.isNotBlank() && !isOnFoot },
                driverName = driverName.takeIf { it.isNotBlank() && !isOnFoot },
                registeredBy = officer,
                transportMode = if (isOnFoot) "On foot" else "Vehicle",
            )
            val result = visitorRepository.registerVisitor(visitor)
            result.onSuccess {
                if (!isOnFoot) {
                    plateBitmap?.let { bmp ->
                        plateCaptureRepository.uploadCapture(
                            bitmap = bmp,
                            plateNumber = plateNumber.takeIf { it.isNotBlank() },
                        )
                    }
                }
                submitting = false
                onComplete()
            }.onFailure { e ->
                submitting = false
                error = e.message ?: "Registration failed"
            }
        }
    }

    fun goNext() {
        error = null
        when {
            isOnFoot && step == 0 -> {
                if (fullName.isBlank() || idNumber.isBlank()) {
                    error = "Name and ID are required."
                    return
                }
                step = 1
            }
            isOnFoot && step == 1 -> {
                if (purpose.isBlank() || personVisited.isBlank()) {
                    error = "Purpose and person visited are required."
                    return
                }
                step = 2
            }
            !isOnFoot && step == 0 -> {
                if (plateBitmap == null) {
                    error = "Capture the plate photo first."
                    return
                }
                step = 1
            }
            !isOnFoot && step == 1 -> {
                if (fullName.isBlank() || idNumber.isBlank()) {
                    error = "Name and ID are required."
                    return
                }
                step = 2
            }
            !isOnFoot && step == 2 -> {
                if (purpose.isBlank() || personVisited.isBlank()) {
                    error = "Purpose and person visited are required."
                    return
                }
                step = 3
            }
            !isOnFoot && step == 3 -> step = 4
            else -> submitVisitor()
        }
    }

    val reviewStep = if (isOnFoot) 2 else 4

    Scaffold(
        topBar = {
            GatePassTopBar(
                title = screenTitle,
                subtitle = "Upstack Smart Gate",
                onBack = { goBack() },
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(GatePassColors.AppBackgroundBrush)
                .padding(padding)
                .padding(horizontal = 16.dp),
        ) {
            StepProgressBar(
                currentStep = step,
                totalSteps = stepLabels.size,
                stepLabels = stepLabels,
                modifier = Modifier.padding(vertical = 16.dp),
            )

            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                when {
                    !isOnFoot && step == 0 -> PlateCaptureStep(
                        hasCameraPermission = hasCameraPermission,
                        cameraError = cameraError,
                        previewView = previewView,
                        plateBitmap = plateBitmap,
                        plateNumber = plateNumber,
                        plateConfidence = plateConfidence,
                        ocrRunning = ocrRunning,
                        onRequestPermission = cameraPermission.request,
                        onCapture = { capturePlate() },
                        onPlateChange = { plateNumber = it.uppercase() },
                        onRetake = { plateBitmap = null; plateNumber = ""; plateConfidence = null },
                    )

                    (isOnFoot && step == 0) || (!isOnFoot && step == 1) -> VisitorInfoStep(
                        fullName = fullName,
                        onFullNameChange = { fullName = it },
                        idNumber = idNumber,
                        onIdNumberChange = { idNumber = it },
                        phone = phone,
                        onPhoneChange = { phone = it },
                        email = email,
                        onEmailChange = { email = it },
                        company = company,
                        onCompanyChange = { company = it },
                        isOnFoot = isOnFoot,
                    )

                    (isOnFoot && step == 1) || (!isOnFoot && step == 2) -> VisitDetailsStep(
                        purpose = purpose,
                        onPurposeChange = { purpose = it },
                        department = department,
                        deptExpanded = deptExpanded,
                        onDeptExpandedChange = { deptExpanded = it },
                        onDepartmentSelect = { department = it; deptExpanded = false },
                        personVisited = personVisited,
                        onPersonVisitedChange = { personVisited = it },
                    )

                    !isOnFoot && step == 3 -> VehicleStep(
                        plateNumber = plateNumber,
                        onPlateChange = { plateNumber = it.uppercase() },
                        vehicleMake = vehicleMake,
                        onMakeChange = { vehicleMake = it },
                        vehicleModel = vehicleModel,
                        onModelChange = { vehicleModel = it },
                        vehicleColor = vehicleColor,
                        onColorChange = { vehicleColor = it },
                        driverName = driverName,
                        onDriverChange = { driverName = it },
                    )

                    step == reviewStep -> ReviewStep(
                        fullName = fullName,
                        department = department,
                        purpose = purpose,
                        personVisited = personVisited,
                        plateNumber = plateNumber,
                        phone = phone,
                        isOnFoot = isOnFoot,
                    )
                }

                error?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (step > 0) {
                    OutlinedButton(onClick = { goBack() }, modifier = Modifier.weight(1f)) { Text("Back") }
                }
                Button(
                    onClick = { goNext() },
                    enabled = !submitting && !uploading && !ocrRunning,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = GatePassColors.Pink),
                ) {
                    if (submitting) {
                        CircularProgressIndicator(modifier = Modifier.height(20.dp), color = Color.White)
                    } else {
                        Text(
                            if (step == reviewStep) "Submit for approval" else "Continue",
                            color = Color.White,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun PlateCaptureStep(
    hasCameraPermission: Boolean,
    cameraError: String?,
    previewView: PreviewView,
    plateBitmap: Bitmap?,
    plateNumber: String,
    plateConfidence: Float?,
    ocrRunning: Boolean,
    onRequestPermission: () -> Unit,
    onCapture: () -> Unit,
    onPlateChange: (String) -> Unit,
    onRetake: () -> Unit,
) {
    FormSectionCard(
        title = "Capture number plate",
        subtitle = "High-resolution capture with multi-pass OCR for Kenyan plates (e.g. KCA 123A).",
    ) {
        if (!hasCameraPermission) {
            Text("Camera permission is required to read the plate.")
            Button(onClick = onRequestPermission, modifier = Modifier.fillMaxWidth()) {
                Text("Grant camera access")
            }
        } else if (cameraError != null) {
            Text(cameraError, color = MaterialTheme.colorScheme.error)
            Spacer(Modifier.height(8.dp))
            Button(onClick = onRequestPermission, modifier = Modifier.fillMaxWidth()) {
                Text("Retry camera access")
            }
        } else if (plateBitmap == null) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(240.dp)
                    .background(GatePassColors.Purple.copy(alpha = 0.08f), RoundedCornerShape(12.dp)),
            ) {
                AndroidView({ previewView }, modifier = Modifier.fillMaxSize())
            }
            Spacer(Modifier.height(12.dp))
            Text(
                "Hold steady, fill the frame with the plate, and ensure good lighting.",
                style = MaterialTheme.typography.bodySmall,
                color = GatePassColors.TextMuted,
            )
            Spacer(Modifier.height(8.dp))
            Button(onClick = onCapture, modifier = Modifier.fillMaxWidth()) {
                Text("Capture plate")
            }
        } else {
            Image(
                bitmap = plateBitmap.asImageBitmap(),
                contentDescription = "Plate",
                modifier = Modifier
                    .fillMaxWidth()
                    .height(180.dp),
            )
            if (ocrRunning) {
                Spacer(Modifier.height(8.dp))
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                Text("Reading plate…", style = MaterialTheme.typography.bodySmall, color = GatePassColors.TextMuted)
            }
            OutlinedTextField(
                value = plateNumber,
                onValueChange = onPlateChange,
                label = { Text("Detected plate") },
                supportingText = {
                    plateConfidence?.let { conf ->
                        val pct = (conf * 100).toInt()
                        val label = when {
                            conf >= 0.9f -> "High confidence ($pct%) — verify before continuing"
                            conf >= 0.7f -> "Medium confidence ($pct%) — please confirm"
                            else -> "Low confidence ($pct%) — edit manually"
                        }
                        Text(label, color = if (conf >= 0.7f) GatePassColors.Success else GatePassColors.Pending)
                    }
                },
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedButton(onClick = onRetake) { Text("Retake photo") }
        }
    }
}

@Composable
private fun VisitorInfoStep(
    fullName: String,
    onFullNameChange: (String) -> Unit,
    idNumber: String,
    onIdNumberChange: (String) -> Unit,
    phone: String,
    onPhoneChange: (String) -> Unit,
    email: String,
    onEmailChange: (String) -> Unit,
    company: String,
    onCompanyChange: (String) -> Unit,
    isOnFoot: Boolean,
) {
    FormSectionCard(
        title = "Visitor information",
        subtitle = if (isOnFoot) "Pedestrian visitor — no vehicle details required."
        else "Who is arriving at the gate?",
    ) {
        OutlinedTextField(fullName, onFullNameChange, label = { Text("Full name *") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(idNumber, onIdNumberChange, label = { Text("ID / Passport *") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(phone, onPhoneChange, label = { Text("Phone") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(email, onEmailChange, label = { Text("Email") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(company, onCompanyChange, label = { Text("Company / Organisation") }, modifier = Modifier.fillMaxWidth())
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun VisitDetailsStep(
    purpose: String,
    onPurposeChange: (String) -> Unit,
    department: String,
    deptExpanded: Boolean,
    onDeptExpandedChange: (Boolean) -> Unit,
    onDepartmentSelect: (String) -> Unit,
    personVisited: String,
    onPersonVisitedChange: (String) -> Unit,
) {
    FormSectionCard(
        title = "Visit details",
        subtitle = "Routes the request to the department head for approval.",
    ) {
        OutlinedTextField(purpose, onPurposeChange, label = { Text("Purpose *") }, modifier = Modifier.fillMaxWidth())
        ExposedDropdownMenuBox(expanded = deptExpanded, onExpandedChange = onDeptExpandedChange) {
            OutlinedTextField(
                value = department,
                onValueChange = {},
                readOnly = true,
                label = { Text("Department *") },
                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(deptExpanded) },
                modifier = Modifier.menuAnchor().fillMaxWidth(),
            )
            ExposedDropdownMenu(expanded = deptExpanded, onDismissRequest = { onDeptExpandedChange(false) }) {
                GatePassDepartments.names.forEach { dept ->
                    DropdownMenuItem(
                        text = { Text(dept) },
                        onClick = { onDepartmentSelect(dept) },
                    )
                }
            }
        }
        OutlinedTextField(personVisited, onPersonVisitedChange, label = { Text("Person visited *") }, modifier = Modifier.fillMaxWidth())
    }
}

@Composable
private fun VehicleStep(
    plateNumber: String,
    onPlateChange: (String) -> Unit,
    vehicleMake: String,
    onMakeChange: (String) -> Unit,
    vehicleModel: String,
    onModelChange: (String) -> Unit,
    vehicleColor: String,
    onColorChange: (String) -> Unit,
    driverName: String,
    onDriverChange: (String) -> Unit,
) {
    FormSectionCard(title = "Vehicle", subtitle = "Plate pre-filled from your photo — confirm or edit.") {
        OutlinedTextField(plateNumber, onPlateChange, label = { Text("Plate number") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(vehicleMake, onMakeChange, label = { Text("Make") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(vehicleModel, onModelChange, label = { Text("Model") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(vehicleColor, onColorChange, label = { Text("Colour") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(driverName, onDriverChange, label = { Text("Driver (if different)") }, modifier = Modifier.fillMaxWidth())
    }
}

@Composable
private fun ReviewStep(
    fullName: String,
    department: String,
    purpose: String,
    personVisited: String,
    plateNumber: String,
    phone: String,
    isOnFoot: Boolean,
) {
    FormSectionCard(
        title = "Review & submit",
        subtitle = "The department head receives an alert to approve this visit.",
    ) {
        ReviewRow("Transport", if (isOnFoot) "On foot" else "Vehicle")
        ReviewRow("Visitor", fullName)
        ReviewRow("Department", department)
        ReviewRow("Purpose", purpose)
        ReviewRow("Person", personVisited)
        if (!isOnFoot) ReviewRow("Plate", plateNumber.ifBlank { "—" })
        if (phone.isNotBlank()) ReviewRow("Phone", phone)
    }
}

@Composable
private fun ReviewRow(label: String, value: String) {
    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, color = GatePassColors.TextMuted, style = MaterialTheme.typography.bodyMedium)
        Text(value, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
    }
}
