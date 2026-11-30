package ca.tymproduction.screen.player

import android.content.Context
import android.graphics.Matrix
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
import java.io.File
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
    private var muted: Boolean = false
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

    private fun initPlayer() {
        if (exoPlayer != null) return
        val player = ExoPlayer.Builder(context).build().apply {
            volume = if (muted) 0f else 1f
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

    fun applyConfig(orientationDeg: Int, muted: Boolean) {
        val normalizedDeg = when (orientationDeg) {
            90, 180, 270 -> orientationDeg
            else -> 0
        }
        this.orientationDeg = normalizedDeg
        this.muted = muted
        exoPlayer?.volume = if (muted) 0f else 1f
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
            player.volume = if (muted) 0f else 1f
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
        val fitScale = min(viewW / rotatedW, viewH / rotatedH)

        val matrix = Matrix().apply {
            // Undo TextureView's implicit stretch to view bounds
            postScale(vidW / viewW, vidH / viewH, cx, cy)
            // Apply hardware rotation around center
            postRotate(orientationDeg.toFloat(), cx, cy)
            // Scale cleanly to fill TV canvas while preserving exact aspect ratio
            postScale(fitScale, fitScale, cx, cy)
        }
        textureView.setTransform(matrix)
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
