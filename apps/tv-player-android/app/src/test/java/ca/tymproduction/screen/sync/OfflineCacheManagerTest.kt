package ca.tymproduction.screen.sync

import ca.tymproduction.screen.model.SyncManifestMedia
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.security.MessageDigest

class OfflineCacheManagerTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private fun sha256Of(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        return digest.joinToString("") { "%02x".format(it) }
    }

    @Test
    fun acceptsValidSha256AndRejectsCorruptedStreamWithoutBreakingPreviousCache() {
        val cacheDir = tempFolder.newFolder("media_cache")
        val manager = OfflineCacheManager(cacheDir)

        val goodBytes = "PATISSERIE_DZUNG_LAU_THAI_TOM_YUM_9X16_20S".toByteArray()
        val goodSha = sha256Of(goodBytes)
        val media = SyncManifestMedia(
            id = "clip-01",
            title = "Lẩu Thái Tom-Yum",
            mediaType = "video",
            mimeType = "video/mp4",
            url = "https://example.com/clip-01.mp4",
            sha256 = goodSha,
            fileSizeBytes = goodBytes.size.toLong(),
            durationSec = 20,
        )

        val target = manager.targetFileFor(media)
        val savedGood = manager.saveStreamWithVerification(
            ByteArrayInputStream(goodBytes),
            target,
            goodSha,
        )
        assertTrue(savedGood)
        assertNotNull(manager.getVerifiedCachedFile(media))

        // Attempt to overwrite with corrupted stream using wrong SHA -> must reject & preserve good file!
        val corruptBytes = "CORRUPTED_TRUNCATED_PACKET".toByteArray()
        val savedBad = manager.saveStreamWithVerification(
            ByteArrayInputStream(corruptBytes),
            target,
            goodSha,
        )
        assertFalse(savedBad)
        assertEquals(goodBytes.decodeToString(), target.readText())
        assertNotNull(manager.getVerifiedCachedFile(media))
    }

    @Test
    fun prunesOrphanFilesNotPresentInActiveManifest() {
        val cacheDir = tempFolder.newFolder("media_cache_prune")
        val manager = OfflineCacheManager(cacheDir)

        val keepBytes = "KEEP_ME".toByteArray()
        val keepMedia = SyncManifestMedia(
            id = "keep-01",
            title = "Xôi Gà Mắm Nhỉ",
            mediaType = "video",
            mimeType = "video/mp4",
            url = "https://example.com/keep.mp4",
            sha256 = sha256Of(keepBytes),
            fileSizeBytes = keepBytes.size.toLong(),
            durationSec = 20,
        )
        manager.saveStreamWithVerification(
            ByteArrayInputStream(keepBytes),
            manager.targetFileFor(keepMedia),
            keepMedia.sha256,
        )

        val orphanFile = java.io.File(cacheDir, "old-deleted-clip.mp4").apply {
            writeText("ORPHAN_BYTES")
        }
        val leftoverPart = java.io.File(cacheDir, "stale.mp4.part").apply {
            writeText("PARTIAL")
        }

        val deletedCount = manager.pruneOrphans(listOf(keepMedia))
        assertEquals(2, deletedCount)
        assertFalse(orphanFile.exists())
        assertFalse(leftoverPart.exists())
        assertEquals(1, manager.countCachedFiles())

        // Unverified missing file returns null
        val missingMedia = keepMedia.copy(id = "missing-99")
        assertNull(manager.getVerifiedCachedFile(missingMedia))
    }
}
