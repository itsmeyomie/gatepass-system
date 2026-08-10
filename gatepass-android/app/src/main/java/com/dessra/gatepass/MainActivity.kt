package com.dessra.gatepass

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.mutableStateOf
import androidx.core.content.ContextCompat
import com.dessra.gatepass.ui.GatePassApp
import com.dessra.gatepass.ui.theme.GatePassTheme

class MainActivity : ComponentActivity() {

    private val pendingApprovalId = mutableStateOf<String?>(null)
    private val openApprovalsList = mutableStateOf(false)
    private val openGateStatus = mutableStateOf(false)

    private val notificationPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { /* user choice */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        readNotificationIntent(intent)
        requestNotificationPermissionIfNeeded()
        enableEdgeToEdge()
        val app = application as GatePassApplication
        setContent {
            GatePassTheme {
                GatePassApp(
                    authRepository = app.authRepository,
                    plateCaptureRepository = app.plateCaptureRepository,
                    approvalRepository = app.approvalRepository,
                    gatePassRepository = app.gatePassRepository,
                    visitorRepository = app.visitorRepository,
                    pendingApprovalId = pendingApprovalId.value,
                    openApprovalsList = openApprovalsList.value,
                    openGateStatus = openGateStatus.value,
                    onNotificationNavigationHandled = {
                        pendingApprovalId.value = null
                        openApprovalsList.value = false
                        openGateStatus.value = false
                    },
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        readNotificationIntent(intent)
    }

    private fun readNotificationIntent(intent: Intent?) {
        val approvalId = intent?.getStringExtra(LocalNotificationHelper.EXTRA_APPROVAL_ID)
        if (!approvalId.isNullOrBlank()) {
            pendingApprovalId.value = approvalId
            openApprovalsList.value = false
            return
        }
        if (intent?.getBooleanExtra(LocalNotificationHelper.EXTRA_OPEN_APPROVALS, false) == true) {
            openApprovalsList.value = true
            return
        }
        if (intent?.getBooleanExtra(LocalNotificationHelper.EXTRA_OPEN_GATE_STATUS, false) == true) {
            openGateStatus.value = true
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }
}
