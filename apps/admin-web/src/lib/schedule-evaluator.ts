/**
 * Offline-Safe Dayparting Schedule Evaluator
 * Exact behavioral parity with Kotlin `ScheduleResolver.kt` on Android / TCL Fire TV.
 *
 * Rules:
 * - Days use ISO-8601 numbering: 1=Monday .. 7=Sunday.
 * - Time windows use 24-hour "HH:mm" in the venue's IANA timezone (e.g. America/Toronto).
 * - Normal window (start < end): active when currentDay in daysOfWeek AND start <= now < end.
 * - Overnight window (start > end, e.g. 22:00 -> 02:00):
 *     active when (currentDay in daysOfWeek AND now >= start)
 *              OR (previousDay in daysOfWeek AND now < end).
 * - Among all matching enabled schedules, highest `priority` wins (tie-breaker: earliest id).
 * - If no schedule matches, falls back to `defaultPlaylistId`.
 */

import type { ActiveHoursConfig } from './types';

export interface ScheduleRule {
  id: string;
  name: string;
  playlistId: string;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  /** Optional inclusive campaign start date YYYY-MM-DD */
  startDate?: string | null;
  /** Optional inclusive campaign end/expiry date YYYY-MM-DD */
  endDate?: string | null;
  priority: number;
  enabled: boolean;
}

export interface ResolvedSchedule {
  playlistId: string | null;
  matchedScheduleId: string | null;
  matchedScheduleName: string | null;
  reason: 'schedule' | 'default' | 'none';
  localDayOfWeek: number;
  localMinutes: number;
}

const WEEKDAY_MAP: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export function parseTimeToMinutes(hhmm: string): number {
  const parts = hhmm.trim().split(':');
  const h = Number.parseInt(parts[0] ?? '0', 10);
  const m = Number.parseInt(parts[1] ?? '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    throw new Error(`Invalid HH:mm time: "${hhmm}"`);
  }
  return h * 60 + m;
}

export function getLocalDayAndMinutes(
  date: Date,
  timezone: string
): { dayOfWeek: number; minutes: number; localDateIso: string } {
  const tz = timezone || 'America/Toronto';
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(date);
  const wd = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const yr = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const mo = parts.find((p) => p.type === 'month')?.value ?? '01';
  const dy = parts.find((p) => p.type === 'day')?.value ?? '01';
  const hr = Number.parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10);
  const mn = Number.parseInt(parts.find((p) => p.type === 'minute')?.value ?? '0', 10);
  const dayOfWeek = WEEKDAY_MAP[wd] ?? 1;
  return {
    dayOfWeek,
    minutes: (hr % 24) * 60 + mn,
    localDateIso: `${yr}-${mo}-${dy}`,
  };
}

export function isScheduleActiveAt(
  rule: ScheduleRule,
  dayOfWeek: number,
  currentMinutes: number,
  localDateIso?: string
): boolean {
  if (!rule.enabled) return false;
  if (localDateIso) {
    const sd = rule.startDate?.trim();
    const ed = rule.endDate?.trim();
    if (sd && localDateIso < sd) return false;
    if (ed && localDateIso > ed) return false;
  }
  const start = parseTimeToMinutes(rule.startTime);
  const end = parseTimeToMinutes(rule.endTime);

  if (start === end) {
    // Full 24h on listed days
    return rule.daysOfWeek.includes(dayOfWeek);
  }
  if (start < end) {
    return (
      rule.daysOfWeek.includes(dayOfWeek) &&
      currentMinutes >= start &&
      currentMinutes < end
    );
  }
  // Overnight window (e.g. 22:00 -> 02:00)
  const prevDay = dayOfWeek === 1 ? 7 : dayOfWeek - 1;
  return (
    (rule.daysOfWeek.includes(dayOfWeek) && currentMinutes >= start) ||
    (rule.daysOfWeek.includes(prevDay) && currentMinutes < end)
  );
}

export function resolveActivePlaylist(params: {
  schedules: ScheduleRule[];
  defaultPlaylistId: string | null;
  timezone: string;
  now?: Date;
}): ResolvedSchedule {
  const { schedules, defaultPlaylistId, timezone, now = new Date() } = params;
  const { dayOfWeek, minutes, localDateIso } = getLocalDayAndMinutes(now, timezone);

  const active = schedules
    .filter((s) => isScheduleActiveAt(s, dayOfWeek, minutes, localDateIso))
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return a.id.localeCompare(b.id);
    });

  if (active.length > 0) {
    return {
      playlistId: active[0].playlistId,
      matchedScheduleId: active[0].id,
      matchedScheduleName: active[0].name,
      reason: 'schedule',
      localDayOfWeek: dayOfWeek,
      localMinutes: minutes,
    };
  }

  if (defaultPlaylistId) {
    return {
      playlistId: defaultPlaylistId,
      matchedScheduleId: null,
      matchedScheduleName: null,
      reason: 'default',
      localDayOfWeek: dayOfWeek,
      localMinutes: minutes,
    };
  }

  return {
    playlistId: null,
    matchedScheduleId: null,
    matchedScheduleName: null,
    reason: 'none',
    localDayOfWeek: dayOfWeek,
    localMinutes: minutes,
  };
}

/**
 * Evaluates whether the TV screen should be awake & playing right now,
 * or in Blackout Sleep Mode (#000000 + ExoPlayer paused to protect the panel).
 *
 * Returns true (awake) when activeHours is absent/disabled or when any window matches now.
 */
export function isWithinActiveHours(params: {
  activeHours?: ActiveHoursConfig | null;
  timezone: string;
  now?: Date;
}): boolean {
  const { activeHours, timezone, now = new Date() } = params;
  if (!activeHours || !activeHours.enabled || activeHours.windows.length === 0) {
    return true;
  }
  const { dayOfWeek, minutes } = getLocalDayAndMinutes(now, timezone);
  return activeHours.windows.some((w, idx) =>
    isScheduleActiveAt(
      {
        id: `active-${idx}`,
        name: 'Active Hours',
        playlistId: '',
        daysOfWeek: w.daysOfWeek,
        startTime: w.startTime,
        endTime: w.endTime,
        priority: 0,
        enabled: true,
      },
      dayOfWeek,
      minutes
    )
  );
}
