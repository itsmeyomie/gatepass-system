package com.dessra.gatepass.ui.capture

import android.graphics.Bitmap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.concurrent.futures.await
import com.dessra.gatepass.BuildConfig
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.data.CloudinaryClient
import com.dessra.gatepass.data.PlateCaptureRepository
import com.dessra.gatepass.util.CameraCaptureUtils
import com.dessra.gatepass.util.PhotoSaver
import com.dessra.gatepass.util.PlateOcrRunner
import com.dessra.gatepass.util.rememberCameraPermissionState
import kotlinx.coroutines.launch
import java.util.concurrent.Executors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CaptureScreen(
    authRepository: AuthRepository,
    plateCaptureRepository: PlateCaptureRepository,
    onViewCaptures: () -> Unit,
    onBack: () -> Unit,
    onLogout: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }
    val currentUser by authRepository.currentUser.collectAsState()
    val uploading by plateCaptureRepository.uploading.collectAsState()

    var imageCapture by remember { mutableStateOf<ImageCapture?>(null) }
    var cameraReady by remember { mutableStateOf(false) }
    var cameraError by remember { mutableStateOf<String?>(null) }
    val cameraPermission = rememberCameraPermissionState(requestOnLaunch = true)
    val hasCameraPermission = cameraPermission.granted

    var lastBitmap by remember { mutableStateOf<Bitmap?>(null) }
    val captureExecutor = remember { Executors.newSingleThreadExecutor() }

    val pickPhotoLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val bitmap = context.contentResolver.openInputStream(uri)?.use {
                android.graphics.BitmapFactory.decodeStream(it)
            }
            if (bitmap == null) {
                snackbar.showSnackbar("Could not load image")
                return@launch
            }
            try {
                lastBitmap = bitmap
                val plate = PlateOcrRunner.runSimple(bitmap)
                val result = plateCaptureRepository.uploadCapture(
                    bitmap = bitmap,
                    plateNumber = plate.ifBlank { null },
                )
                result.fold(
                    onSuccess = {
                        snackbar.showSnackbar(
                            if (plate.isNotBlank()) "Uploaded: $plate" else "Photo uploaded",
                        )
                    },
                    onFailure = { snackbar.showSnackbar(it.message ?: "Upload failed") },
                )
            } catch (e: Exception) {
                snackbar.showSnackbar(e.message ?: "Could not process photo")
            }
        }
    }

    val previewView = remember(context) { PreviewView(context) }

    LaunchedEffect(hasCameraPermission, lifecycleOwner) {
        if (!hasCameraPermission) return@LaunchedEffect
        cameraReady = false
        cameraError = null
        try {
            val cameraProvider = ProcessCameraProvider.getInstance(context).await()
            val preview = Preview.Builder().build().also {
                it.surfaceProvider = previewView.surfaceProvider
            }
            val capture = ImageCapture.Builder()
                .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                .build()
            imageCapture = capture
            cameraProvider.unbindAll()
            cameraProvider.bindToLifecycle(
                lifecycleOwner,
                CameraSelector.DEFAULT_BACK_CAMERA,
                preview,
                capture,
            )
            cameraReady = true
        } catch (e: Exception) {
            cameraError = e.message ?: "Could not start camera"
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Capture Plate") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(onClick = onViewCaptures) {
                        Icon(Icons.Default.History, contentDescription = "Recent captures")
                    }
                    IconButton(onClick = onLogout) {
                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = "Sign out")
                    }
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
        floatingActionButton = {
            if (hasCameraPermission && !uploading) {
                FloatingActionButton(
                    onClick = {
                        val capture = imageCapture ?: return@FloatingActionButton
                        capture.takePicture(
                            captureExecutor,
                            object : ImageCapture.OnImageCapturedCallback() {
                                override fun onCaptureSuccess(image: ImageProxy) {
                                    val bitmap = CameraCaptureUtils.imageProxyToBitmap(image)
                                    image.close()
                                    scope.launch {
                                        if (bitmap == null) {
                                            snackbar.showSnackbar("Could not process photo. Try again.")
                                            return@launch
                                        }
                                        try {
                                            lastBitmap = bitmap
                                            val plate = PlateOcrRunner.runSimple(bitmap)
                                            val result = plateCaptureRepository.uploadCapture(
                                                bitmap = bitmap,
                                                plateNumber = plate.ifBlank { null },
                                            )
                                            result.fold(
                                                onSuccess = {
                                                    snackbar.showSnackbar(
                                                        if (plate.isNotBlank()) "Uploaded: $plate"
                                                        else "Photo uploaded",
                                                    )
                                                },
                                                onFailure = {
                                                    snackbar.showSnackbar(it.message ?: "Upload failed")
                                                },
                                            )
                                        } catch (e: Exception) {
                                            snackbar.showSnackbar(e.message ?: "Could not process photo")
                                        }
                                    }
                                }

                                override fun onError(exception: ImageCaptureException) {
                                    scope.launch {
                                        snackbar.showSnackbar("Capture failed: ${exception.message}")
                                    }
                                }
                            },
                        )
                    },
                ) {
                    Text("Snap", style = MaterialTheme.typography.titleMedium)
                }
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            Text(
                text = "Officer: ${currentUser?.fullName ?: ""}",
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                style = MaterialTheme.typography.bodyMedium,
            )

            if (!hasCameraPermission) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("Camera permission required")
                        Spacer(Modifier.height(12.dp))
                        Button(onClick = cameraPermission.request) {
                            Text("Grant Permission")
                        }
                    }
                }
            } else {
                Box(Modifier.weight(1f)) {
                    AndroidView(
                        factory = { previewView },
                        modifier = Modifier.fillMaxSize(),
                    )

                    cameraError?.let { msg ->
                        Box(
                            Modifier.fillMaxSize(),
                            contentAlignment = Alignment.Center,
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(msg, color = MaterialTheme.colorScheme.error)
                                Spacer(Modifier.height(8.dp))
                                OutlinedButton(onClick = { pickPhotoLauncher.launch("image/*") }) {
                                    Text("Upload photo instead")
                                }
                            }
                        }
                    }

                    if (uploading) {
                        Box(
                            Modifier.fillMaxSize(),
                            contentAlignment = Alignment.Center,
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                CircularProgressIndicator()
                                Spacer(Modifier.height(8.dp))
                                Text("Uploading...")
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    OutlinedButton(
                        onClick = { pickPhotoLauncher.launch("image/*") },
                        enabled = !uploading,
                    ) {
                        Text("Upload Photo")
                    }
                    if (lastBitmap != null) {
                        OutlinedButton(
                            onClick = {
                                val bmp = lastBitmap ?: return@OutlinedButton
                                val uri = PhotoSaver.saveBitmap(
                                    context,
                                    bmp,
                                    "plate_${System.currentTimeMillis()}.jpg",
                                )
                                scope.launch {
                                    snackbar.showSnackbar(
                                        if (uri != null) "Saved to Pictures/UpstackSmartGate"
                                        else "Could not save photo",
                                    )
                                }
                            },
                        ) {
                            Text("Save Photo")
                        }
                    }
                }

                if (BuildConfig.DEBUG) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp)
                            .padding(bottom = 16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = when {
                                BuildConfig.TEST_RELAY_URL.isNotBlank() ->
                                    "E2E test mode → ${BuildConfig.TEST_RELAY_URL}"
                                CloudinaryClient.isConfigured() -> "Cloudinary + Firestore sync"
                                authRepository.isDemoMode -> "Demo mode (local only)"
                                else -> "Firestore sync (configure Cloudinary for photos)"
                            },
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f),
                        )
                    }
                }
            }
        }
    }
}