package com.dessra.gatepass.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.ApprovalDecisions
import com.dessra.gatepass.ui.theme.GatePassColors
import com.dessra.gatepass.data.VisitStatus

@Composable
fun DecisionStatusBadge(decision: String, modifier: Modifier = Modifier) {
    val (label, bg, fg) = decisionStyle(decision)
    Text(
        text = label,
        modifier = modifier
            .background(bg, RoundedCornerShape(8.dp))
            .padding(horizontal = 10.dp, vertical = 4.dp),
        style = MaterialTheme.typography.labelMedium,
        fontWeight = FontWeight.Bold,
        color = fg,
    )
}

fun decisionStyle(decision: String): Triple<String, Color, Color> = when (decision) {
    ApprovalDecisions.APPROVED -> Triple("Approved", GatePassColors.SuccessBg, GatePassColors.Success)
    ApprovalDecisions.REJECTED -> Triple("Denied entry", GatePassColors.RejectedBg, GatePassColors.Rejected)
    ApprovalDecisions.ON_HOLD -> Triple("On hold", GatePassColors.HoldBg, GatePassColors.Hold)
    ApprovalDecisions.PENDING -> Triple("Waiting", GatePassColors.PendingBg, GatePassColors.Pending)
    VisitStatus.CHECKED_OUT -> Triple("Checked out", GatePassColors.BackgroundMuted, GatePassColors.TextPrimary)
    else -> Triple(decision, GatePassColors.BackgroundMuted, GatePassColors.TextMuted)
}

fun gateDecisionNotification(decision: String): Pair<String, String> = when (decision) {
    ApprovalDecisions.APPROVED -> "Approved — allow entry" to "The department approved this visitor. You may allow them through the gate."
    ApprovalDecisions.REJECTED -> "Denied entry" to "The department rejected this visitor. Do not allow entry."
    ApprovalDecisions.ON_HOLD -> "On hold" to "The department put this visitor on hold. Wait for further instruction before entry."
    else -> decision to "Visitor status updated."
}
