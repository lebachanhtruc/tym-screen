package ca.tymproduction.screen.model

import kotlinx.serialization.Serializable

@Serializable
data class RegisterRequest(
    val deviceUuid: String,
    val appVersion: String,
)

@Serializable
data class RegisterResponse(
    val pairingCode: String = "",
    val expiresAt: String = "",
    val status: String = "pending",
)

@Serializable
data class ClaimStatusResponse(
    val status: String = "unknown",
    val screenId: String? = null,
    val deviceToken: String? = null,
)

@Serializable
data class SyncManifestMedia(
    val id: String,
    val title: String,
    val mediaType: String, // "video" | "image"
    val mimeType: String,
    val url: String,
    val sha256: String,
    val fileSizeBytes: Long,
    val durationSec: Int,
)

@Serializable
data class SyncManifestPlaylistItem(
    val mediaId: String,
    val durationSec: Int,
    val sortOrder: Int,
)

@Serializable
data class SyncManifestPlaylist(
    val id: String,
    val name: String,
    val items: List<SyncManifestPlaylistItem> = emptyList(),
)

@Serializable
data class SyncManifestSchedule(
    val id: String,
    val name: String,
    val playlistId: String,
    val daysOfWeek: List<Int>, // ISO-8601: 1=Monday .. 7=Sunday
    val startTime: String,     // "HH:mm"
    val endTime: String,       // "HH:mm"
    val startDate: String? = null, // Optional inclusive "YYYY-MM-DD"
    val endDate: String? = null,   // Optional inclusive "YYYY-MM-DD"
    val priority: Int = 10,
    val enabled: Boolean = true,
)

@Serializable
data class FlashNoticeConfig(
    val enabled: Boolean = false,
    val title: String = "",
    val message: String? = null,
    val theme: String = "gold",   // "gold" | "urgent" | "emerald"
    val mode: String = "banner",  // "banner" | "fullscreen"
    val expiresAt: String? = null,
)

@Serializable
data class OverlayConfig(
    val qrEnabled: Boolean = false,
    val qrUrl: String? = null,
    val qrLabel: String? = null,
    val qrPosition: String? = "bottom-right", // "bottom-right" | "bottom-left" | "top-right"
    val tickerEnabled: Boolean = false,
    val tickerText: String? = null,
)

@Serializable
data class ActiveHoursWindow(
    val daysOfWeek: List<Int>, // ISO-8601: 1=Monday .. 7=Sunday
    val startTime: String,     // "HH:mm"
    val endTime: String,       // "HH:mm"
)

@Serializable
data class ActiveHoursConfig(
    val enabled: Boolean = false,
    val windows: List<ActiveHoursWindow> = emptyList(),
)

@Serializable
data class AppUpdateInfo(
    val versionName: String,
    val versionCode: Int,
    val apkUrl: String,
    val sha256: String? = null,
    val fileSizeBytes: Long? = null,
    val releaseNotes: String? = null,
    val promptRequestedAt: String? = null,
)

@Serializable
data class DeviceSyncManifest(
    val screenId: String,
    val screenName: String,
    val venueName: String,
    val timezone: String = "America/Toronto",
    val manifestVersion: Int = 1,
    val orientationDeg: Int = 0,
    val scaleMode: String = "fit",
    val muted: Boolean = false,
    val volumePct: Int = 100,
    val defaultPlaylistId: String? = null,
    val activeHours: ActiveHoursConfig? = null,
    val flashNotice: FlashNoticeConfig? = null,
    val overlayConfig: OverlayConfig? = null,
    val pixelShiftEnabled: Boolean = false,
    val dailyRestartHour: Int? = 4,
    val restartRequestedAt: String? = null,
    val screenshotRequestedAt: String? = null,
    val appUpdate: AppUpdateInfo? = null,
    val playlists: List<SyncManifestPlaylist> = emptyList(),
    val schedules: List<SyncManifestSchedule> = emptyList(),
    val media: List<SyncManifestMedia> = emptyList(),
    val serverTimeIso: String = "",
)

@Serializable
data class HeartbeatPayload(
    val playingMediaId: String? = null,
    val playingTitle: String? = null,
    val manifestVersion: Int? = null,
    val cacheFilesCount: Int? = null,
    val freeStorageMb: Int? = null,
    val isOfflineCacheReady: Boolean = true,
    val appVersion: String? = null,
    val otaReadyVersion: String? = null,
)
