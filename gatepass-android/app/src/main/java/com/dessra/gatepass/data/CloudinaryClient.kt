package com.dessra.gatepass.data

import android.graphics.Bitmap
import com.dessra.gatepass.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

object CloudinaryClient {
    private val cloudName: String = BuildConfig.CLOUDINARY_CLOUD_NAME.trim()
    private val uploadPreset: String = BuildConfig.CLOUDINARY_UPLOAD_PRESET.trim()
    private val folder: String = BuildConfig.CLOUDINARY_FOLDER.trim().ifBlank { "dessra-gatepass/plates" }

    fun isConfigured(): Boolean = cloudName.isNotBlank() && uploadPreset.isNotBlank()

    suspend fun uploadBitmap(bitmap: Bitmap, subfolder: String = folder): Result<CloudinaryUpload> =
        withContext(Dispatchers.IO) {
            runCatching {
                val baos = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.JPEG, 85, baos)
                uploadJpeg(baos.toByteArray(), subfolder).getOrThrow()
            }
        }

    suspend fun uploadJpeg(bytes: ByteArray, subfolder: String = folder): Result<CloudinaryUpload> =
        withContext(Dispatchers.IO) {
            runCatching {
                if (!isConfigured()) {
                    error("Cloudinary not configured. Set CLOUDINARY_CLOUD_NAME and CLOUDINARY_UPLOAD_PRESET in local.properties")
                }

                val boundary = "----GatePass${UUID.randomUUID()}"
                val url = URL("https://api.cloudinary.com/v1_1/$cloudName/image/upload")
                val connection = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 30_000
                    readTimeout = 60_000
                    doOutput = true
                    setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
                }

                connection.outputStream.use { out ->
                    fun writeField(name: String, value: String) {
                        out.write("--$boundary\r\n".toByteArray())
                        out.write("Content-Disposition: form-data; name=\"$name\"\r\n\r\n".toByteArray())
                        out.write(value.toByteArray())
                        out.write("\r\n".toByteArray())
                    }

                    writeField("upload_preset", uploadPreset)
                    writeField("folder", subfolder)

                    out.write("--$boundary\r\n".toByteArray())
                    out.write("Content-Disposition: form-data; name=\"file\"; filename=\"capture.jpg\"\r\n".toByteArray())
                    out.write("Content-Type: image/jpeg\r\n\r\n".toByteArray())
                    out.write(bytes)
                    out.write("\r\n".toByteArray())
                    out.write("--$boundary--\r\n".toByteArray())
                }

                val code = connection.responseCode
                val stream = if (code in 200..299) connection.inputStream else connection.errorStream
                val body = stream?.bufferedReader()?.use { it.readText() } ?: ""

                if (code !in 200..299) {
                    error("Cloudinary upload failed ($code): $body")
                }

                val json = JSONObject(body)
                CloudinaryUpload(
                    imageUrl = json.getString("secure_url"),
                    publicId = json.getString("public_id"),
                    storagePath = "cloudinary:${json.getString("public_id")}",
                )
            }
        }
}

data class CloudinaryUpload(
    val imageUrl: String,
    val publicId: String,
    val storagePath: String,
)
