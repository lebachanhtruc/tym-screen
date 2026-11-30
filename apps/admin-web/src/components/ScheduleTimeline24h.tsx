'use client';

import { useMemo, useState } from 'react';
import { CalendarClock, Moon, AlertTriangle } from 'lucide-react';
import type { Playlist, Screen, ScreenSchedule } from '@/lib/types';

const DAYS = [
  { iso: 1, label: 'T2' },
  { iso: 2, label: 'T3' },
  { iso: 3, label: 'T4' },
  { iso: 4, label: 'T5' },
  { iso: 5, label: 'T6' },
  { iso: 6, label: 'T7' },
  { iso: 7, label: 'CN' },
];

const BAR_COLORS = [
  'bg-[#D4A853] text-black',
  'bg-emerald-400 text-black',
  'bg-sky-400 text-black',
  'bg-amber-300 text-black',
  'bg-rose-400 text-black',
];

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number.parseInt(n, 10) || 0);
  return Math.max(0, Math.min(1440, h * 60 + m));
}

export function ScheduleTimeline24h({
  screens,
  schedules,
  playlists,
}: {
  screens: Screen[];
  schedules: ScreenSchedule[];
  playlists: Playlist[];
}) {
  const [selectedScreenId, setSelectedScreenId] = useState(screens[0]?.id ?? '');
  const [selectedDay, setSelectedDay] = useState<number>(() => {
    const d = new Date().getDay();
    return d === 0 ? 7 : d;
  });

  const screen = screens.find((s) => s.id === selectedScreenId) ?? screens[0] ?? null;

  const { daySchedules, activeWindows, overlapWarning } = useMemo(() => {
    if (!screen) {
      return { daySchedules: [], activeWindows: [], overlapWarning: false };
    }
    const list = schedules
      .filter((sc) => sc.screenId === screen.id && sc.enabled && sc.daysOfWeek.includes(selectedDay))
      .map((sc) => ({
        ...sc,
        startMin: timeToMinutes(sc.startTime),
        endMin: timeToMinutes(sc.endTime),
      }))
      .sort((a, b) => a.startMin - b.startMin);

    let overlap = false;
    for (let i = 1; i < list.length; i++) {
      if (list[i].startMin < list[i - 1].endMin) {
        overlap = true;
        break;
      }
    }

    const wins =
      screen.activeHours?.enabled && screen.activeHours.windows.length > 0
        ? screen.activeHours.windows
            .filter((w) => w.daysOfWeek.includes(selectedDay))
            .map((w) => ({
              startMin: timeToMinutes(w.startTime),
              endMin: timeToMinutes(w.endTime),
              startTime: w.startTime,
              endTime: w.endTime,
            }))
        : [];

    return { daySchedules: list, activeWindows: wins, overlapWarning: overlap };
  }, [screen, schedules, selectedDay]);

  if (!screen) return null;

  const defaultPlName =
    playlists.find((p) => p.id === screen.defaultPlaylistId)?.name ?? 'Playlist mặc định';

  return (
    <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-[#D4A853]" />
          <div>
            <h3 className="text-sm font-bold text-white">Timeline 24 Giờ Trực Quan</h3>
            <p className="text-xs text-zinc-400">
              Nhìn nhanh khung giờ sáng, giờ ngủ đen và các lịch phát chồng nhau trong ngày.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {screens.length > 1 && (
            <select
              value={screen.id}
              onChange={(e) => setSelectedScreenId(e.target.value)}
              aria-label="Chọn TV xem Timeline"
              className="rounded-xl border border-white/12 bg-[#090B0F] px-3 py-1.5 text-xs text-white outline-none focus:border-[#D4A853]"
            >
              {screens.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <div className="inline-flex rounded-xl border border-white/10 bg-[#090B0F] p-0.5">
            {DAYS.map((d) => (
              <button
                key={d.iso}
                type="button"
                onClick={() => setSelectedDay(d.iso)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  selectedDay === d.iso
                    ? 'bg-[#D4A853]/20 text-[#F5DFAC]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 24-hour Visual Track */}
      <div className="space-y-2">
        <div className="relative h-11 w-full overflow-hidden rounded-xl border border-white/10 bg-[#090B0F]">
          {/* Base Layer: Blackout Sleep if activeHours enabled, else Default Playlist */}
          {screen.activeHours?.enabled ? (
            <>
              <div
                className="absolute inset-0 bg-indigo-950/60"
                title="Giờ Ngủ Đen (Blackout Sleep Mode)"
              />
              {activeWindows.map((w, idx) => {
                const left = (w.startMin / 1440) * 100;
                const width = Math.max(0.5, ((w.endMin - w.startMin) / 1440) * 100);
                return (
                  <div
                    key={idx}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`Giờ hoạt động: ${w.startTime}–${w.endTime} (${defaultPlName})`}
                    className="absolute inset-y-0 bg-zinc-800/80 border-x border-white/10"
                  />
                );
              })}
            </>
          ) : (
            <div
              className="absolute inset-0 bg-zinc-800/60"
              title={`Chạy 24/7 (${defaultPlName})`}
            />
          )}

          {/* Scheduled Campaign Overlay Blocks */}
          {daySchedules.map((sc, idx) => {
            const left = (sc.startMin / 1440) * 100;
            const width = Math.max(1.5, ((sc.endMin - sc.startMin) / 1440) * 100);
            const plName = playlists.find((p) => p.id === sc.playlistId)?.name ?? 'Playlist';
            return (
              <div
                key={sc.id}
                style={{ left: `${left}%`, width: `${width}%` }}
                title={`${sc.name} (${sc.startTime}–${sc.endTime}) → ${plName} · Ưu tiên ${sc.priority}`}
                className={`absolute top-1.5 bottom-1.5 flex items-center justify-center overflow-hidden rounded-md px-1.5 text-[11px] font-bold shadow ${
                  BAR_COLORS[idx % BAR_COLORS.length]
                }`}
              >
                <span className="truncate">{sc.name}</span>
              </div>
            );
          })}
        </div>

        {/* Hour Ticks */}
        <div className="flex justify-between font-mono text-[11px] text-zinc-400">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>24:00</span>
        </div>
      </div>

      {/* Legend & Overlap Notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        <div className="flex flex-wrap items-center gap-3">
          {screen.activeHours?.enabled && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-indigo-900 ring-1 ring-indigo-400/50" />
              <Moon className="h-3 w-3 text-indigo-300" />
              Ngủ đen
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-zinc-700" />
            Mặc định: <strong className="text-zinc-200">{defaultPlName}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#D4A853]" />
            Khung giờ riêng ({daySchedules.length})
          </span>
        </div>

        {overlapWarning && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5" />
            Có lịch trùng giờ — TV ưu tiên lịch có Độ ưu tiên cao hơn
          </span>
        )}
      </div>
    </div>
  );
}
