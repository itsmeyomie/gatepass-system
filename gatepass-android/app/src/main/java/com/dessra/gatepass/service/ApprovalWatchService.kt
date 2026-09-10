package com.dessra.gatepass.service

import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import com.dessra.gatepass.LocalNotificationHelper
import com.dessra.gatepass.R
import com.dessra.gatepass.data.ApprovalDecisions
import com.dessra.gatepass.data.DepartmentUtil
import com.dessra.gatepass.data.orgCollection
import com.dessra.gatepass.ui.components.gateDecisionNotification
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query

/**
 * Spark-plan notification engine: listens to Firestore and raises local alerts
 * while the user stays signed in (foreground service keeps the listener alive).
 */
class ApprovalWatchService : Service() {

    private var listener: ListenerRegistration? = null
    private val knownIds = mutableSetOf<String>()
    private val knownDecisions = mutableMapOf<String, String>()
    private var initialized = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val mode = intent?.getStringExtra(EXTRA_MODE).orEmpty()
        val department = intent?.getStringExtra(EXTRA_DEPARTMENT).orEmpty()
        val roleLabel = intent?.getStringExtra(EXTRA_ROLE_LABEL)?.takeIf { it.isNotBlank() } ?: "Officer"
        val orgId = intent?.getStringExtra(EXTRA_ORG_ID)

        val watchText = when (mode) {
            MODE_ALL -> "Listening for visitor approvals (all departments)"
            MODE_GATE -> "Listening for gate entry decisions"
            else -> "Listening for ${DepartmentUtil.normalize(department)} approvals"
        }

        // A foreground service must call startForeground() shortly after being
        // started, regardless of what follows — do this before any early return.
        LocalNotificationHelper.ensureChannels(this)
        startForeground(
            WATCH_NOTIFICATION_ID,
            NotificationCompat.Builder(this, LocalNotificationHelper.WATCH_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("Upstack Smart Gate — alerts on")
                .setContentText(watchText)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build(),
        )

        if (orgId.isNullOrBlank()) {
            Log.e(TAG, "ApprovalWatchService started with no orgId — stopping")
            stopSelf()
            return START_NOT_STICKY
        }

        listener?.remove()
        initialized = false
        knownIds.clear()
        knownDecisions.clear()

        val query: Query = FirebaseFirestore.getInstance()
            .orgCollection(orgId, "approvals")
            .orderBy("requestedAt", Query.Direction.DESCENDING)

        listener = query.addSnapshotListener { snapshot, error ->
            if (error != null) {
                Log.e(TAG, "Approval watch listener failed", error)
                return@addSnapshotListener
            }
            if (snapshot == null) return@addSnapshotListener

            when (mode) {
                MODE_GATE -> handleGateDecisions(snapshot)
                MODE_ALL -> {
                    handlePendingApprovals(snapshot, mode, department)
                    handleGateDecisions(snapshot)
                }
                else -> handlePendingApprovals(snapshot, mode, department)
            }
        }

        return START_STICKY
    }

    private fun handleGateDecisions(snapshot: com.google.firebase.firestore.QuerySnapshot) {
        snapshot.documents.forEach { doc ->
            val decision = doc.getString("decision") ?: ApprovalDecisions.PENDING
            val id = doc.id
            val previous = knownDecisions[id] ?: ApprovalDecisions.PENDING
            if (initialized && ApprovalDecisions.shouldNotifyGate(previous, decision)) {
                val visitorName = doc.getString("visitorName") ?: "Visitor"
                val (title, body) = gateDecisionNotification(decision)
                LocalNotificationHelper.showGateDecisionAlert(
                    context = this,
                    title = "$title — $visitorName",
                    body = body,
                    approvalId = id,
                )
            }
            knownDecisions[id] = decision
        }
        if (!initialized) initialized = true
    }

    private fun handlePendingApprovals(
        snapshot: com.google.firebase.firestore.QuerySnapshot,
        mode: String,
        department: String,
    ) {
        val pending = snapshot.documents.mapNotNull { doc ->
            val decision = doc.getString("decision") ?: return@mapNotNull null
            if (decision != ApprovalDecisions.PENDING) return@mapNotNull null
            PendingApproval(
                id = doc.id,
                visitorName = doc.getString("visitorName") ?: "Visitor",
                department = DepartmentUtil.normalize(doc.getString("department")),
            )
        }.filter { item ->
            mode != MODE_DEPARTMENT ||
                department.isBlank() ||
                DepartmentUtil.matches(item.department, department)
        }

        if (initialized) {
            pending.filter { it.id !in knownIds }.forEach { item ->
                val title = when (mode) {
                    MODE_ALL -> "New visitor — ${item.department}"
                    else -> "Approval needed"
                }
                LocalNotificationHelper.showApprovalAlert(
                    context = this,
                    title = title,
                    body = "${item.visitorName} is waiting for approval",
                    approvalId = item.id,
                )
            }
        } else {
            initialized = true
        }
        knownIds.clear()
        knownIds.addAll(pending.map { it.id })
    }

    override fun onDestroy() {
        listener?.remove()
        super.onDestroy()
    }

    private data class PendingApproval(
        val id: String,
        val visitorName: String,
        val department: String,
    )

    companion object {
        private const val TAG = "ApprovalWatchService"
        private const val WATCH_NOTIFICATION_ID = 1001
        const val MODE_DEPARTMENT = "department"
        const val MODE_ALL = "all"
        const val MODE_GATE = "gate"

        fun startForDepartment(context: Context, orgId: String, department: String, roleLabel: String) {
            if (department.isBlank()) return
            LocalNotificationHelper.ensureChannels(context)
            context.startForegroundService(
                Intent(context, ApprovalWatchService::class.java).apply {
                    putExtra(EXTRA_MODE, MODE_DEPARTMENT)
                    putExtra(EXTRA_ORG_ID, orgId)
                    putExtra(EXTRA_DEPARTMENT, department)
                    putExtra(EXTRA_ROLE_LABEL, roleLabel)
                },
            )
        }

        fun startWatchAll(context: Context, orgId: String, roleLabel: String) {
            LocalNotificationHelper.ensureChannels(context)
            context.startForegroundService(
                Intent(context, ApprovalWatchService::class.java).apply {
                    putExtra(EXTRA_MODE, MODE_ALL)
                    putExtra(EXTRA_ORG_ID, orgId)
                    putExtra(EXTRA_ROLE_LABEL, roleLabel)
                },
            )
        }

        fun startGateWatch(context: Context, orgId: String, roleLabel: String) {
            LocalNotificationHelper.ensureChannels(context)
            context.startForegroundService(
                Intent(context, ApprovalWatchService::class.java).apply {
                    putExtra(EXTRA_MODE, MODE_GATE)
                    putExtra(EXTRA_ORG_ID, orgId)
                    putExtra(EXTRA_ROLE_LABEL, roleLabel)
                },
            )
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, ApprovalWatchService::class.java))
        }

        private const val EXTRA_MODE = "mode"
        private const val EXTRA_ORG_ID = "orgId"
        private const val EXTRA_DEPARTMENT = "department"
        private const val EXTRA_ROLE_LABEL = "roleLabel"
    }
}
