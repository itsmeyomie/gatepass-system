package com.dessra.gatepass

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.dessra.gatepass.ui.GatePassApp
import com.dessra.gatepass.ui.theme.GatePassTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as GatePassApplication
        setContent {
            GatePassTheme {
                GatePassApp(
                    authRepository = app.authRepository,
                    plateCaptureRepository = app.plateCaptureRepository,
                    approvalRepository = app.approvalRepository,
                    gatePassRepository = app.gatePassRepository,
                )
            }
        }
    }
}
