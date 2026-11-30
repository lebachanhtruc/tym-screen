package ca.tymproduction.screen.sync

import ca.tymproduction.screen.model.ActiveHoursConfig
import ca.tymproduction.screen.model.SyncManifestSchedule
import java.time.Instant
import java.time.ZoneId

/**
 * Offline-Safe Dayparting Schedule Resolver.
 * Exact behavioral parity with TypeScript `schedule-evaluator.ts`.
 *
 * Evaluated locally on the TV every 30s so daypart transitions work even when Wi-Fi is down.
 */
object ScheduleResolver {

    data class ResolvedSchedule(
        val playlistId: String?,
        val matchedScheduleId: String?,
        val matchedScheduleName: String?,
        val reason: String, // "schedule" | "default" | "none"
    )

    fun parseTimeToMinutes(hhmm: String): Int {
        val parts = hhmm.trim().split(":")
        val h = parts.getOrNull(0)?.toIntOrNull()
            ?: throw IllegalArgumentException("Invalid HH:mm time: $hhmm")
        val m = parts.getOrNull(1)?.toIntOrNull()
            ?: throw IllegalArgumentException("Invalid HH:mm time: $hhmm")
        require(h in 0..23 && m in 0..59) { "Out of range HH:mm time: $hhmm" }
        return h * 60 + m
    }

    fun isScheduleActiveAt(
        rule: SyncManifestSchedule,
        isoDayOfWeek: Int,
        currentMinutes: Int,
        localDateIso: String? = null,
    ): Boolean {
        if (!rule.enabled) return false
        if (!localDateIso.isNullOrBlank()) {
            val sd = rule.startDate?.trim()
            val ed = rule.endDate?.trim()
            if (!sd.isNullOrEmpty() && localDateIso < sd) return false
            if (!ed.isNullOrEmpty() && localDateIso > ed) return false
        }
        val start = parseTimeToMinutes(rule.startTime)
        val end = parseTimeToMinutes(rule.endTime)

        if (start == end) {
            return isoDayOfWeek in rule.daysOfWeek
        }
        if (start < end) {
            return isoDayOfWeek in rule.daysOfWeek &&
                currentMinutes >= start &&
                currentMinutes < end
        }
        // Overnight window (e.g. 22:00 -> 02:00)
        val prevDay = if (isoDayOfWeek == 1) 7 else isoDayOfWeek - 1
        return (isoDayOfWeek in rule.daysOfWeek && currentMinutes >= start) ||
            (prevDay in rule.daysOfWeek && currentMinutes < end)
    }

    fun resolveActivePlaylist(
        schedules: List<SyncManifestSchedule>,
        defaultPlaylistId: String?,
        timezone: String,
        now: Instant = Instant.now(),
    ): ResolvedSchedule {
        val zone = runCatching { ZoneId.of(timezone.ifBlank { "America/Toronto" }) }
            .getOrElse { ZoneId.of("America/Toronto") }
        val local = now.atZone(zone)
        val isoDay = local.dayOfWeek.value // 1=Monday .. 7=Sunday
        val currentMinutes = local.hour * 60 + local.minute
        val localDateIso = local.toLocalDate().toString() // YYYY-MM-DD

        val winner = schedules
            .filter { isScheduleActiveAt(it, isoDay, currentMinutes, localDateIso) }
            .sortedWith(compareByDescending<SyncManifestSchedule> { it.priority }.thenBy { it.id })
            .firstOrNull()

        if (winner != null) {
            return ResolvedSchedule(
                playlistId = winner.playlistId,
                matchedScheduleId = winner.id,
                matchedScheduleName = winner.name,
                reason = "schedule",
            )
        }

        if (!defaultPlaylistId.isNullOrBlank()) {
            return ResolvedSchedule(
                playlistId = defaultPlaylistId,
                matchedScheduleId = null,
                matchedScheduleName = null,
                reason = "default",
            )
        }

        return ResolvedSchedule(
            playlistId = null,
            matchedScheduleId = null,
            matchedScheduleName = null,
            reason = "none",
        )
    }

    /**
     * Evaluates whether the screen should be awake & playing or in pure-black Blackout Sleep Mode.
     */
    fun isWithinActiveHours(
        activeHours: ActiveHoursConfig?,
        timezone: String,
        now: Instant = Instant.now(),
    ): Boolean {
        if (activeHours == null || !activeHours.enabled || activeHours.windows.isEmpty()) {
            return true
        }
        val zone = runCatching { ZoneId.of(timezone.ifBlank { "America/Toronto" }) }
            .getOrElse { ZoneId.of("America/Toronto") }
        val local = now.atZone(zone)
        val isoDay = local.dayOfWeek.value
        val currentMinutes = local.hour * 60 + local.minute

        return activeHours.windows.any { w ->
            isScheduleActiveAt(
                rule = SyncManifestSchedule(
                    id = "active",
                    name = "Active Hours",
                    playlistId = "",
                    daysOfWeek = w.daysOfWeek,
                    startTime = w.startTime,
                    endTime = w.endTime,
                    priority = 0,
                    enabled = true,
                ),
                isoDayOfWeek = isoDay,
                currentMinutes = currentMinutes,
            )
        }
    }
}
