package com.dessra.gatepass.ui.approvals

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit

fun formatTimeAgo(timestamp: Long): String {
    val diff = System.currentTimeMillis() - timestamp
    if (diff < TimeUnit.MINUTES.toMillis(1)) return "Just now"
    if (diff < TimeUnit.HOURS.toMillis(1)) {
        val mins = TimeUnit.MILLISECONDS.toMinutes(diff)
        return "${mins}m ago"
    }
    if (diff < TimeUnit.DAYS.toMillis(1)) {
        val hours = TimeUnit.MILLISECONDS.toHours(diff)
        return "${hours}h ago"
    }
    if (diff < TimeUnit.DAYS.toMillis(7)) {
        val days = TimeUnit.MILLISECONDS.toDays(diff)
        return "${days}d ago"
    }
    return SimpleDateFormat("MMM d, yyyy", Locale.getDefault()).format(Date(timestamp))
}

fun formatDateTime(timestamp: Long): String =
    SimpleDateFormat("MMM d, yyyy · h:mm a", Locale.getDefault()).format(Date(timestamp))
