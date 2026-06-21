package com.dessra.gatepass.data

import android.graphics.Bitmap
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL

object TestRelayClient {
    suspend fun uploadCapture(
        relayBaseUrl: String,
        user: AppUser,
        bitmap: Bitmap,
        plateNumber: String?,
        deviceInfo: String,
        ocrConfidence: Float?,
    ): Result<PlateCapture> = withContext(Dispatchers.IO) {
        runCatching {
            val baos = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 80, baos)
            val imageBase64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)

            val payload = JSONObject().apply {
                put("imageBase64", imageBase64)
                put("plateNumber", plateNumber)
                put("capturedBy", user.uid)
                put("capturedByName", user.fullName)
                put("deviceInfo", deviceInfo)
                if (ocrConfidence != null) put("ocrConfidence", ocrConfidence.toDouble())
            }

            val url = URL("${relayBaseUrl.trimEnd('/')}/api/plate-captures")
            val connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15_000
                readTimeout = 30_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }

            connection.outputStream.use { it.write(payload.toString().toByteArray()) }

            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() } ?: ""

            if (code !in 200..299) {
                error("Upload failed ($code). Is phone on same Wi-Fi as PC? URL: $relayBaseUrl — $body")
            }

            val json = JSONObject(body)
            PlateCapture(
                id = json.getString("id"),
                imageUrl = json.getString("imageUrl"),
                storagePath = json.optString("storagePath", ""),
                plateNumber = json.optString("plateNumber").ifBlank { null },
                capturedBy = json.getString("capturedBy"),
                capturedByName = json.getString("capturedByName"),
                capturedAt = System.currentTimeMillis(),
                status = PlateCaptureStatus.PENDING,
                deviceInfo = json.optString("deviceInfo").ifBlank { null },
                ocrConfidence = if (json.has("ocrConfidence") && !json.isNull("ocrConfidence")) {
                    json.getDouble("ocrConfidence").toFloat()
                } else {
                    null
                },
            )
        }
    }

    suspend fun fetchApprovals(relayBaseUrl: String): Result<List<Approval>> = withContext(Dispatchers.IO) {
        runCatching {
            val url = URL("${relayBaseUrl.trimEnd('/')}/api/approvals")
            val connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 15_000
                readTimeout = 30_000
            }

            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() } ?: ""

            if (code !in 200..299) {
                error("Fetch failed ($code). Is phone on same Wi-Fi as PC? URL: $relayBaseUrl — $body")
            }

            val json = JSONObject(body)
            val items = json.getJSONArray("approvals")
            buildList {
                for (index in 0 until items.length()) {
                    add(parseApproval(items.getJSONObject(index)))
                }
            }
        }
    }

    suspend fun updateApprovalDecision(
        relayBaseUrl: String,
        approvalId: String,
        decision: String,
        officerName: String,
        remarks: String?,
    ): Result<Approval> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("decision", decision)
                put("decidedBy", officerName)
                put("approvingOfficer", officerName)
                put("decisionTime", java.time.Instant.now().toString())
                put("remarks", remarks?.takeIf { it.isNotBlank() })
            }

            val url = URL("${relayBaseUrl.trimEnd('/')}/api/approvals/$approvalId")
            val connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "PATCH"
                connectTimeout = 15_000
                readTimeout = 30_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }

            connection.outputStream.use { it.write(payload.toString().toByteArray()) }

            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() } ?: ""

            if (code !in 200..299) {
                error("Update failed ($code). URL: $relayBaseUrl — $body")
            }

            parseApproval(JSONObject(body))
        }
    }

    private fun parseApproval(json: JSONObject): Approval {
        val decisionTimeRaw = json.optString("decisionTime").ifBlank { null }
        return Approval(
            id = json.getString("id"),
            visitorId = json.optString("visitorId", ""),
            visitorName = json.optString("visitorName", "Visitor"),
            department = json.optString("department", ""),
            personVisited = json.optString("personVisited", ""),
            purpose = json.optString("purpose", ""),
            decision = json.optString("decision", ApprovalDecisions.PENDING),
            requestedAt = parseTimestamp(json.optString("requestedAt")),
            decisionTime = decisionTimeRaw?.let { parseTimestamp(it) },
            decidedBy = json.optString("decidedBy").ifBlank {
                json.optString("approvingOfficer").ifBlank { null }
            },
            remarks = json.optString("remarks").ifBlank { null },
        )
    }

    private fun parseTimestamp(value: String?): Long {
        if (value.isNullOrBlank()) return System.currentTimeMillis()
        return runCatching { java.time.Instant.parse(value).toEpochMilli() }
            .getOrElse { runCatching { value.toLong() }.getOrDefault(System.currentTimeMillis()) }
    }
}
