package ca.tymproduction.screen.player

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.SurfaceTexture
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.AttributeSet
import android.view.Gravity
import android.view.PixelCopy
import android.view.Surface
import android.view.SurfaceView
import android.view.TextureView
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.exoplayer.ExoPlayer
import coil.load
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.ByteArrayOutputStream
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.coroutines.resume
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Pure geometry and surface-selection rules for TYM Screen video rendering.
 * Kept Android-free so every branch is covered by fast JVM unit tests.
 */
object VideoRenderLayout {

    data class Bounds(val width: Int, val height: Int)

    fun normalizeOrientationDeg(orientationDeg: Int): Int {
        return when (orientationDeg) {
            90, 180, 270 -> orientationDeg
            else -> 0
        }
    }

    /**
     * Use hardware SurfaceView (HWC video overlay + native 4K + TV PQ Engine) whenever no
     * software/GPU rotation is required (0°). Fall back to TextureView for 90°/180°/270°
     * because Fire OS / TCL Fire TV does not support matrix transforms on SurfaceView.
     */
    fun shouldUseHardwareSurfaceView(orientationDeg: Int): Boolean {
        return normalizeOrientationDeg(orientationDeg) == 0
    }

    /**
     * Aspect-ratio-preserving Fit bounds for SurfaceView centered inside the parent container.
     * Output never exceeds container dimensions and stays >= 1px on both axes.
     */
    fun computeSurfaceFitBounds(
        containerW: Int,
        containerH: Int,
        videoW: Int,
        videoH: Int,
    ): Bounds {
        val safeContainerW = containerW.coerceAtLeast(1)
        val safeContainerH = containerH.coerceAtLeast(1)
        if (videoW <= 0 || videoH <= 0) {
            return Bounds(safeContainerW, safeContainerH)
        }
        val scale = min(
            safeContainerW.toFloat() / videoW.toFloat(),
            safeContainerH.toFloat() / videoH.toFloat(),
        )
        val targetW = (videoW * scale).roundToInt().coerceIn(1, safeContainerW)
        val targetH = (videoH * scale).roundToInt().coerceIn(1, safeContainerH)
        return Bounds(targetW, targetH)
    }

    fun computeCaptureBounds(srcW: Int, srcH: Int, maxWidth: Int = 960): Bounds? {
        if (srcW <= 0 || srcH <= 0) return null
        val aspect = srcH.toFloat() / srcW.toFloat()
        val capMax = maxWidth.coerceAtLeast(320)
        val w = min(capMax, srcW).coerceAtLeast(min(320, srcW)).coerceAtLeast(1)
        val h = (w * aspect).roundToInt().coerceAtLeast(1)
        return Bounds(w, h)
    }
}

/**
 * Dual-Mode Hardware TV Signage Player View built on Media3 ExoPlayer:
 *
 * - **0° (Landscape / Pre-rotated 4K & 1080p):** Uses [SurfaceView] so decoded frames bypass
 *   the 1080p 8-bit GPU UI composition layer and go straight to the Hardware Video Overlay
 *   (preserving native 4K resolution and activating TCL Fire TV's Hardware Video PQ Engine).
 * - **90° / 180° / 270° (Portrait-mounted TVs rotated in-app):** Automatically switches to
 *   [TextureView] because Amazon Fire OS / TCL Fire TV does not support arbitrary matrix
 *   rotation on [SurfaceView].
 */
class RotatedTexturePlayerView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : FrameLayout(context, attrs), TextureView.SurfaceTextureListener {

    data class PlayableEntry(
        val mediaId: String,
        val title: String,
        val mediaType: String, // "video" | "image"
        val localFile: File,
        val durationSec: Int,
    )

    private val surfaceView = SurfaceView(context).apply {
        layoutParams = LayoutParams(
            LayoutParams.MATCH_PARENT,
            LayoutParams.MATCH_PARENT,
            Gravity.CENTER,
        )
        visibility = GONE
    }

    private val textureView = TextureView(context).apply {
        layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
        visibility = GONE
    }

    private val imageView = ImageView(context).apply {
        layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
        scaleType = ImageView.ScaleType.FIT_CENTER
        visibility = GONE
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var exoPlayer: ExoPlayer? = null
    private var textureSurface: Surface? = null

    private var playlist: List<PlayableEntry> = emptyList()
    private var currentIndex: Int = 0
    private var orientationDeg: Int = 0
    private var useSurfaceView: Boolean = VideoRenderLayout.shouldUseHardwareSurfaceView(0)
    private var attachedOutputMode: String? = null
    private var scaleMode: String = "fit"
    private var muted: Boolean = false
    private var volumePct: Int = 100
    private var videoWidth: Int = 1920
    private var videoHeight: Int = 1080

    var onNowPlayingChanged: ((PlayableEntry) -> Unit)? = null

    private val imageAdvanceRunnable = Runnable {
        advanceToNext()
    }

    init {
        setBackgroundColor(0xFF000000.toInt())
        addView(surfaceView)
        addView(textureView)
        addView(imageView)
        textureView.surfaceTextureListener = this
        initPlayer()
    }

    fun activeRenderModeLabel(): String {
        return if (useSurfaceView) {
            "SurfaceView 4K (Hardware PQ · 0°)"
        } else {
            "TextureView (GPU Xoay ${orientationDeg}°)"
        }
    }

    private fun effectiveVolume(): Float {
        return if (muted) 0f else (volumePct.coerceIn(0, 100) / 100f)
    }

    private fun currentVideoScalingMode(): Int {
        return if (scaleMode == "fill") {
            C.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING
        } else {
            C.VIDEO_SCALING_MODE_SCALE_TO_FIT
        }
    }

    private fun initPlayer() {
        if (exoPlayer != null) return
        val player = ExoPlayer.Builder(context).build().apply {
            volume = effectiveVolume()
            videoScalingMode = currentVideoScalingMode()
            playWhenReady = true
            addListener(object : Player.Listener {
                override fun onVideoSizeChanged(size: VideoSize) {
                    if (size.width > 0 && size.height > 0) {
                        val ratio = if (size.pixelWidthHeightRatio > 0f) size.pixelWidthHeightRatio else 1f
                        videoWidth = (size.width * ratio).roundToInt().coerceAtLeast(1)
                        videoHeight = size.height
                        applyActiveVideoLayout()
                    }
                }

                override fun onPlaybackStateChanged(playbackState: Int) {
                    if (playbackState == Player.STATE_ENDED) {
                        advanceToNext()
                    }
                }

                override fun onPlayerError(error: PlaybackException) {
                    // Self-heal: skip corrupted clip or retry after 2s without crashing TV loop
                    mainHandler.removeCallbacks(imageAdvanceRunnable)
                    mainHandler.postDelayed({ advanceToNext() }, 2000L)
                }
            })
        }
        exoPlayer = player
    }

    private fun attachVideoOutput(player: ExoPlayer) {
        if (useSurfaceView) {
            if (attachedOutputMode != "surface") {
                player.setVideoSurfaceView(surfaceView)
                attachedOutputMode = "surface"
            }
        } else {
            if (attachedOutputMode == "surface") {
                player.clearVideoSurfaceView(surfaceView)
                attachedOutputMode = null
            }
            val surface = textureSurface
            if (surface != null && attachedOutputMode != "texture") {
                player.setVideoSurface(surface)
                attachedOutputMode = "texture"
            }
        }
    }

    private fun detachVideoOutput(player: ExoPlayer?) {
        player?.clearVideoSurface()
        attachedOutputMode = null
    }

    private fun applyActiveVideoLayout() {
        if (useSurfaceView) {
            applySurfaceLayout()
        } else {
            applyTextureTransform()
        }
    }

    fun applyConfig(
        orientationDeg: Int,
        muted: Boolean,
        scaleMode: String = "fit",
        volumePct: Int = 100,
    ) {
        val normalizedDeg = VideoRenderLayout.normalizeOrientationDeg(orientationDeg)
        val nextUseSurface = VideoRenderLayout.shouldUseHardwareSurfaceView(normalizedDeg)
        val surfaceModeChanged = (nextUseSurface != useSurfaceView)

        this.orientationDeg = normalizedDeg
        this.scaleMode = if (scaleMode == "fill") "fill" else "fit"
        this.muted = muted
        this.volumePct = volumePct.coerceIn(0, 100)

        exoPlayer?.volume = effectiveVolume()
        exoPlayer?.videoScalingMode = currentVideoScalingMode()
        imageView.scaleType = if (this.scaleMode == "fill") {
            ImageView.ScaleType.CENTER_CROP
        } else {
            ImageView.ScaleType.FIT_CENTER
        }

        if (surfaceModeChanged) {
            val wasVideoActive = (surfaceView.visibility == VISIBLE || textureView.visibility == VISIBLE)
            detachVideoOutput(exoPlayer)
            useSurfaceView = nextUseSurface
            if (wasVideoActive) {
                if (useSurfaceView) {
                    textureView.visibility = GONE
                    surfaceView.visibility = VISIBLE
                } else {
                    surfaceView.visibility = GONE
                    textureView.visibility = VISIBLE
                }
                exoPlayer?.let { attachVideoOutput(it) }
            }
        }

        applyActiveVideoLayout()
        applyImageRotation()
    }

    fun setPlaylist(entries: List<PlayableEntry>) {
        if (entries == playlist && entries.isNotEmpty()) {
            return
        }
        mainHandler.removeCallbacks(imageAdvanceRunnable)
        playlist = entries
        currentIndex = 0
        if (playlist.isEmpty()) {
            exoPlayer?.stop()
            detachVideoOutput(exoPlayer)
            surfaceView.visibility = GONE
            textureView.visibility = GONE
            imageView.visibility = GONE
            return
        }
        playCurrentItem()
    }

    private fun advanceToNext() {
        if (playlist.isEmpty()) return
        currentIndex = (currentIndex + 1) % playlist.size
        playCurrentItem()
    }

    private fun playCurrentItem() {
        if (playlist.isEmpty()) return
        mainHandler.removeCallbacks(imageAdvanceRunnable)

        val entry = playlist[currentIndex % playlist.size]
        onNowPlayingChanged?.invoke(entry)

        if (entry.mediaType == "video") {
            imageView.visibility = GONE
            if (useSurfaceView) {
                textureView.visibility = GONE
                surfaceView.visibility = VISIBLE
            } else {
                surfaceView.visibility = GONE
                textureView.visibility = VISIBLE
            }
            val player = exoPlayer ?: run {
                initPlayer()
                exoPlayer!!
            }
            player.videoScalingMode = currentVideoScalingMode()
            attachVideoOutput(player)
            applyActiveVideoLayout()
            player.repeatMode = if (playlist.size == 1) {
                Player.REPEAT_MODE_ONE
            } else {
                Player.REPEAT_MODE_OFF
            }
            player.volume = effectiveVolume()
            player.setMediaItem(MediaItem.fromUri(Uri.fromFile(entry.localFile)))
            player.prepare()
            player.play()
        } else {
            exoPlayer?.stop()
            detachVideoOutput(exoPlayer)
            surfaceView.visibility = GONE
            textureView.visibility = GONE
            imageView.visibility = VISIBLE
            imageView.load(entry.localFile) {
                crossfade(250)
            }
            applyImageRotation()
            val delayMs = entry.durationSec.coerceAtLeast(3) * 1000L
            mainHandler.postDelayed(imageAdvanceRunnable, delayMs)
        }
    }

    private fun applySurfaceLayout() {
        val containerW = width
        val containerH = height
        if (containerW <= 0 || containerH <= 0) return

        val lp = (surfaceView.layoutParams as? LayoutParams)
            ?: LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT, Gravity.CENTER)

        val (targetW, targetH) = if (scaleMode == "fill") {
            LayoutParams.MATCH_PARENT to LayoutParams.MATCH_PARENT
        } else {
            val bounds = VideoRenderLayout.computeSurfaceFitBounds(
                containerW = containerW,
                containerH = containerH,
                videoW = videoWidth,
                videoH = videoHeight,
            )
            if (bounds.width == containerW && bounds.height == containerH) {
                LayoutParams.MATCH_PARENT to LayoutParams.MATCH_PARENT
            } else {
                bounds.width to bounds.height
            }
        }

        if (lp.width != targetW || lp.height != targetH || lp.gravity != Gravity.CENTER) {
            lp.width = targetW
            lp.height = targetH
            lp.gravity = Gravity.CENTER
            surfaceView.layoutParams = lp
        }
    }

    private fun applyTextureTransform() {
        val viewW = textureView.width.toFloat()
        val viewH = textureView.height.toFloat()
        if (viewW <= 0f || viewH <= 0f || videoWidth <= 0 || videoHeight <= 0) return

        val cx = viewW / 2f
        val cy = viewH / 2f
        val vidW = videoWidth.toFloat()
        val vidH = videoHeight.toFloat()

        val rotatedW = if (orientationDeg == 90 || orientationDeg == 270) vidH else vidW
        val rotatedH = if (orientationDeg == 90 || orientationDeg == 270) vidW else vidH
        val targetScale = if (scaleMode == "fill") {
            max(viewW / rotatedW, viewH / rotatedH)
        } else {
            min(viewW / rotatedW, viewH / rotatedH)
        }

        val matrix = Matrix().apply {
            // Undo TextureView's implicit stretch to view bounds
            postScale(vidW / viewW, vidH / viewH, cx, cy)
            // Apply hardware rotation around center
            postRotate(orientationDeg.toFloat(), cx, cy)
            // Scale cleanly according to Fit (contain) or Fill (cover)
            postScale(targetScale, targetScale, cx, cy)
        }
        textureView.setTransform(matrix)
    }

    /**
     * Captures a compressed live JPEG snapshot of what is physically rendered on TV.
     * Supports hardware SurfaceView via PixelCopy (API 24+), TextureView via getBitmap(),
     * static ImageView posters, and Blackout Sleep status cards. Always recycles temporary Bitmaps.
     */
    suspend fun captureFrameJpeg(
        isBlackout: Boolean,
        screenName: String = "TYM Screen",
        maxWidth: Int = 960,
    ): ByteArray? {
        val bitmap: Bitmap? = withContext(Dispatchers.Main) {
            try {
                when {
                    isBlackout -> renderBlackoutBitmap(screenName)

                    useSurfaceView &&
                        surfaceView.visibility == VISIBLE &&
                        surfaceView.width > 0 &&
                        surfaceView.height > 0 &&
                        surfaceView.holder.surface?.isValid == true -> {
                        captureSurfaceViewBitmap(maxWidth)
                    }

                    !useSurfaceView &&
                        textureView.visibility == VISIBLE &&
                        textureView.isAvailable &&
                        textureView.width > 0 &&
                        textureView.height > 0 -> {
                        val bounds = VideoRenderLayout.computeCaptureBounds(
                            srcW = textureView.width,
                            srcH = textureView.height,
                            maxWidth = maxWidth,
                        ) ?: return@withContext null
                        textureView.getBitmap(bounds.width, bounds.height)
                    }

                    width > 0 && height > 0 -> {
                        val bounds = VideoRenderLayout.computeCaptureBounds(
                            srcW = width,
                            srcH = height,
                            maxWidth = maxWidth,
                        ) ?: return@withContext null
                        Bitmap.createBitmap(bounds.width, bounds.height, Bitmap.Config.RGB_565).also { bmp ->
                            val canvas = Canvas(bmp)
                            canvas.scale(
                                bounds.width.toFloat() / width.toFloat(),
                                bounds.height.toFloat() / height.toFloat(),
                            )
                            draw(canvas)
                        }
                    }

                    else -> null
                }
            } catch (_: Exception) {
                null
            }
        }

        if (bitmap == null) return null
        return withContext(Dispatchers.Default) {
            try {
                ByteArrayOutputStream().use { out ->
                    bitmap.compress(Bitmap.CompressFormat.JPEG, 78, out)
                    out.toByteArray()
                }
            } catch (_: Exception) {
                null
            } finally {
                bitmap.recycle()
            }
        }
    }

    private fun renderBlackoutBitmap(screenName: String): Bitmap {
        return Bitmap.createBitmap(640, 360, Bitmap.Config.RGB_565).also { bmp ->
            val canvas = Canvas(bmp)
            canvas.drawColor(Color.BLACK)
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#8A93A2")
                textSize = 22f
                textAlign = Paint.Align.CENTER
            }
            val ts = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date())
            canvas.drawText("BLACKOUT SLEEP MODE", 320f, 165f, paint)
            paint.textSize = 15f
            canvas.drawText("$screenName · $ts", 320f, 198f, paint)
        }
    }

    /**
     * Captures the hardware SurfaceView plane safely with PixelCopy (API 24+).
     * Uses AtomicBoolean ownership handoff so a slow PixelCopy callback can never write
     * into a recycled Bitmap if the 3s timeout expires first.
     */
    private suspend fun captureSurfaceViewBitmap(maxWidth: Int): Bitmap? {
        val bounds = VideoRenderLayout.computeCaptureBounds(
            srcW = surfaceView.width,
            srcH = surfaceView.height,
            maxWidth = maxWidth,
        ) ?: return null

        val bmp = try {
            Bitmap.createBitmap(bounds.width, bounds.height, Bitmap.Config.ARGB_8888)
        } catch (_: Exception) {
            return null
        }

        val callbackHandled = AtomicBoolean(false)
        val success = withTimeoutOrNull(3_000L) {
            suspendCancellableCoroutine<Boolean> { cont ->
                try {
                    PixelCopy.request(
                        surfaceView,
                        bmp,
                        { copyResult ->
                            val ok = (copyResult == PixelCopy.SUCCESS)
                            if (callbackHandled.compareAndSet(false, true)) {
                                if (cont.isActive) {
                                    cont.resume(ok)
                                } else {
                                    bmp.recycle()
                                }
                            } else {
                                // Caller already timed out; callback owns final recycle
                                bmp.recycle()
                            }
                        },
                        mainHandler,
                    )
                } catch (_: Exception) {
                    if (callbackHandled.compareAndSet(false, true)) {
                        if (cont.isActive) {
                            cont.resume(false)
                        } else {
                            bmp.recycle()
                        }
                    } else {
                        bmp.recycle()
                    }
                }
            }
        } ?: false

        if (success) {
            return bmp
        }

        // If callback already ran and failed, recycle immediately; otherwise let callback recycle on arrival.
        if (!callbackHandled.compareAndSet(false, true)) {
            bmp.recycle()
        }
        return null
    }

    private fun applyImageRotation() {
        imageView.rotation = orientationDeg.toFloat()
        if (orientationDeg == 90 || orientationDeg == 270) {
            val w = width.toFloat()
            val h = height.toFloat()
            if (w > 0f && h > 0f) {
                val scale = min(w / h, h / w)
                imageView.scaleX = 1f / scale
                imageView.scaleY = 1f / scale
            }
        } else {
            imageView.scaleX = 1f
            imageView.scaleY = 1f
        }
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        applyActiveVideoLayout()
        applyImageRotation()
    }

    override fun onSurfaceTextureAvailable(st: SurfaceTexture, width: Int, height: Int) {
        textureSurface?.release()
        textureSurface = Surface(st)
        if (!useSurfaceView) {
            exoPlayer?.setVideoSurface(textureSurface)
            attachedOutputMode = "texture"
        }
        applyTextureTransform()
    }

    override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, width: Int, height: Int) {
        applyTextureTransform()
    }

    override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean {
        if (!useSurfaceView) {
            exoPlayer?.clearVideoSurface(textureSurface)
            if (attachedOutputMode == "texture") {
                attachedOutputMode = null
            }
        }
        textureSurface?.release()
        textureSurface = null
        return true
    }

    override fun onSurfaceTextureUpdated(st: SurfaceTexture) = Unit

    fun pausePlayback() {
        mainHandler.removeCallbacks(imageAdvanceRunnable)
        exoPlayer?.pause()
    }

    /**
     * Subtle ±3px anti-burn-in pixel shift orbit to protect panels showing static menus.
     */
    fun setPixelShift(offsetX: Float, offsetY: Float) {
        if (surfaceView.translationX != offsetX || surfaceView.translationY != offsetY) {
            surfaceView.translationX = offsetX
            surfaceView.translationY = offsetY
        }
        if (textureView.translationX != offsetX || textureView.translationY != offsetY) {
            textureView.translationX = offsetX
            textureView.translationY = offsetY
            imageView.translationX = offsetX
            imageView.translationY = offsetY
        }
    }

    /**
     * Releases and rebuilds ExoPlayer cleanly to clear decoder memory on multi-week 24/7 loops.
     */
    fun softResetPlayer() {
        val currentEntries = playlist
        mainHandler.removeCallbacks(imageAdvanceRunnable)
        detachVideoOutput(exoPlayer)
        exoPlayer?.release()
        exoPlayer = null
        initPlayer()
        exoPlayer?.let { attachVideoOutput(it) }
        if (currentEntries.isNotEmpty()) {
            playlist = emptyList()
            setPlaylist(currentEntries)
        }
    }

    /**
     * Stops hardware video decoding completely during Blackout Sleep Mode to minimize panel & SoC load.
     */
    fun enterBlackoutSleep() {
        mainHandler.removeCallbacks(imageAdvanceRunnable)
        exoPlayer?.stop()
        detachVideoOutput(exoPlayer)
        exoPlayer?.clearMediaItems()
        playlist = emptyList()
        surfaceView.visibility = GONE
        textureView.visibility = GONE
        imageView.visibility = GONE
    }

    fun resumePlayback() {
        if (playlist.isNotEmpty()) {
            val current = playlist[currentIndex % playlist.size]
            if (current.mediaType == "video") {
                exoPlayer?.play()
            } else {
                playCurrentItem()
            }
        }
    }

    fun releasePlayer() {
        mainHandler.removeCallbacks(imageAdvanceRunnable)
        detachVideoOutput(exoPlayer)
        exoPlayer?.release()
        exoPlayer = null
        textureSurface?.release()
        textureSurface = null
    }
}
