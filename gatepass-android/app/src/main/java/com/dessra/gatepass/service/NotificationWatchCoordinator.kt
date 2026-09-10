package com.dessra.gatepass.service

import android.content.Context
import com.dessra.gatepass.LocalNotificationHelper
import com.dessra.gatepass.data.AppRoles
import com.dessra.gatepass.data.AppUser

/** Starts the Firestore watch service so alerts work on Spark (no Cloud Functions). */
object NotificationWatchCoordinator {
    @Volatile
    var watchActive: Boolean = false
        private set

    fun sync(context: Context, user: AppUser?) {
        LocalNotificationHelper.ensureChannels(context)
        if (user == null) {
            watchActive = false
            ApprovalWatchService.stop(context)
            return
        }
        when {
            user.role == "Department Officer" && !user.department.isNullOrBlank() -> {
                watchActive = true
                ApprovalWatchService.startForDepartment(context, user.orgId, user.department!!, user.role)
            }
            AppRoles.canApproveVisitors(user.role) -> {
                watchActive = true
                ApprovalWatchService.startWatchAll(context, user.orgId, user.role)
            }
            AppRoles.canViewGateStatus(user.role) -> {
                watchActive = true
                ApprovalWatchService.startGateWatch(context, user.orgId, user.role)
            }
            else -> {
                watchActive = false
                ApprovalWatchService.stop(context)
            }
        }
    }
}
