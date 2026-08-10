package com.dessra.gatepass

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat

object LocalNotificationHelper {
    const val APPROVAL_CHANNEL_ID = "gatepass_approvals"
    const val WATCH_CHANNEL_ID = "gatepass_watch"
    const val EXTRA_APPROVAL_ID = "approvalId"
    const val EXTRA_OPEN_APPROVALS = "openApprovals"
    const val EXTRA_OPEN_GATE_STATUS = "openGateStatus"

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val alertChannel = NotificationChannel(
            APPROVAL_CHANNEL_ID,
            "Visitor approval alerts",
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = "Notifies department heads when a visitor needs approval"
            enableVibration(true)
            setSound(
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build(),
            )
        }
        val watchChannel = NotificationChannel(
            WATCH_CHANNEL_ID,
            "Approval watch",
            NotificationManager.IMPORTANCE_LOW,
        )
        manager.createNotificationChannel(alertChannel)
        manager.createNotificationChannel(watchChannel)
    }

    fun showApprovalAlert(
        context: Context,
        title: String,
        body: String,
        approvalId: String? = null,
    ) {
        ensureChannels(context)
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (approvalId != null) {
                putExtra(EXTRA_APPROVAL_ID, approvalId)
            } else {
                putExtra(EXTRA_OPEN_APPROVALS, true)
            }
        }
        val pending = PendingIntent.getActivity(
            context,
            approvalId?.hashCode() ?: System.currentTimeMillis().toInt(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val notification = NotificationCompat.Builder(context, APPROVAL_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pending)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .build()

        manager.notify(
            approvalId?.hashCode() ?: (System.currentTimeMillis() % Int.MAX_VALUE).toInt(),
            notification,
        )
    }

    fun showGateDecisionAlert(
        context: Context,
        title: String,
        body: String,
        approvalId: String,
    ) {
        ensureChannels(context)
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_APPROVAL_ID, approvalId)
        }
        val pending = PendingIntent.getActivity(
            context,
            approvalId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(context, APPROVAL_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pending)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .build()
        manager.notify(approvalId.hashCode(), notification)
    }
}
