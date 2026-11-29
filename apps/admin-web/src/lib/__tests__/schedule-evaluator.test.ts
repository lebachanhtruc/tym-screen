import { describe, expect, it } from 'vitest';
import {
  isScheduleActiveAt,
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
});
