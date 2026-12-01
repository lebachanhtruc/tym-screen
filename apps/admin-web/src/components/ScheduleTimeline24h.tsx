'use client';

import { useMemo, useState } from 'react';
import { CalendarClock, Moon, Sun, AlertTriangle } from 'lucide-react';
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
  'bg-gradient-to-r from-[#D4A853] to-[#E8C77B] text-black',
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
    <div className="space-y-4 rounded-2xl border border-white/10 bg-[#11151C] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
            <CalendarClock className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Dòng Thời Gian TV Trong Ngày (24 Giờ)</h3>
            <p className="text-xs text-zinc-400">
              Màu xanh lá là giờ TV phát sáng, màu tím đậm là giờ tự ngủ tiết kiệm điện, màu vàng là lịch đổi Menu riêng.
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
                    ? 'bg-[#D4A853] text-black shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* High-Contrast 24-hour Visual Track */}
      <div className="space-y-2">
        <div className="relative h-14 w-full overflow-hidden rounded-xl border border-white/15 bg-[#090B0F]">
          {/* Subtle 4-hour vertical grid ticks */}
          {[16.66, 33.33, 50, 66.66, 83.33].map((pct) => (
            <div
              key={pct}
              style={{ left: `${pct}%` }}
              className="pointer-events-none absolute inset-y-0 w-px bg-white/8"
            />
          ))}

          {/* Base Layer: Clear Sleep vs Bright Active Playback Window */}
          {screen.activeHours?.enabled ? (
            <>
              <div
                className="absolute inset-0 flex items-center justify-between px-3 text-[10px] font-semibold text-indigo-300/75"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(135deg, rgba(67,56,202,0.22) 0px, rgba(67,56,202,0.22) 8px, rgba(30,27,75,0.45) 8px, rgba(30,27,75,0.45) 16px)',
                }}
                title="Giờ Ngủ Đen (Tiết kiệm điện)"
              >
                <span className="inline-flex items-center gap-1">
                  <Moon className="h-3 w-3" />
                  <span className="hidden sm:inline">Ngủ đêm</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Moon className="h-3 w-3" />
                  <span className="hidden sm:inline">Ngủ tối</span>
                </span>
              </div>
              {activeWindows.map((w, idx) => {
                const left = (w.startMin / 1440) * 100;
                const width = Math.max(2, ((w.endMin - w.startMin) / 1440) * 100);
                return (
                  <div
                    key={idx}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`Giờ hoạt động: ${w.startTime}–${w.endTime} (${defaultPlName})`}
                    className="absolute inset-y-0 flex items-center justify-center overflow-hidden border-x-2 border-emerald-400/80 bg-emerald-500/25 px-2 text-[11px] font-bold text-emerald-100"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Sun className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                      <span className="truncate">
                        {w.startTime}–{w.endTime} · {defaultPlName}
                      </span>
                    </span>
                  </div>
                );
              })}
              {activeWindows.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-bold text-indigo-200">
                  <Moon className="mr-1.5 h-3.5 w-3.5" />
                  Quán nghỉ ngày này — TV ngủ tiết kiệm điện cả ngày
                </div>
              )}
            </>
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center bg-emerald-500/20 text-xs font-bold text-emerald-100"
              title={`Chạy 24/7 (${defaultPlName})`}
            >
              <Sun className="mr-1.5 h-3.5 w-3.5 text-emerald-300" />
              Phát 24/7 · {defaultPlName}
            </div>
          )}

          {/* Scheduled Campaign Overlay Blocks */}
          {daySchedules.map((sc, idx) => {
            const left = (sc.startMin / 1440) * 100;
            const width = Math.max(3, ((sc.endMin - sc.startMin) / 1440) * 100);
            const plName = playlists.find((p) => p.id === sc.playlistId)?.name ?? 'Playlist';
            return (
              <div
                key={sc.id}
                style={{ left: `${left}%`, width: `${width}%` }}
                title={`${sc.name} (${sc.startTime}–${sc.endTime}) → ${plName}`}
                className={`absolute top-1.5 bottom-1.5 flex items-center justify-center overflow-hidden rounded-lg px-2 text-[11px] font-extrabold shadow-lg ${
                  BAR_COLORS[idx % BAR_COLORS.length]
                }`}
              >
                <span className="truncate">
                  {sc.name} ({sc.startTime}–{sc.endTime})
                </span>
              </div>
            );
          })}
        </div>

        {/* Crisp 4-Hour Ticks */}
        <div className="flex justify-between font-mono text-[11px] text-zinc-400">
          <span>00:00</span>
          <span className="hidden sm:inline">04:00</span>
          <span>08:00</span>
          <span>12:00</span>
          <span>16:00</span>
          <span className="hidden sm:inline">20:00</span>
          <span>24:00</span>
        </div>
      </div>

      {/* Legend & Overlap Notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-300">
        <div className="flex flex-wrap items-center gap-4">
          {screen.activeHours?.enabled && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm border border-indigo-400/60 bg-indigo-900" />
              Giờ ngủ tiết kiệm điện
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-emerald-400/80 bg-emerald-500/35" />
            Menu chính: <strong className="text-white">{defaultPlName}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-[#D4A853]" />
            Lịch đổi Menu riêng ({daySchedules.length})
          </span>
        </div>

        {overlapWarning && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5" />
            Có 2 lịch trùng giờ — TV sẽ tự chọn lịch ưu tiên cao hơn
          </span>
        )}
      </div>
    </div>
  );
}
