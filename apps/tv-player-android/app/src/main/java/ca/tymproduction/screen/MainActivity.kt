package ca.tymproduction.screen

import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import ca.tymproduction.screen.model.AppUpdateInfo
import ca.tymproduction.screen.model.DeviceSyncManifest
import ca.tymproduction.screen.model.HeartbeatPayload
import ca.tymproduction.screen.player.QrCodeGenerator
import ca.tymproduction.screen.player.RotatedTexturePlayerView
import ca.tymproduction.screen.sync.ApiClient
import ca.tymproduction.screen.sync.DevicePrefs
import ca.tymproduction.screen.sync.OfflineCacheManager
import ca.tymproduction.screen.sync.OtaUpdateManager
import ca.tymproduction.screen.sync.ScheduleResolver
import java.time.Instant
import java.time.ZoneId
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
    private lateinit var qrOverlayCard: LinearLayout
    private lateinit var imgQrCode: ImageView
    private lateinit var txtQrLabel: TextView
    private lateinit var tickerContainer: LinearLayout
    private lateinit var txtTicker: TextView
    private lateinit var flashNoticeOverlay: LinearLayout
    private lateinit var txtFlashTitle: TextView
    private lateinit var txtFlashMessage: TextView
    private lateinit var imgPairingQr: ImageView

    private lateinit var prefs: DevicePrefs
    private lateinit var apiClient: ApiClient
    private lateinit var cacheManager: OfflineCacheManager
    private lateinit var otaManager: OtaUpdateManager

    private var currentManifest: DeviceSyncManifest? = null
    private var activePlaylistId: String? = null
    private var currentlyPlaying: RotatedTexturePlayerView.PlayableEntry? = null
    private var isBlackoutMode: Boolean = false
    private var lastRenderedQrUrl: String? = null
    private var readyOtaVersion: String? = null
    private var pendingInstallApk: File? = null
    private var pendingInstallUpdate: AppUpdateInfo? = null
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
        qrOverlayCard = findViewById(R.id.qrOverlayCard)
        imgQrCode = findViewById(R.id.imgQrCode)
        txtQrLabel = findViewById(R.id.txtQrLabel)
        tickerContainer = findViewById(R.id.tickerContainer)
        txtTicker = findViewById(R.id.txtTicker)
        flashNoticeOverlay = findViewById(R.id.flashNoticeOverlay)
        txtFlashTitle = findViewById(R.id.txtFlashTitle)
        txtFlashMessage = findViewById(R.id.txtFlashMessage)
        imgPairingQr = findViewById(R.id.imgPairingQr)

        prefs = DevicePrefs(this)
        QrCodeGenerator.generateBitmap(prefs.getServerBaseUrl(), 220)?.let {
            imgPairingQr.setImageBitmap(it)
        }
        apiClient = ApiClient()
        cacheManager = OfflineCacheManager(File(filesDir, "media_cache"), apiClient.httpClient)
        otaManager = OtaUpdateManager(File(filesDir, "ota_updates"), apiClient.httpClient)
        lifecycleScope.launch(Dispatchers.IO) {
            otaManager.cleanupObsoleteApks(BuildConfig.VERSION_CODE)
        }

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

        // If user just returned from Settings after granting "Install Unknown Apps", resume install immediately
        val apk = pendingInstallApk
        val upd = pendingInstallUpdate
        if (apk != null && upd != null && canInstallPackages()) {
            pendingInstallApk = null
            pendingInstallUpdate = null
            startApkInstallIntent(apk, upd)
        }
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
                delay(15_000L) // Evaluate offline Active Hours, Dayparting, Pixel Shift & Watchdog every 15s
                currentManifest?.let { manifest ->
                    evaluateAndPlayActivePlaylist(manifest)
                    applyPixelShift(manifest)
                    checkDailyAutoRefreshWatchdog(manifest)
                }
            }
        }
    }

    private fun applyPixelShift(manifest: DeviceSyncManifest) {
        if (!manifest.pixelShiftEnabled || isBlackoutMode) {
            playerView.setPixelShift(0f, 0f)
            return
        }
        val orbit = arrayOf(
            0f to 0f,
            3f to 0f,
            3f to 3f,
            0f to 3f,
            -3f to 3f,
            -3f to 0f,
            -3f to -3f,
            0f to -3f,
        )
        val step = ((System.currentTimeMillis() / 600_000L) % orbit.size).toInt()
        val (dx, dy) = orbit[step]
        playerView.setPixelShift(dx, dy)
    }

    private fun checkDailyAutoRefreshWatchdog(manifest: DeviceSyncManifest) {
        val targetHour = manifest.dailyRestartHour ?: return
        if (targetHour !in 0..23) return
        val zone = runCatching { ZoneId.of(manifest.timezone.ifBlank { "America/Toronto" }) }
            .getOrElse { ZoneId.of("America/Toronto") }
        val local = Instant.now().atZone(zone)
        val todayIso = local.toLocalDate().toString()
        if (local.hour == targetHour && local.minute in 0..4 && prefs.getLastDailyRefreshDate() != todayIso) {
            prefs.setLastDailyRefreshDate(todayIso)
            playerView.softResetPlayer()
            recreate()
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

        // Silently pre-download newer APK in background & honor remote 1-click update prompt
        handleAppUpdate(currentManifest?.appUpdate, forcePrompt = false)

        // Honor remote live screenshot capture request (once per requested timestamp)
        handleScreenshotRequest(baseUrl, token, currentManifest)

        // Honor remote app restart / decoder refresh command (once per requested timestamp)
        val restartReq = currentManifest?.restartRequestedAt?.trim()
        if (!restartReq.isNullOrEmpty() && restartReq != prefs.getLastRestartReqAt()) {
            prefs.setLastRestartReqAt(restartReq)
            withContext(Dispatchers.Main) {
                showTransientHud("Đang khởi động lại bộ phát TYM Screen...")
                playerView.softResetPlayer()
                recreate()
            }
            return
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
            otaReadyVersion = readyOtaVersion,
        )
        withContext(Dispatchers.IO) {
            apiClient.sendHeartbeat(baseUrl, token, hb)
        }
    }

    private suspend fun handleAppUpdate(update: AppUpdateInfo?, forcePrompt: Boolean) {
        if (!otaManager.isUpdateAvailable(BuildConfig.VERSION_CODE, update)) {
            readyOtaVersion = null
            return
        }
        val targetUpdate = update!!
        val verifiedApk = withContext(Dispatchers.IO) {
            otaManager.ensureDownloaded(targetUpdate)
        } ?: return

        readyOtaVersion = targetUpdate.versionName

        val shouldPrompt = forcePrompt || otaManager.shouldPromptNow(
            currentVersionCode = BuildConfig.VERSION_CODE,
            update = targetUpdate,
            lastPromptedAt = prefs.getLastPromptedOtaAt(),
        )
        if (shouldPrompt) {
            if (!targetUpdate.promptRequestedAt.isNullOrBlank()) {
                prefs.setLastPromptedOtaAt(targetUpdate.promptRequestedAt)
            }
            withContext(Dispatchers.Main) {
                launchApkInstaller(verifiedApk, targetUpdate)
            }
        }
    }

    private fun canInstallPackages(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    private fun launchApkInstaller(apkFile: File, update: AppUpdateInfo) {
        if (isFinishing || isDestroyed) return
        if (isBlackoutMode) {
            setWindowBrightness(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE)
        }

        if (!canInstallPackages()) {
            pendingInstallApk = apkFile
            pendingInstallUpdate = update
            AlertDialog.Builder(this)
                .setTitle("Cấp quyền tự cập nhật TYM Screen")
                .setMessage(
                    "Đã tải sẵn bản mới v${update.versionName}.\n\n" +
                        "Chỉ cần bật quyền \"Install unknown apps\" cho TYM Screen 1 lần duy nhất — " +
                        "từ lần sau bấm OK là cập nhật ngay!"
                )
                .setPositiveButton("Mở cài đặt quyền") { _, _ ->
                    openUnknownAppSourcesSettings()
                }
                .setNegativeButton("Để sau") { _, _ ->
                    pendingInstallApk = null
                    pendingInstallUpdate = null
                }
                .show()
            return
        }

        startApkInstallIntent(apkFile, update)
    }

    private fun openUnknownAppSourcesSettings() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:$packageName")
                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivity(intent)
                return
            }
        } catch (_: Exception) {
            // Fallback for Fire OS variants that do not route direct package intent
        }
        try {
            startActivity(
                Intent(Settings.ACTION_SECURITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
        } catch (_: Exception) {
            showTransientHud("Vào Settings → Device & Software → Developer Options → Install Unknown Apps → Bật TYM Screen")
        }
    }

    private fun startApkInstallIntent(apkFile: File, update: AppUpdateInfo) {
        try {
            val apkUri = FileProvider.getUriForFile(
                this,
                "${packageName}.fileprovider",
                apkFile
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            showTransientHud("Mở trình cập nhật TYM Screen v${update.versionName}...")
            startActivity(intent)
        } catch (_: Exception) {
            showTransientHud("Không mở được bộ cài v${update.versionName} — kiểm tra quyền Install Unknown Apps")
        }
    }

    private suspend fun handleScreenshotRequest(
        baseUrl: String,
        token: String,
        manifest: DeviceSyncManifest?,
    ) {
        val reqAt = manifest?.screenshotRequestedAt?.trim()
        if (reqAt.isNullOrEmpty() || reqAt == prefs.getLastScreenshotReqAt()) return
        prefs.setLastScreenshotReqAt(reqAt)

        val jpeg = withContext(Dispatchers.Main) {
            playerView.captureFrameJpeg(
                isBlackout = isBlackoutMode,
                screenName = manifest.screenName,
            )
        } ?: return

        withContext(Dispatchers.IO) {
            apiClient.uploadScreenshot(baseUrl, token, jpeg)
        }
    }

    private fun applyManifestToPlayer(manifest: DeviceSyncManifest, showOfflineHud: Boolean) {
        playerView.applyConfig(
            orientationDeg = manifest.orientationDeg,
            muted = manifest.muted,
            scaleMode = manifest.scaleMode,
            volumePct = manifest.volumePct,
        )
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
                qrOverlayCard.visibility = View.GONE
                tickerContainer.visibility = View.GONE
                flashNoticeOverlay.visibility = View.GONE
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

        // Apply live Flash Notice, Corner QR Code, and Scrolling Ticker overlays
        applyMarketingOverlays(manifest)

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

    private fun applyMarketingOverlays(manifest: DeviceSyncManifest) {
        // 1. Instant Flash Notice / Emergency Override (auto-dismisses offline if expired)
        val fn = manifest.flashNotice
        val flashExpired = fn?.expiresAt?.let { iso ->
            runCatching { Instant.parse(iso).isBefore(Instant.now()) }.getOrDefault(false)
        } ?: false

        if (fn != null && fn.enabled && fn.title.isNotBlank() && !flashExpired) {
            txtFlashTitle.text = fn.title.trim()
            val msg = fn.message?.trim()
            if (!msg.isNullOrEmpty()) {
                txtFlashMessage.text = msg
                txtFlashMessage.visibility = View.VISIBLE
            } else {
                txtFlashMessage.visibility = View.GONE
            }
            val bgRes = when (fn.theme) {
                "urgent" -> R.drawable.bg_flash_urgent
                "emerald" -> R.drawable.bg_flash_emerald
                else -> R.drawable.bg_flash_gold
            }
            val titleColor = when (fn.theme) {
                "urgent", "emerald" -> Color.WHITE
                else -> Color.parseColor("#F5DFAC")
            }
            flashNoticeOverlay.setBackgroundResource(bgRes)
            txtFlashTitle.setTextColor(titleColor)

            val dp = resources.displayMetrics.density
            val safeMargin = (28 * dp).toInt()
            val lp = flashNoticeOverlay.layoutParams as FrameLayout.LayoutParams
            lp.height = if (fn.mode == "fullscreen") {
                FrameLayout.LayoutParams.MATCH_PARENT
            } else {
                FrameLayout.LayoutParams.WRAP_CONTENT
            }
            lp.gravity = if (fn.mode == "fullscreen") Gravity.CENTER else Gravity.TOP
            lp.setMargins(safeMargin, safeMargin, safeMargin, safeMargin)
            flashNoticeOverlay.layoutParams = lp

            if (flashNoticeOverlay.visibility != View.VISIBLE) {
                flashNoticeOverlay.alpha = 0f
                flashNoticeOverlay.translationY = -18f * dp
                flashNoticeOverlay.visibility = View.VISIBLE
                flashNoticeOverlay.animate()
                    .alpha(1f)
                    .translationY(0f)
                    .setDuration(320L)
                    .start()
            }
        } else {
            flashNoticeOverlay.animate().cancel()
            flashNoticeOverlay.visibility = View.GONE
        }

        // 2. Scrolling Bottom Ticker
        val ov = manifest.overlayConfig
        val tickerOn = ov != null && ov.tickerEnabled && !ov.tickerText.isNullOrBlank()
        if (tickerOn) {
            val cleanText = ov!!.tickerText!!.trim()
            val repeated = "$cleanText     ✦     $cleanText     ✦     $cleanText"
            if (txtTicker.text.toString() != repeated) {
                txtTicker.text = repeated
            }
            tickerContainer.visibility = View.VISIBLE
            txtTicker.isSelected = true
        } else {
            tickerContainer.visibility = View.GONE
        }

        // 3. Offline Corner QR Code Card (5% Overscan safe zone + lifted above Ticker)
        val qrOn = ov != null && ov.qrEnabled && !ov.qrUrl.isNullOrBlank()
        if (qrOn) {
            val url = ov!!.qrUrl!!.trim()
            if (lastRenderedQrUrl != url) {
                val bmp = QrCodeGenerator.generateBitmap(url, 280)
                if (bmp != null) {
                    imgQrCode.setImageBitmap(bmp)
                    lastRenderedQrUrl = url
                }
            }
            val label = ov.qrLabel?.trim()
            if (!label.isNullOrEmpty()) {
                txtQrLabel.text = label
                txtQrLabel.visibility = View.VISIBLE
            } else {
                txtQrLabel.visibility = View.GONE
            }
            val qrLp = qrOverlayCard.layoutParams as FrameLayout.LayoutParams
            val dp = resources.displayMetrics.density
            qrLp.gravity = when (ov.qrPosition) {
                "top-right" -> Gravity.TOP or Gravity.END
                "bottom-left" -> Gravity.BOTTOM or Gravity.START
                else -> Gravity.BOTTOM or Gravity.END
            }
            val sideMarginDp = 32
            val bottomMarginDp = if (tickerOn && ov.qrPosition != "top-right") 88 else 32
            qrLp.setMargins(
                (sideMarginDp * dp).toInt(),
                (sideMarginDp * dp).toInt(),
                (sideMarginDp * dp).toInt(),
                (bottomMarginDp * dp).toInt(),
            )
            qrOverlayCard.layoutParams = qrLp
            if (qrOverlayCard.visibility != View.VISIBLE) {
                qrOverlayCard.alpha = 0f
                qrOverlayCard.visibility = View.VISIBLE
                qrOverlayCard.animate().alpha(1f).setDuration(280L).start()
            }
        } else {
            qrOverlayCard.animate().cancel()
            qrOverlayCard.visibility = View.GONE
        }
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
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (20 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad / 2, pad, 0)
        }

        val input = EditText(this).apply {
            inputType = InputType.TYPE_TEXT_VARIATION_URI
            setText(prefs.getServerBaseUrl())
            hint = "https://tym-screen.vercel.app hoặc http://192.168.1.x:3050"
        }
        container.addView(input)

        val updateInfo = currentManifest?.appUpdate
        val hasUpdate = otaManager.isUpdateAvailable(BuildConfig.VERSION_CODE, updateInfo)
        val versionLine = if (hasUpdate && updateInfo != null) {
            "Phiên bản hiện tại: v${BuildConfig.VERSION_NAME} → Có bản mới v${updateInfo.versionName}"
        } else {
            "Phiên bản hiện tại: v${BuildConfig.VERSION_NAME} (Mới nhất · OTA đã bật)"
        }

        var dialog: AlertDialog? = null
        if (hasUpdate && updateInfo != null) {
            val btnUpdate = Button(this).apply {
                text = "⬇ Cập nhật ngay lên v${updateInfo.versionName}"
                setOnClickListener {
                    dialog?.dismiss()
                    showTransientHud("Đang kiểm tra bộ cài v${updateInfo.versionName}...")
                    lifecycleScope.launch {
                        handleAppUpdate(updateInfo, forcePrompt = true)
                    }
                }
            }
            container.addView(btnUpdate)
        }

        dialog = AlertDialog.Builder(this)
            .setTitle("Cấu hình TYM Screen")
            .setMessage("$versionLine\n\nĐịa chỉ máy chủ TYM Screen Studio:")
            .setView(container)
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
