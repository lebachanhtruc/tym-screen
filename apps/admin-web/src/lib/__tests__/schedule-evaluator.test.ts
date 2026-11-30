import { describe, expect, it } from 'vitest';
import {
  isScheduleActiveAt,
  isWithinActiveHours,
  parseTimeToMinutes,
  resolveActivePlaylist,
  type ScheduleRule,
} from '../schedule-evaluator';

const weekendHotpotRule: ScheduleRule = {
  id: 'sched-weekend-evening',
  name: 'Cuối tuần Món Tiệc Chiều',
  playlistId: 'pl-evening',
  daysOfWeek: [5, 6, 7], // Fri, Sat, Sun
  startTime: '15:30',
  endTime: '20:00',
  priority: 20,
  enabled: true,
};

const lunchPromoRule: ScheduleRule = {
  id: 'sched-lunch',
  name: 'Khung Trưa Xôi Gà',
  playlistId: 'pl-lunch',
  daysOfWeek: [3, 4, 5, 6, 7], // Wed..Sun
  startTime: '11:00',
  endTime: '16:00',
  priority: 10,
  enabled: true,
};

const overnightRule: ScheduleRule = {
  id: 'sched-overnight',
  name: 'Khuyến Mãi Đêm Muộn',
  playlistId: 'pl-night',
  daysOfWeek: [5, 6], // Fri night -> Sat 02:00, Sat night -> Sun 02:00
  startTime: '22:00',
  endTime: '02:00',
  priority: 30,
  enabled: true,
};

describe('schedule-evaluator (Dayparting Engine)', () => {
  it('parses HH:mm accurately and rejects malformed times', () => {
    expect(parseTimeToMinutes('00:00')).toBe(0);
    expect(parseTimeToMinutes('10:30')).toBe(630);
    expect(parseTimeToMinutes('23:59')).toBe(1439);
    expect(() => parseTimeToMinutes('25:00')).toThrow();
    expect(() => parseTimeToMinutes('12:75')).toThrow();
  });

  it('matches normal daytime window strictly [start, end)', () => {
    expect(isScheduleActiveAt(weekendHotpotRule, 5, parseTimeToMinutes('15:29'))).toBe(false);
    expect(isScheduleActiveAt(weekendHotpotRule, 5, parseTimeToMinutes('15:30'))).toBe(true);
    expect(isScheduleActiveAt(weekendHotpotRule, 6, parseTimeToMinutes('19:59'))).toBe(true);
    expect(isScheduleActiveAt(weekendHotpotRule, 6, parseTimeToMinutes('20:00'))).toBe(false);
    expect(isScheduleActiveAt(weekendHotpotRule, 3, parseTimeToMinutes('17:00'))).toBe(false);
  });

  it('resolves priority conflicts when two schedules overlap', () => {
    // Friday 15:45 America/Toronto (2026-07-10 is Friday, EDT UTC-4 => 19:45Z)
    const friAfternoon = new Date('2026-07-10T19:45:00Z');
    const resolved = resolveActivePlaylist({
      schedules: [lunchPromoRule, weekendHotpotRule],
      defaultPlaylistId: 'pl-default',
      timezone: 'America/Toronto',
      now: friAfternoon,
    });
    expect(resolved.reason).toBe('schedule');
    expect(resolved.playlistId).toBe('pl-evening'); // Priority 20 beats 10
    expect(resolved.matchedScheduleId).toBe('sched-weekend-evening');
  });

  it('falls back to default playlist outside scheduled windows or when disabled', () => {
    // Wednesday 10:35 EDT (2026-07-08T14:35:00Z)
    const wedMorning = new Date('2026-07-08T14:35:00Z');
    const resolved = resolveActivePlaylist({
      schedules: [lunchPromoRule, weekendHotpotRule],
      defaultPlaylistId: 'pl-default',
      timezone: 'America/Toronto',
      now: wedMorning,
    });
    expect(resolved.reason).toBe('default');
    expect(resolved.playlistId).toBe('pl-default');

    // Disabled rule should never fire
    const disabledOnly = resolveActivePlaylist({
      schedules: [{ ...weekendHotpotRule, enabled: false }],
      defaultPlaylistId: 'pl-default',
      timezone: 'America/Toronto',
      now: new Date('2026-07-10T21:00:00Z'), // Fri 17:00 EDT
    });
    expect(disabledOnly.reason).toBe('default');
    expect(disabledOnly.playlistId).toBe('pl-default');
  });

  it('handles overnight windows spanning midnight across previous day', () => {
    // Saturday 01:15 EDT (belongs to Friday 22:00 -> 02:00 window)
    expect(isScheduleActiveAt(overnightRule, 6, parseTimeToMinutes('01:15'))).toBe(true);
    // Sunday 01:30 EDT (belongs to Saturday 22:00 -> 02:00 window)
    expect(isScheduleActiveAt(overnightRule, 7, parseTimeToMinutes('01:30'))).toBe(true);
    // Monday 01:30 EDT (Sunday not in daysOfWeek [5,6])
    expect(isScheduleActiveAt(overnightRule, 1, parseTimeToMinutes('01:30'))).toBe(false);
    // Friday 22:30 EDT
    expect(isScheduleActiveAt(overnightRule, 5, parseTimeToMinutes('22:30'))).toBe(true);
  });

  it('evaluates Pâtisserie Dzung Active Hours blackout schedule accurately', () => {
    const activeHours = {
      enabled: true,
      windows: [
        { daysOfWeek: [3, 4, 5, 6, 7], startTime: '10:25', endTime: '20:05' },
        { daysOfWeek: [1, 2], startTime: '12:00', endTime: '12:05' },
      ],
    };

    // Wed 2026-07-08 10:24 EDT (14:24Z) -> Blackout
    expect(
      isWithinActiveHours({
        activeHours,
        timezone: 'America/Toronto',
        now: new Date('2026-07-08T14:24:00Z'),
      })
    ).toBe(false);

    // Wed 2026-07-08 10:25 EDT (14:25Z) -> Awake!
    expect(
      isWithinActiveHours({
        activeHours,
        timezone: 'America/Toronto',
        now: new Date('2026-07-08T14:25:00Z'),
      })
    ).toBe(true);

    // Sun 2026-07-12 20:05 EDT (2026-07-13T00:05:00Z) -> Blackout!
    expect(
      isWithinActiveHours({
        activeHours,
        timezone: 'America/Toronto',
        now: new Date('2026-07-13T00:05:00Z'),
      })
    ).toBe(false);

    // Mon 2026-07-13 12:02 EDT (16:02Z) -> 5-minute pulse Awake!
    expect(
      isWithinActiveHours({
        activeHours,
        timezone: 'America/Toronto',
        now: new Date('2026-07-13T16:02:00Z'),
      })
    ).toBe(true);

    // Mon 2026-07-13 12:05 EDT (16:05Z) -> Back to Blackout!
    expect(
      isWithinActiveHours({
        activeHours,
        timezone: 'America/Toronto',
        now: new Date('2026-07-13T16:05:00Z'),
      })
    ).toBe(false);

    // Disabled activeHours -> always awake 24/7
    expect(
      isWithinActiveHours({
        activeHours: { ...activeHours, enabled: false },
        timezone: 'America/Toronto',
        now: new Date('2026-07-13T16:05:00Z'),
      })
    ).toBe(true);
  });

  it('enforces inclusive campaign startDate and endDate auto-expiry in venue timezone', () => {
    const christmasPromo: ScheduleRule = {
      id: 'sched-xmas',
      name: 'Bánh Giáng Sinh 2026',
      playlistId: 'pl-xmas',
      daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
      startTime: '00:00',
      endTime: '23:59',
      startDate: '2026-12-01',
      endDate: '2026-12-25',
      priority: 50,
      enabled: true,
    };

    // Nov 30 2026 12:00 EST (17:00Z) -> before startDate -> fallback default
    expect(
      resolveActivePlaylist({
        schedules: [christmasPromo],
        defaultPlaylistId: 'pl-default',
        timezone: 'America/Toronto',
        now: new Date('2026-11-30T17:00:00Z'),
      }).playlistId
    ).toBe('pl-default');

    // Dec 15 2026 12:00 EST (17:00Z) -> active campaign!
    expect(
      resolveActivePlaylist({
        schedules: [christmasPromo],
        defaultPlaylistId: 'pl-default',
        timezone: 'America/Toronto',
        now: new Date('2026-12-15T17:00:00Z'),
      }).playlistId
    ).toBe('pl-xmas');

    // Dec 26 2026 12:00 EST (17:00Z) -> expired -> fallback default!
    expect(
      resolveActivePlaylist({
        schedules: [christmasPromo],
        defaultPlaylistId: 'pl-default',
        timezone: 'America/Toronto',
        now: new Date('2026-12-26T17:00:00Z'),
      }).playlistId
    ).toBe('pl-default');
  });
});
