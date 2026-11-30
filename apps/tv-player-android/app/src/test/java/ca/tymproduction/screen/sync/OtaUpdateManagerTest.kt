package ca.tymproduction.screen.sync

import ca.tymproduction.screen.model.AppUpdateInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.File
import java.security.MessageDigest

class OtaUpdateManagerTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private fun fakeZipBytes(payload: String = "TYM_SCREEN_APK_CONTENT_0123456789_PADDING_TO_EXCEED_64_BYTES_OK"): ByteArray {
        val header = byteArrayOf(0x50, 0x4B, 0x03, 0x04)
        return header + payload.toByteArray()
    }

    private fun sha256Hex(bytes: ByteArray): String {
        return MessageDigest.getInstance("SHA-256")
            .digest(bytes)
            .joinToString("") { "%02x".format(it) }
    }

    @Test
    fun detectsAvailableUpdateOnlyWhenVersionCodeIsStrictlyHigher() {
        val manager = OtaUpdateManager(tempFolder.newFolder("ota1"))
        val v4 = AppUpdateInfo("1.3.0", 4, "https://example.com/v1.3.0.apk")
        val v5 = AppUpdateInfo("1.4.0", 5, "https://example.com/v1.4.0.apk")
        val blankUrl = AppUpdateInfo("1.4.0", 5, "")

        assertFalse(manager.isUpdateAvailable(4, null))
        assertFalse(manager.isUpdateAvailable(4, v4))
        assertFalse(manager.isUpdateAvailable(5, v4))
        assertFalse(manager.isUpdateAvailable(4, blankUrl))
        assertTrue(manager.isUpdateAvailable(4, v5))
    }

    @Test
    fun promptsOnlyOncePerRemoteTriggerTimestamp() {
        val manager = OtaUpdateManager(tempFolder.newFolder("ota2"))
        val silentUpdate = AppUpdateInfo("1.4.0", 5, "https://example.com/v1.4.0.apk", promptRequestedAt = null)
        val triggered1 = silentUpdate.copy(promptRequestedAt = "2026-11-30T15:00:00Z")
        val triggered2 = silentUpdate.copy(promptRequestedAt = "2026-11-30T15:10:00Z")

        assertFalse(manager.shouldPromptNow(4, silentUpdate, null))
        assertTrue(manager.shouldPromptNow(4, triggered1, null))
        assertFalse(manager.shouldPromptNow(4, triggered1, "2026-11-30T15:00:00Z"))
        assertTrue(manager.shouldPromptNow(4, triggered2, "2026-11-30T15:00:00Z"))
        assertFalse(manager.shouldPromptNow(5, triggered2, null))
    }

    @Test
    fun savesValidApkWithMatchingSha256AndRejectsCorruptOrHtmlPayloads() {
        val dir = tempFolder.newFolder("ota3")
        val manager = OtaUpdateManager(dir)
        val validApk = fakeZipBytes()
        val validHash = sha256Hex(validApk)
        val target = manager.targetApkFile(5)

        // 1. HTML error page must be rejected even without SHA-256
        val htmlErr = "<html><body>502 Bad Gateway - Error page exceeding 64 bytes length...</body></html>".toByteArray()
        assertFalse(manager.saveApkStreamWithVerification(ByteArrayInputStream(htmlErr), target, null))
        assertFalse(target.exists())

        // 2. Valid ZIP header but wrong SHA-256 must be rejected
        assertFalse(manager.saveApkStreamWithVerification(ByteArrayInputStream(validApk), target, "0".repeat(64)))
        assertFalse(target.exists())

        // 3. Valid ZIP header + matching SHA-256 succeeds atomically
        assertTrue(manager.saveApkStreamWithVerification(ByteArrayInputStream(validApk), target, validHash))
        assertTrue(target.exists())

        val update = AppUpdateInfo("1.4.0", 5, "https://example.com/v1.4.0.apk", sha256 = validHash)
        assertNotNull(manager.getVerifiedDownloadedApk(update))
        assertNull(manager.getVerifiedDownloadedApk(update.copy(sha256 = "f".repeat(64))))
    }

    @Test
    fun cleansUpObsoleteApksAndPartFilesWhileKeepingNewerUpdate() {
        val dir = tempFolder.newFolder("ota4")
        val manager = OtaUpdateManager(dir)
        val oldV3 = File(dir, "tym-screen-v3.apk").apply { writeBytes(fakeZipBytes()) }
        val currentV4 = File(dir, "tym-screen-v4.apk").apply { writeBytes(fakeZipBytes()) }
        val futureV5 = File(dir, "tym-screen-v5.apk").apply { writeBytes(fakeZipBytes()) }
        val stalePart = File(dir, "tym-screen-v5.apk.part").apply { writeBytes(byteArrayOf(1, 2, 3)) }

        val deleted = manager.cleanupObsoleteApks(currentVersionCode = 4)
        assertEquals(3, deleted)
        assertFalse(oldV3.exists())
        assertFalse(currentV4.exists())
        assertFalse(stalePart.exists())
        assertTrue(futureV5.exists())
    }
}
