package ca.tymproduction.screen.sync

import android.content.Context
import ca.tymproduction.screen.BuildConfig
import ca.tymproduction.screen.model.DeviceSyncManifest
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File
import java.util.UUID

class DevicePrefs(private val context: Context) {

    private val prefs = context.getSharedPreferences("tym_screen_prefs", Context.MODE_PRIVATE)
    private val json = Json { ignoreUnknownKeys = true }
    private val manifestFile = File(context.filesDir, "cached_manifest.json")

    fun getOrCreateDeviceUuid(): String {
        val existing = prefs.getString(KEY_DEVICE_UUID, null)
        if (!existing.isNullOrBlank()) return existing
        // Full 128-bit UUIDv4 prevents guessing/polling pending device claim endpoints
        val created = "tym-tv-${UUID.randomUUID()}"
        prefs.edit().putString(KEY_DEVICE_UUID, created).apply()
        return created
    }

    fun getServerBaseUrl(): String {
        return prefs.getString(KEY_SERVER_URL, BuildConfig.DEFAULT_SERVER_URL)
            ?.trimEnd('/')
            ?: BuildConfig.DEFAULT_SERVER_URL
    }

    fun setServerBaseUrl(url: String) {
        prefs.edit().putString(KEY_SERVER_URL, url.trim().trimEnd('/')).apply()
    }

    fun getDeviceToken(): String? = prefs.getString(KEY_DEVICE_TOKEN, null)

    fun setDeviceToken(token: String?) {
        prefs.edit().putString(KEY_DEVICE_TOKEN, token).apply()
    }

    fun getLastEtag(): String? = prefs.getString(KEY_LAST_ETAG, null)

    fun setLastEtag(etag: String?) {
        prefs.edit().putString(KEY_LAST_ETAG, etag).apply()
    }

    fun getLastPromptedOtaAt(): String? = prefs.getString(KEY_LAST_PROMPTED_OTA_AT, null)

    fun setLastPromptedOtaAt(timestampIso: String?) {
        prefs.edit().putString(KEY_LAST_PROMPTED_OTA_AT, timestampIso).apply()
    }

    fun getLastScreenshotReqAt(): String? = prefs.getString(KEY_LAST_SCREENSHOT_REQ_AT, null)

    fun setLastScreenshotReqAt(timestampIso: String?) {
        prefs.edit().putString(KEY_LAST_SCREENSHOT_REQ_AT, timestampIso).apply()
    }

    fun getLastRestartReqAt(): String? = prefs.getString(KEY_LAST_RESTART_REQ_AT, null)

    fun setLastRestartReqAt(timestampIso: String?) {
        prefs.edit().putString(KEY_LAST_RESTART_REQ_AT, timestampIso).apply()
    }

    fun getLastDailyRefreshDate(): String? = prefs.getString(KEY_LAST_DAILY_REFRESH_DATE, null)

    fun setLastDailyRefreshDate(yyyyMmDd: String?) {
        prefs.edit().putString(KEY_LAST_DAILY_REFRESH_DATE, yyyyMmDd).apply()
    }

    fun saveManifest(manifest: DeviceSyncManifest) {
        val tmp = File(context.filesDir, "cached_manifest.json.tmp")
        tmp.writeText(json.encodeToString(manifest))
        if (manifestFile.exists()) manifestFile.delete()
        tmp.renameTo(manifestFile)
    }

    fun loadCachedManifest(): DeviceSyncManifest? {
        if (!manifestFile.exists()) return null
        return runCatching {
            json.decodeFromString<DeviceSyncManifest>(manifestFile.readText())
        }.getOrNull()
    }

    fun resetPairing() {
        prefs.edit()
            .remove(KEY_DEVICE_TOKEN)
            .remove(KEY_LAST_ETAG)
            .apply()
        if (manifestFile.exists()) manifestFile.delete()
    }

    companion object {
        private const val KEY_DEVICE_UUID = "device_uuid"
        private const val KEY_SERVER_URL = "server_base_url"
        private const val KEY_DEVICE_TOKEN = "device_token"
        private const val KEY_LAST_ETAG = "last_etag"
        private const val KEY_LAST_PROMPTED_OTA_AT = "last_prompted_ota_at"
        private const val KEY_LAST_SCREENSHOT_REQ_AT = "last_screenshot_req_at"
        private const val KEY_LAST_RESTART_REQ_AT = "last_restart_req_at"
        private const val KEY_LAST_DAILY_REFRESH_DATE = "last_daily_refresh_date"
    }
}
