package ca.tymproduction.screen.sync

import ca.tymproduction.screen.model.AppUpdateInfo
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.security.MessageDigest

/**
 * In-App OTA APK Updater for TYM Screen Android / Fire TV player.
 *
 * Security Guarantees (Security Sprint S2):
 * - Enforces HTTPS-only OTA download URLs (blocks cleartext HTTP downgrade / MITM).
 * - Requires mandatory 64-hex SHA-256 checksum verification (fail-closed if missing or mismatched).
 * - Downloads new APK silently in background into `.part` temp file without interrupting playback.
 * - Verifies ZIP/APK magic header (`PK\x03\x04`) and SHA-256 digest before atomic swap.
 * - Cleans up obsolete APK files whose versionCode <= currently installed versionCode.
 * - Prevents duplicate install prompts using the server's `promptRequestedAt` nonce.
 */
class OtaUpdateManager(
    private val otaDir: File,
    private val httpClient: OkHttpClient = OkHttpClient(),
) {

    init {
        if (!otaDir.exists()) {
            otaDir.mkdirs()
        }
    }

    fun targetApkFile(versionCode: Int): File {
        return File(otaDir, "tym-screen-v$versionCode.apk")
    }

    fun isUpdateAvailable(currentVersionCode: Int, update: AppUpdateInfo?): Boolean {
        if (update == null) return false
        return update.versionCode > currentVersionCode &&
            isSecureHttpsUrl(update.apkUrl) &&
            isValidSha256Hex(update.sha256)
    }

    fun shouldPromptNow(
        currentVersionCode: Int,
        update: AppUpdateInfo?,
        lastPromptedAt: String?,
    ): Boolean {
        if (!isUpdateAvailable(currentVersionCode, update)) return false
        val requestedAt = update!!.promptRequestedAt?.trim()
        if (requestedAt.isNullOrEmpty()) return false
        return requestedAt != lastPromptedAt?.trim()
    }

    fun isValidApkFile(file: File, expectedSha256: String?): Boolean {
        if (!file.exists() || !file.isFile || file.length() < 64L) return false
        if (!hasZipMagicHeader(file)) return false
        val cleanSha = expectedSha256?.trim()
        if (!isValidSha256Hex(cleanSha)) return false
        val actual = OfflineCacheManager.computeSha256(file)
        return actual.equals(cleanSha, ignoreCase = true)
    }

    fun getVerifiedDownloadedApk(update: AppUpdateInfo): File? {
        if (!isSecureHttpsUrl(update.apkUrl) || !isValidSha256Hex(update.sha256)) return null
        val target = targetApkFile(update.versionCode)
        return if (isValidApkFile(target, update.sha256)) target else null
    }

    fun saveApkStreamWithVerification(
        input: InputStream,
        targetFile: File,
        expectedSha256: String?,
    ): Boolean {
        val cleanSha = expectedSha256?.trim()
        if (!isValidSha256Hex(cleanSha)) return false
        if (!otaDir.exists()) otaDir.mkdirs()
        val partFile = File(otaDir, "${targetFile.name}.part")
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

            if (partFile.length() < 64L || !hasZipMagicHeader(partFile)) {
                partFile.delete()
                return false
            }

            val actualHex = digest.digest().joinToString("") { "%02x".format(it) }
            if (!actualHex.equals(cleanSha, ignoreCase = true)) {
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
     * Ensures the target APK is downloaded over HTTPS and SHA-256 verified on internal storage.
     * Returns the verified File, or null on security/network/checksum failure.
     */
    fun ensureDownloaded(update: AppUpdateInfo): File? {
        if (!isSecureHttpsUrl(update.apkUrl) || !isValidSha256Hex(update.sha256)) return null
        val existing = getVerifiedDownloadedApk(update)
        if (existing != null) return existing

        val target = targetApkFile(update.versionCode)
        return try {
            val req = Request.Builder().url(update.apkUrl.trim()).get().build()
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return null
                val body = resp.body ?: return null
                val ok = saveApkStreamWithVerification(
                    input = body.byteStream(),
                    targetFile = target,
                    expectedSha256 = update.sha256,
                )
                if (ok) target else null
            }
        } catch (_: Exception) {
            null
        }
    }

    /**
     * Deletes `.part` files and any cached APK whose versionCode <= currentVersionCode.
     */
    fun cleanupObsoleteApks(currentVersionCode: Int): Int {
        var deleted = 0
        val regex = Regex("""^tym-screen-v(\d+)\.apk$""")
        otaDir.listFiles()?.forEach { file ->
            if (!file.isFile) return@forEach
            if (file.name.endsWith(".part")) {
                if (file.delete()) deleted++
                return@forEach
            }
            val match = regex.matchEntire(file.name)
            val versionCode = match?.groupValues?.getOrNull(1)?.toIntOrNull()
            if (versionCode != null && versionCode <= currentVersionCode) {
                if (file.delete()) deleted++
            }
        }
        return deleted
    }

    companion object {
        private val SHA256_REGEX = Regex("""^[a-fA-F0-9]{64}$""")

        fun isValidSha256Hex(sha256: String?): Boolean {
            val clean = sha256?.trim() ?: return false
            return SHA256_REGEX.matches(clean)
        }

        fun isSecureHttpsUrl(url: String?): Boolean {
            val clean = url?.trim() ?: return false
            return clean.startsWith("https://", ignoreCase = true) && clean.length > 12
        }

        private fun hasZipMagicHeader(file: File): Boolean {
            return try {
                val header = ByteArray(4)
                FileInputStream(file).use { fis ->
                    if (fis.read(header) < 4) return false
                }
                header[0] == 0x50.toByte() &&
                    header[1] == 0x4B.toByte() &&
                    header[2] == 0x03.toByte() &&
                    header[3] == 0x04.toByte()
            } catch (_: Exception) {
                false
            }
        }
    }
}
