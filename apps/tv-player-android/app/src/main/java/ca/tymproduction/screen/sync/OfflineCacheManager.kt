package ca.tymproduction.screen.sync

import android.os.StatFs
import ca.tymproduction.screen.model.SyncManifestMedia
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.security.MessageDigest

/**
 * Offline-First Media Cache Manager with SHA-256 verification and atomic file swaps.
 *
 * Guarantees:
 * - Never exposes half-downloaded files to ExoPlayer (downloads into `.part` first).
 * - Rejects corrupted downloads if SHA-256 does not match the manifest checksum.
 * - Prunes orphan cached files no longer referenced by the active manifest.
 */
class OfflineCacheManager(
    private val cacheDir: File,
    private val httpClient: OkHttpClient = OkHttpClient(),
) {

    init {
        if (!cacheDir.exists()) {
            cacheDir.mkdirs()
        }
    }

    fun targetFileFor(media: SyncManifestMedia): File {
        val ext = when {
            media.mimeType.contains("mp4") -> "mp4"
            media.mimeType.contains("png") -> "png"
            media.mimeType.contains("webp") -> "webp"
            media.mimeType.contains("jpeg") || media.mimeType.contains("jpg") -> "jpg"
            media.mediaType == "video" -> "mp4"
            else -> "img"
        }
        val safeId = media.id.replace(Regex("[^a-zA-Z0-9_-]"), "_")
        return File(cacheDir, "$safeId.$ext")
    }

    fun getVerifiedCachedFile(media: SyncManifestMedia): File? {
        val file = targetFileFor(media)
        if (!file.exists() || file.length() <= 0L) return null
        return if (computeSha256(file).equals(media.sha256, ignoreCase = true)) {
            file
        } else {
            null
        }
    }

    /**
     * Writes an InputStream atomically into a `.part` temp file, validates SHA-256,
     * and swaps it into place only when checksum matches.
     */
    fun saveStreamWithVerification(
        input: InputStream,
        targetFile: File,
        expectedSha256: String,
    ): Boolean {
        if (!cacheDir.exists()) cacheDir.mkdirs()
        val partFile = File(cacheDir, "${targetFile.name}.part")
        return try {
            val digest = MessageDigest.getInstance("SHA-256")
            FileOutputStream(partFile).use { out ->
                val buffer = ByteArray(64 * 1024)
                while (true) {
                    val read = input.read(buffer)
                    if (read <= 0) break
                    digest.update(buffer, 0, read)
                    out.write(buffer, 0, read)
                }
                out.flush()
            }
            val actualHex = digest.digest().joinToString("") { "%02x".format(it) }
            if (!actualHex.equals(expectedSha256, ignoreCase = true)) {
                partFile.delete()
                return false
            }
            if (targetFile.exists()) {
                targetFile.delete()
            }
            partFile.renameTo(targetFile)
        } catch (_: Exception) {
            partFile.delete()
            false
        }
    }

    /**
     * Synchronizes all media referenced in the manifest.
     * Returns count of verified cached files ready for offline playback.
     */
    fun syncMediaAssets(assets: List<SyncManifestMedia>): Int {
        var readyCount = 0
        for (asset in assets) {
            val existing = getVerifiedCachedFile(asset)
            if (existing != null) {
                readyCount++
                continue
            }
            val target = targetFileFor(asset)
            val downloaded = downloadSingleAsset(asset, target)
            if (downloaded) {
                readyCount++
            }
        }
        pruneOrphans(assets)
        return readyCount
    }

    private fun downloadSingleAsset(asset: SyncManifestMedia, target: File): Boolean {
        return try {
            val req = Request.Builder().url(asset.url).get().build()
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return false
                val body = resp.body ?: return false
                saveStreamWithVerification(body.byteStream(), target, asset.sha256)
            }
        } catch (_: Exception) {
            false
        }
    }

    fun pruneOrphans(activeAssets: List<SyncManifestMedia>): Int {
        val keepNames = activeAssets.map { targetFileFor(it).name }.toSet()
        var deleted = 0
        cacheDir.listFiles()?.forEach { file ->
            if (file.isFile && (file.name.endsWith(".part") || file.name !in keepNames)) {
                if (file.delete()) deleted++
            }
        }
        return deleted
    }

    fun countCachedFiles(): Int {
        return cacheDir.listFiles()?.count { it.isFile && !it.name.endsWith(".part") } ?: 0
    }

    fun getFreeStorageMb(): Int {
        return try {
            val stat = StatFs(cacheDir.absolutePath)
            (stat.availableBytes / (1024L * 1024L)).toInt()
        } catch (_: Exception) {
            0
        }
    }

    companion object {
        fun computeSha256(file: File): String {
            val digest = MessageDigest.getInstance("SHA-256")
            FileInputStream(file).use { fis ->
                val buf = ByteArray(64 * 1024)
                while (true) {
                    val read = fis.read(buf)
                    if (read <= 0) break
                    digest.update(buf, 0, read)
                }
            }
            return digest.digest().joinToString("") { "%02x".format(it) }
        }
    }
}
