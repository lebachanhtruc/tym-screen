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
import android.view.Surface
import android.view.TextureView
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.exoplayer.ExoPlayer
import coil.load
import java.io.ByteArrayOutputStream
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.min

/**
 * Hardware-accelerated TV Signage Player View built on TextureView + single reusable Media3 ExoPlayer.
 *
 * Why TextureView instead of SurfaceView:
 * Amazon Fire OS / TCL Fire TV does NOT support arbitrary 90°/270° matrix transforms on SurfaceView,
 * whereas TextureView applies smooth hardware-composited rotation for portrait-mounted storefront TVs.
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

    private val textureView = TextureView(context).apply {
        layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
    }

    private val imageView = ImageView(context).apply {
        layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
        scaleType = ImageView.ScaleType.FIT_CENTER
        visibility = GONE
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var exoPlayer: ExoPlayer? = null
    private var surface: Surface? = null

    private var playlist: List<PlayableEntry> = emptyList()
    private var currentIndex: Int = 0
    private var orientationDeg: Int = 0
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
        addView(textureView)
        addView(imageView)
        textureView.surfaceTextureListener = this
        initPlayer()
    }

    private fun effectiveVolume(): Float {
        return if (muted) 0f else (volumePct.coerceIn(0, 100) / 100f)
    }

    private fun initPlayer() {
        if (exoPlayer != null) return
        val player = ExoPlayer.Builder(context).build().apply {
            volume = effectiveVolume()
            playWhenReady = true
            addListener(object : Player.Listener {
                override fun onVideoSizeChanged(size: VideoSize) {
                    if (size.width > 0 && size.height > 0) {
                        videoWidth = size.width
                        videoHeight = size.height
                        applyTextureTransform()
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

    fun applyConfig(
        orientationDeg: Int,
        muted: Boolean,
        scaleMode: String = "fit",
        volumePct: Int = 100,
    ) {
        val normalizedDeg = when (orientationDeg) {
            90, 180, 270 -> orientationDeg
            else -> 0
        }
        this.orientationDeg = normalizedDeg
        this.scaleMode = if (scaleMode == "fill") "fill" else "fit"
        this.muted = muted
        this.volumePct = volumePct.coerceIn(0, 100)
        exoPlayer?.volume = effectiveVolume()
        imageView.scaleType = if (this.scaleMode == "fill") {
            ImageView.ScaleType.CENTER_CROP
        } else {
            ImageView.ScaleType.FIT_CENTER
        }
        applyTextureTransform()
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
            textureView.visibility = VISIBLE
            val player = exoPlayer ?: run {
                initPlayer()
                exoPlayer!!
            }
            surface?.let { player.setVideoSurface(it) }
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
     * Must be invoked on the Main thread. Always recycles temporary Bitmaps.
     */
    fun captureFrameJpeg(isBlackout: Boolean, screenName: String = "TYM Screen", maxWidth: Int = 960): ByteArray? {
        var bitmap: Bitmap? = null
        return try {
            bitmap = if (isBlackout) {
                Bitmap.createBitmap(640, 360, Bitmap.Config.RGB_565).also { bmp ->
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
            } else if (textureView.visibility == VISIBLE && textureView.isAvailable && textureView.width > 0 && textureView.height > 0) {
                val aspect = textureView.height.toFloat() / textureView.width.toFloat()
                val w = min(maxWidth, textureView.width).coerceAtLeast(320)
                val h = (w * aspect).toInt().coerceAtLeast(180)
                textureView.getBitmap(w, h)
            } else if (width > 0 && height > 0) {
                val aspect = height.toFloat() / width.toFloat()
                val w = min(maxWidth, width).coerceAtLeast(320)
                val h = (w * aspect).toInt().coerceAtLeast(180)
                Bitmap.createBitmap(w, h, Bitmap.Config.RGB_565).also { bmp ->
                    val canvas = Canvas(bmp)
                    canvas.scale(w.toFloat() / width.toFloat(), h.toFloat() / height.toFloat())
                    draw(canvas)
                }
            } else {
                null
            }

            if (bitmap == null) return null
            ByteArrayOutputStream().use { out ->
                bitmap.compress(Bitmap.CompressFormat.JPEG, 78, out)
                out.toByteArray()
            }
        } catch (_: Exception) {
            null
        } finally {
            bitmap?.recycle()
        }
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
        applyTextureTransform()
        applyImageRotation()
    }

    override fun onSurfaceTextureAvailable(st: SurfaceTexture, width: Int, height: Int) {
        surface?.release()
        surface = Surface(st)
        exoPlayer?.setVideoSurface(surface)
        applyTextureTransform()
    }

    override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, width: Int, height: Int) {
        applyTextureTransform()
    }

    override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean {
        exoPlayer?.clearVideoSurface()
        surface?.release()
        surface = null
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
        exoPlayer?.clearVideoSurface()
        exoPlayer?.release()
        exoPlayer = null
        initPlayer()
        surface?.let { exoPlayer?.setVideoSurface(it) }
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
        exoPlayer?.clearMediaItems()
        playlist = emptyList()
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
        exoPlayer?.clearVideoSurface()
        exoPlayer?.release()
        exoPlayer = null
        surface?.release()
        surface = null
    }
}
