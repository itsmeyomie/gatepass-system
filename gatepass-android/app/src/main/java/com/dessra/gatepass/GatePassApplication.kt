package com.dessra.gatepass

import android.app.Application
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.data.ApprovalRepository
import com.dessra.gatepass.data.GatePassRepository
import com.dessra.gatepass.data.PlateCaptureRepository
import com.dessra.gatepass.data.VisitorRepository

class GatePassApplication : Application() {
    lateinit var authRepository: AuthRepository
        private set
    lateinit var plateCaptureRepository: PlateCaptureRepository
        private set
    lateinit var approvalRepository: ApprovalRepository
        private set
    lateinit var gatePassRepository: GatePassRepository
        private set
    lateinit var visitorRepository: VisitorRepository
        private set

    override fun onCreate() {
        super.onCreate()
        LocalNotificationHelper.ensureChannels(this)
        authRepository = AuthRepository(this)
        plateCaptureRepository = PlateCaptureRepository(this, authRepository)
        approvalRepository = ApprovalRepository(this, authRepository)
        gatePassRepository = GatePassRepository(this, authRepository)
        visitorRepository = VisitorRepository(this, authRepository)
    }
}
