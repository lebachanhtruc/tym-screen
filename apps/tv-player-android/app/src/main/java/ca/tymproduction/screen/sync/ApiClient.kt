package ca.tymproduction.screen.sync

import ca.tymproduction.screen.model.ClaimStatusResponse
import ca.tymproduction.screen.model.DeviceSyncManifest
import ca.tymproduction.screen.model.HeartbeatPayload
import ca.tymproduction.screen.model.RegisterRequest
import ca.tymproduction.screen.model.RegisterResponse
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class ApiClient {

    val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    private val json = Json { ignoreUnknownKeys = true }
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    sealed class SyncResult {
        data class Updated(val manifest: DeviceSyncManifest, val etag: String?) : SyncResult()
        data object NotModified : SyncResult()
        data object Unauthorized : SyncResult()
        data class NetworkError(val message: String) : SyncResult()
    }

    fun registerDevice(baseUrl: String, deviceUuid: String, appVersion: String): RegisterResponse? {
        val payload = json.encodeToString(RegisterRequest(deviceUuid, appVersion))
        val req = Request.Builder()
            .url("$baseUrl/api/devices/register")
            .post(payload.toRequestBody(jsonMediaType))
            .build()
        return runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use null
                val body = resp.body?.string() ?: return@use null
                json.decodeFromString<RegisterResponse>(body)
            }
        }.getOrNull()
    }

    fun pollClaimStatus(baseUrl: String, deviceUuid: String): ClaimStatusResponse? {
        val encoded = URLEncoder.encode(deviceUuid, "UTF-8")
        val req = Request.Builder()
            .url("$baseUrl/api/devices/claim-status?deviceUuid=$encoded")
            .get()
            .build()
        return runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use null
                val body = resp.body?.string() ?: return@use null
                json.decodeFromString<ClaimStatusResponse>(body)
            }
        }.getOrNull()
    }

    fun fetchSyncManifest(baseUrl: String, deviceToken: String, lastEtag: String?): SyncResult {
        val builder = Request.Builder()
            .url("$baseUrl/api/devices/sync")
            .header("X-Device-Token", deviceToken)
            .get()
        if (!lastEtag.isNullOrBlank()) {
            builder.header("If-None-Match", lastEtag)
        }
        return try {
            httpClient.newCall(builder.build()).execute().use { resp ->
                when (resp.code) {
                    304 -> SyncResult.NotModified
                    401 -> SyncResult.Unauthorized
                    in 200..299 -> {
                        val body = resp.body?.string()
                            ?: return SyncResult.NetworkError("Empty manifest body")
                        val manifest = json.decodeFromString<DeviceSyncManifest>(body)
                        SyncResult.Updated(manifest, resp.header("ETag"))
                    }
                    else -> SyncResult.NetworkError("HTTP ${resp.code}")
                }
            }
        } catch (e: Exception) {
            SyncResult.NetworkError(e.message ?: "Offline")
        }
    }

    fun sendHeartbeat(baseUrl: String, deviceToken: String, payload: HeartbeatPayload): Boolean {
        val bodyStr = json.encodeToString(payload)
        val req = Request.Builder()
            .url("$baseUrl/api/devices/heartbeat")
            .header("X-Device-Token", deviceToken)
            .post(bodyStr.toRequestBody(jsonMediaType))
            .build()
        return runCatching {
            httpClient.newCall(req).execute().use { it.isSuccessful }
        }.getOrDefault(false)
    }

    fun uploadScreenshot(baseUrl: String, deviceToken: String, jpegBytes: ByteArray): Boolean {
        val jpegMediaType = "image/jpeg".toMediaType()
        val req = Request.Builder()
            .url("$baseUrl/api/devices/screenshot")
            .header("X-Device-Token", deviceToken)
            .post(jpegBytes.toRequestBody(jpegMediaType))
            .build()
        return runCatching {
            httpClient.newCall(req).execute().use { it.isSuccessful }
        }.getOrDefault(false)
    }
}
