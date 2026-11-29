package ca.tymproduction.screen.sync

import ca.tymproduction.screen.model.SyncManifestSchedule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

class ScheduleResolverTest {

    private val weekendEvening = SyncManifestSchedule(
        id = "sched-weekend",
        name = "Món Tiệc Chiều Cuối Tuần",
        playlistId = "pl-evening",
        daysOfWeek = listOf(5, 6, 7),
        startTime = "15:30",
        endTime = "20:00",
        priority = 20,
        enabled = true,
    )

    private val lunchRule = SyncManifestSchedule(
        id = "sched-lunch",
        name = "Khung Trưa",
        playlistId = "pl-lunch",
        daysOfWeek = listOf(3, 4, 5, 6, 7),
        startTime = "11:00",
        endTime = "16:00",
        priority = 10,
        enabled = true,
    )

    private val overnightRule = SyncManifestSchedule(
        id = "sched-overnight",
        name = "Đêm Muộn",
        playlistId = "pl-night",
        daysOfWeek = listOf(5, 6),
        startTime = "22:00",
        endTime = "02:00",
        priority = 30,
        enabled = true,
    )

    @Test
    fun matchesNormalWindowBoundaries() {
        assertFalse(ScheduleResolver.isScheduleActiveAt(weekendEvening, 5, 15 * 60 + 29))
        assertTrue(ScheduleResolver.isScheduleActiveAt(weekendEvening, 5, 15 * 60 + 30))
        assertTrue(ScheduleResolver.isScheduleActiveAt(weekendEvening, 7, 19 * 60 + 59))
        assertFalse(ScheduleResolver.isScheduleActiveAt(weekendEvening, 7, 20 * 60))
        assertFalse(ScheduleResolver.isScheduleActiveAt(weekendEvening, 3, 17 * 60))
    }

    @Test
    fun resolvesHighestPriorityAcrossOverlapInTorontoTimezone() {
        // 2026-07-10 is Friday; 19:45Z = 15:45 EDT (America/Toronto)
        val result = ScheduleResolver.resolveActivePlaylist(
            schedules = listOf(lunchRule, weekendEvening),
            defaultPlaylistId = "pl-default",
            timezone = "America/Toronto",
            now = Instant.parse("2026-07-10T19:45:00Z"),
        )
        assertEquals("schedule", result.reason)
        assertEquals("pl-evening", result.playlistId)
        assertEquals("sched-weekend", result.matchedScheduleId)
    }

    @Test
    fun handlesOvernightWindowSpanningMidnight() {
        // Saturday 01:15 belongs to Friday 22:00 -> 02:00
        assertTrue(ScheduleResolver.isScheduleActiveAt(overnightRule, 6, 1 * 60 + 15))
        // Monday 01:15 does not match because Sunday (7) is not in [5, 6]
        assertFalse(ScheduleResolver.isScheduleActiveAt(overnightRule, 1, 1 * 60 + 15))
    }

    @Test
    fun fallsBackToDefaultWhenOutsideAllWindows() {
        // Wednesday 10:35 EDT (14:35Z)
        val result = ScheduleResolver.resolveActivePlaylist(
            schedules = listOf(lunchRule, weekendEvening),
            defaultPlaylistId = "pl-default",
            timezone = "America/Toronto",
            now = Instant.parse("2026-07-08T14:35:00Z"),
        )
        assertEquals("default", result.reason)
        assertEquals("pl-default", result.playlistId)
    }
}
