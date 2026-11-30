package ca.tymproduction.screen.sync

import ca.tymproduction.screen.model.ActiveHoursConfig
import ca.tymproduction.screen.model.ActiveHoursWindow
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

    @Test
    fun evaluatesActiveHoursBlackoutScheduleForPatisserieDzung() {
        val cfg = ActiveHoursConfig(
            enabled = true,
            windows = listOf(
                ActiveHoursWindow(listOf(3, 4, 5, 6, 7), "10:25", "20:05"),
                ActiveHoursWindow(listOf(1, 2), "12:00", "12:05"),
            ),
        )
        // Wed 10:24 EDT (14:24Z) -> Blackout
        assertFalse(ScheduleResolver.isWithinActiveHours(cfg, "America/Toronto", Instant.parse("2026-07-08T14:24:00Z")))
        // Wed 10:25 EDT (14:25Z) -> Awake
        assertTrue(ScheduleResolver.isWithinActiveHours(cfg, "America/Toronto", Instant.parse("2026-07-08T14:25:00Z")))
        // Sun 20:05 EDT (2026-07-13T00:05Z) -> Blackout
        assertFalse(ScheduleResolver.isWithinActiveHours(cfg, "America/Toronto", Instant.parse("2026-07-13T00:05:00Z")))
        // Mon 12:03 EDT (16:03Z) -> 5-min pulse Awake
        assertTrue(ScheduleResolver.isWithinActiveHours(cfg, "America/Toronto", Instant.parse("2026-07-13T16:03:00Z")))
        // Mon 12:05 EDT (16:05Z) -> Blackout again
        assertFalse(ScheduleResolver.isWithinActiveHours(cfg, "America/Toronto", Instant.parse("2026-07-13T16:05:00Z")))
        // Disabled -> always awake
        assertTrue(ScheduleResolver.isWithinActiveHours(cfg.copy(enabled = false), "America/Toronto", Instant.parse("2026-07-13T16:05:00Z")))
    }

    @Test
    fun enforcesCampaignStartAndEndDateAutoExpiryOffline() {
        val xmasPromo = SyncManifestSchedule(
            id = "sched-xmas",
            name = "Bánh Giáng Sinh",
            playlistId = "pl-xmas",
            daysOfWeek = listOf(1, 2, 3, 4, 5, 6, 7),
            startTime = "00:00",
            endTime = "23:59",
            startDate = "2026-12-01",
            endDate = "2026-12-25",
            priority = 50,
            enabled = true,
        )
        // Nov 30 -> before start -> default
        assertEquals(
            "pl-default",
            ScheduleResolver.resolveActivePlaylist(listOf(xmasPromo), "pl-default", "America/Toronto", Instant.parse("2026-11-30T17:00:00Z")).playlistId
        )
        // Dec 15 -> inside campaign -> xmas
        assertEquals(
            "pl-xmas",
            ScheduleResolver.resolveActivePlaylist(listOf(xmasPromo), "pl-default", "America/Toronto", Instant.parse("2026-12-15T17:00:00Z")).playlistId
        )
        // Dec 26 -> expired -> default
        assertEquals(
            "pl-default",
            ScheduleResolver.resolveActivePlaylist(listOf(xmasPromo), "pl-default", "America/Toronto", Instant.parse("2026-12-26T17:00:00Z")).playlistId
        )
    }
}
