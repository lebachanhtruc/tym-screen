package ca.tymproduction.screen

import android.app.AlertDialog
import android.os.Bundle
import android.text.InputType
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import ca.tymproduction.screen.model.DeviceSyncManifest
import ca.tymproduction.screen.model.HeartbeatPayload
import ca.tymproduction.screen.player.RotatedTexturePlayerView
import ca.tymproduction.screen.sync.ApiClient
import ca.tymproduction.screen.sync.DevicePrefs
import ca.tymproduction.screen.sync.OfflineCacheManager
import ca.tymproduction.screen.sync.ScheduleResolver
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

class MainActivity : AppCompatActivity() {

    private lateinit var playerView: RotatedTexturePlayerView
    private lateinit var pairingOverlay: LinearLayout
    private lateinit var blackoutOverlay: View
    private lateinit var txtPairingCode: TextView
    private lateinit var txtStatus: TextView
    private lateinit var txtServerHint: TextView
    private lateinit var txtHudBadge: TextView

    private lateinit var prefs: DevicePrefs
    private lateinit var apiClient: ApiClient
    private lateinit var cacheManager: OfflineCacheManager

    private var currentManifest: DeviceSyncManifest? = null
    private var activePlaylistId: String? = null
    private var currentlyPlaying: RotatedTexturePlayerView.PlayableEntry? = null
    private var isBlackoutMode: Boolean = false
    private var loopJob: Job? = null
    private var scheduleTickJob: Job? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_main)
        enableImmersiveFullscreen()

        playerView = findViewById(R.id.playerView)
        pairingOverlay = findViewById(R.id.pairingOverlay)
        blackoutOverlay = findViewById(R.id.blackoutOverlay)
        txtPairingCode = findViewById(R.id.txtPairingCode)
        txtStatus = findViewById(R.id.txtStatus)
        txtServerHint = findViewById(R.id.txtServerHint)
        txtHudBadge = findViewById(R.id.txtHudBadge)

        prefs = DevicePrefs(this)
        apiClient = ApiClient()
        cacheManager = OfflineCacheManager(File(filesDir, "media_cache"), apiClient.httpClient)

        playerView.onNowPlayingChanged = { entry ->
            currentlyPlaying = entry
        }

        // Clicking overlay opens server settings (handy on touchscreens / Fire TV mouse mode)
        pairingOverlay.setOnLongClickListener {
            showServerConfigDialog()
            true
        }
        blackoutOverlay.setOnLongClickListener {
            showServerConfigDialog()
            true
        }

        updateServerHint()

        // 1. Offline-First Cold Boot: immediately start cached playback even with ZERO Wi-Fi!
        val cached = prefs.loadCachedManifest()
        if (cached != null && !prefs.getDeviceToken().isNullOrBlank()) {
            currentManifest = cached
            applyManifestToPlayer(cached, showOfflineHud = true)
        }

        // 2. Start background sync + pairing coordinator and local 30s dayparting clock
        startSyncLoop()
        startScheduleTickLoop()
    }

    override fun onResume() {
        super.onResume()
        enableImmersiveFullscreen()
        playerView.resumePlayback()
    }

    override fun onPause() {
        super.onPause()
        playerView.pausePlayback()
    }

    override fun onDestroy() {
        loopJob?.cancel()
        scheduleTickJob?.cancel()
        playerView.releasePlayer()
        super.onDestroy()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_MENU || keyCode == KeyEvent.KEYCODE_INFO) {
            showServerConfigDialog()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    override fun onKeyLongPress(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER || keyCode == KeyEvent.KEYCODE_ENTER) {
            showServerConfigDialog()
            return true
        }
        return super.onKeyLongPress(keyCode, event)
    }

    private fun enableImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    private fun updateServerHint() {
        txtServerHint.text =
            "Máy chủ: ${prefs.getServerBaseUrl()}\nNhấn phím MENU trên remote để đổi địa chỉ máy chủ"
    }

    private fun startSyncLoop() {
        loopJob?.cancel()
        loopJob = lifecycleScope.launch {
            while (isActive) {
                val token = prefs.getDeviceToken()
                if (token.isNullOrBlank()) {
                    runPairingCycle()
                } else {
                    runPairedSyncCycle(token)
                    delay(60_000L) // Sync + heartbeat every 60s
                }
            }
        }
    }

    private fun startScheduleTickLoop() {
        scheduleTickJob?.cancel()
        scheduleTickJob = lifecycleScope.launch {
            while (isActive) {
                delay(15_000L) // Evaluate offline Active Hours & Dayparting schedule every 15s
                currentManifest?.let { manifest ->
                    evaluateAndPlayActivePlaylist(manifest)
                }
            }
        }
    }

    private suspend fun runPairingCycle() {
        val baseUrl = prefs.getServerBaseUrl()
        val deviceUuid = prefs.getOrCreateDeviceUuid()

        withContext(Dispatchers.Main) {
            pairingOverlay.visibility = View.VISIBLE
            txtStatus.text = "Đang xin mã ghép từ $baseUrl..."
        }

        val reg = withContext(Dispatchers.IO) {
            apiClient.registerDevice(baseUrl, deviceUuid, BuildConfig.VERSION_NAME)
        }

        if (reg == null) {
            withContext(Dispatchers.Main) {
                txtPairingCode.text = "OFFLINE"
                txtStatus.text = "Không kết nối được máy chủ. Đang thử lại sau 8 giây..."
            }
            delay(8_000L)
            return
        }

        if (reg.status == "pending" && reg.pairingCode.isNotBlank()) {
            withContext(Dispatchers.Main) {
                txtPairingCode.text = reg.pairingCode
                txtStatus.text = "Mở TYM Screen Studio trên điện thoại/máy tính → Bấm 'Ghép TV Mới' và nhập mã trên"
            }
        }

        // Poll every 4 seconds for up to 10 minutes before refreshing code
        repeat(150) {
            delay(4_000L)
            val claim = withContext(Dispatchers.IO) {
                apiClient.pollClaimStatus(baseUrl, deviceUuid)
            }
            if (claim != null && claim.status == "paired" && !claim.deviceToken.isNullOrBlank()) {
                prefs.setDeviceToken(claim.deviceToken)
                prefs.setLastEtag(null)
                withContext(Dispatchers.Main) {
                    txtStatus.text = "Ghép TV thành công! Đang tải video về bộ nhớ offline..."
                }
                return
            }
        }
    }

    private suspend fun runPairedSyncCycle(token: String) {
        val baseUrl = prefs.getServerBaseUrl()
        val result = withContext(Dispatchers.IO) {
            apiClient.fetchSyncManifest(baseUrl, token, prefs.getLastEtag())
        }

        when (result) {
            is ApiClient.SyncResult.Updated -> {
                val manifest = result.manifest
                showTransientHud("Đang đồng bộ v${manifest.manifestVersion} (${manifest.media.size} file)...")
                withContext(Dispatchers.IO) {
                    cacheManager.syncMediaAssets(manifest.media)
                }
                prefs.saveManifest(manifest)
                prefs.setLastEtag(result.etag)
                currentManifest = manifest
                withContext(Dispatchers.Main) {
                    applyManifestToPlayer(manifest, showOfflineHud = false)
                }
                showTransientHud("Đã đồng bộ v${manifest.manifestVersion} · Sẵn sàng Offline")
            }

            is ApiClient.SyncResult.NotModified -> {
                // Ensure any missing media files from current manifest are cached
                val cached = currentManifest
                if (cached != null) {
                    withContext(Dispatchers.IO) {
                        cacheManager.syncMediaAssets(cached.media)
                    }
                    withContext(Dispatchers.Main) {
                        applyManifestToPlayer(cached, showOfflineHud = false)
                    }
                }
            }

            is ApiClient.SyncResult.Unauthorized -> {
                prefs.resetPairing()
                currentManifest = null
                activePlaylistId = null
                withContext(Dispatchers.Main) {
                    playerView.setPlaylist(emptyList())
                    pairingOverlay.visibility = View.VISIBLE
                }
                return
            }

            is ApiClient.SyncResult.NetworkError -> {
                // Offline-First: keep playing cached files smoothly without interruption!
                if (currentManifest != null) {
                    showTransientHud("Chế độ Offline Cache (không có Wi-Fi)")
                }
            }
        }

        // Send lightweight heartbeat telemetry
        val hb = HeartbeatPayload(
            playingMediaId = if (isBlackoutMode) null else currentlyPlaying?.mediaId,
            playingTitle = if (isBlackoutMode) {
                "🌙 Ngủ màn hình đen (Ngoài giờ hoạt động)"
            } else {
                currentlyPlaying?.title
            },
            manifestVersion = currentManifest?.manifestVersion,
            cacheFilesCount = cacheManager.countCachedFiles(),
            freeStorageMb = cacheManager.getFreeStorageMb(),
            isOfflineCacheReady = cacheManager.countCachedFiles() > 0,
            appVersion = BuildConfig.VERSION_NAME,
        )
        withContext(Dispatchers.IO) {
            apiClient.sendHeartbeat(baseUrl, token, hb)
        }
    }

    private fun applyManifestToPlayer(manifest: DeviceSyncManifest, showOfflineHud: Boolean) {
        playerView.applyConfig(manifest.orientationDeg, manifest.muted)
        evaluateAndPlayActivePlaylist(manifest)
        if (showOfflineHud) {
            showTransientHud("TYM Screen · Khởi chạy từ Offline Cache (v${manifest.manifestVersion})")
        }
    }

    private fun setWindowBrightness(brightness: Float) {
        val lp = window.attributes
        if (lp.screenBrightness != brightness) {
            lp.screenBrightness = brightness
            window.attributes = lp
        }
    }

    private fun evaluateAndPlayActivePlaylist(manifest: DeviceSyncManifest) {
        // 1. Check Active Hours / Blackout Sleep Mode first (offline-safe)
        val awake = ScheduleResolver.isWithinActiveHours(
            activeHours = manifest.activeHours,
            timezone = manifest.timezone,
        )
        if (!awake) {
            if (!isBlackoutMode) {
                isBlackoutMode = true
                activePlaylistId = null
                currentlyPlaying = null
                playerView.enterBlackoutSleep()
                pairingOverlay.visibility = View.GONE
                txtHudBadge.visibility = View.GONE
                blackoutOverlay.visibility = View.VISIBLE
                setWindowBrightness(0.01f)
            }
            return
        }

        if (isBlackoutMode) {
            isBlackoutMode = false
            blackoutOverlay.visibility = View.GONE
            setWindowBrightness(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE)
        }

        val resolved = ScheduleResolver.resolveActivePlaylist(
            schedules = manifest.schedules,
            defaultPlaylistId = manifest.defaultPlaylistId,
            timezone = manifest.timezone,
        )

        val targetPlaylist = manifest.playlists.find { it.id == resolved.playlistId }
        if (targetPlaylist == null || targetPlaylist.items.isEmpty()) {
            pairingOverlay.visibility = View.VISIBLE
            txtPairingCode.text = manifest.screenName
            txtStatus.text = "Đã kết nối (${manifest.venueName}) — Chưa có video trong Playlist."
            playerView.setPlaylist(emptyList())
            activePlaylistId = null
            return
        }

        val mediaMap = manifest.media.associateBy { it.id }
        val entries = targetPlaylist.items
            .sortedBy { it.sortOrder }
            .mapNotNull { item ->
                val media = mediaMap[item.mediaId] ?: return@mapNotNull null
                val localFile = cacheManager.getVerifiedCachedFile(media) ?: return@mapNotNull null
                RotatedTexturePlayerView.PlayableEntry(
                    mediaId = media.id,
                    title = media.title,
                    mediaType = media.mediaType,
                    localFile = localFile,
                    durationSec = item.durationSec,
                )
            }

        if (entries.isEmpty()) {
            pairingOverlay.visibility = View.VISIBLE
            txtPairingCode.text = manifest.screenName
            txtStatus.text = "Đang tải ${targetPlaylist.items.size} file video vào bộ nhớ TV..."
            return
        }

        pairingOverlay.visibility = View.GONE
        if (activePlaylistId != targetPlaylist.id || currentlyPlaying == null) {
            activePlaylistId = targetPlaylist.id
        }
        playerView.setPlaylist(entries)
    }

    private fun showTransientHud(message: String) {
        runOnUiThread {
            if (isBlackoutMode) return@runOnUiThread
            txtHudBadge.text = message
            txtHudBadge.visibility = View.VISIBLE
            txtHudBadge.removeCallbacks(hideHudRunnable)
            txtHudBadge.postDelayed(hideHudRunnable, 6_000L)
        }
    }

    private val hideHudRunnable = Runnable {
        txtHudBadge.visibility = View.GONE
    }

    private fun showServerConfigDialog() {
        val input = EditText(this).apply {
            inputType = InputType.TYPE_TEXT_VARIATION_URI
            setText(prefs.getServerBaseUrl())
            hint = "https://tym-screen.vercel.app hoặc http://192.168.1.x:3050"
        }

        AlertDialog.Builder(this)
            .setTitle("Cấu hình TYM Screen")
            .setMessage("Nhập địa chỉ máy chủ TYM Screen Studio (Cloud Vercel hoặc LAN nội bộ):")
            .setView(input)
            .setPositiveButton("Lưu & Đồng bộ") { _, _ ->
                val newUrl = input.text.toString().trim()
                if (newUrl.startsWith("http://") || newUrl.startsWith("https://")) {
                    prefs.setServerBaseUrl(newUrl)
                    prefs.setLastEtag(null)
                    updateServerHint()
                    startSyncLoop()
                }
            }
            .setNeutralButton("Ghép lại TV (Reset)") { _, _ ->
                prefs.resetPairing()
                currentManifest = null
                activePlaylistId = null
                playerView.setPlaylist(emptyList())
                startSyncLoop()
            }
            .setNegativeButton("Đóng", null)
            .show()
    }
}
