package ca.tymproduction.screen.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VideoRenderLayoutTest {

    @Test
    fun `uses hardware SurfaceView only for 0 degree orientation and TextureView for rotated TVs`() {
        assertTrue(VideoRenderLayout.shouldUseHardwareSurfaceView(0))
        assertTrue(VideoRenderLayout.shouldUseHardwareSurfaceView(360))
        assertTrue(VideoRenderLayout.shouldUseHardwareSurfaceView(-90))

        assertFalse(VideoRenderLayout.shouldUseHardwareSurfaceView(90))
        assertFalse(VideoRenderLayout.shouldUseHardwareSurfaceView(180))
        assertFalse(VideoRenderLayout.shouldUseHardwareSurfaceView(270))
    }

    @Test
    fun `normalizes unsupported orientation degrees safely to 0`() {
        assertEquals(0, VideoRenderLayout.normalizeOrientationDeg(0))
        assertEquals(90, VideoRenderLayout.normalizeOrientationDeg(90))
        assertEquals(180, VideoRenderLayout.normalizeOrientationDeg(180))
        assertEquals(270, VideoRenderLayout.normalizeOrientationDeg(270))
        assertEquals(0, VideoRenderLayout.normalizeOrientationDeg(45))
    }

    @Test
    fun `computes exact fullscreen fit bounds for 4K 16x9 menu board on 1080p TV container`() {
        val bounds = VideoRenderLayout.computeSurfaceFitBounds(
            containerW = 1920,
            containerH = 1080,
            videoW = 3840,
            videoH = 2160,
        )
        assertEquals(1920, bounds.width)
        assertEquals(1080, bounds.height)
    }

    @Test
    fun `pillarboxes vertical 9x16 video cleanly inside 16x9 landscape SurfaceView without stretching`() {
        val bounds = VideoRenderLayout.computeSurfaceFitBounds(
            containerW = 1920,
            containerH = 1080,
            videoW = 1080,
            videoH = 1920,
        )
        assertEquals(608, bounds.width)
        assertEquals(1080, bounds.height)
    }

    @Test
    fun `letterboxes ultrawide video cleanly inside 16x9 landscape SurfaceView`() {
        val bounds = VideoRenderLayout.computeSurfaceFitBounds(
            containerW = 1920,
            containerH = 1080,
            videoW = 2560,
            videoH = 1080,
        )
        assertEquals(1920, bounds.width)
        assertEquals(810, bounds.height)
    }

    @Test
    fun `falls back gracefully when video or container dimensions are zero`() {
        val bounds = VideoRenderLayout.computeSurfaceFitBounds(
            containerW = 1920,
            containerH = 1080,
            videoW = 0,
            videoH = 0,
        )
        assertEquals(1920, bounds.width)
        assertEquals(1080, bounds.height)
    }

    @Test
    fun `scales capture dimensions down to maxWidth preserving aspect ratio`() {
        val landscape = VideoRenderLayout.computeCaptureBounds(1920, 1080, maxWidth = 960)
        assertEquals(VideoRenderLayout.Bounds(960, 540), landscape)

        val portrait = VideoRenderLayout.computeCaptureBounds(608, 1080, maxWidth = 960)
        assertEquals(VideoRenderLayout.Bounds(608, 1080), portrait)

        assertNull(VideoRenderLayout.computeCaptureBounds(0, 1080))
    }
}
