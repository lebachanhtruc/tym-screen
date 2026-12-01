'use client';

import { useState } from 'react';
import { Moon, Sun, Plus, Trash2, X, Sparkles } from 'lucide-react';
import type { ActiveHoursConfig, ActiveHoursWindow, Screen } from '@/lib/types';

const DAY_LABELS: { iso: number; label: string }[] = [
  { iso: 1, label: 'T2' },
  { iso: 2, label: 'T3' },
  { iso: 3, label: 'T4' },
  { iso: 4, label: 'T5' },
  { iso: 5, label: 'T6' },
  { iso: 6, label: 'T7' },
  { iso: 7, label: 'CN' },
];

const BAKERY_STANDARD_PRESET: ActiveHoursConfig = {
  enabled: true,
  windows: [
    { daysOfWeek: [3, 4, 5, 6, 7], startTime: '10:25', endTime: '20:05' },
  ],
};

export function ActiveHoursModal({
  screen,
  timezone,
  onClose,
  onSave,
}: {
  screen: Screen;
  timezone: string;
  onClose: () => void;
  onSave: (config: ActiveHoursConfig) => Promise<void>;
}) {
  const initial: ActiveHoursConfig = screen.activeHours ?? {
    enabled: false,
    windows: BAKERY_STANDARD_PRESET.windows.map((w) => ({ ...w, daysOfWeek: [...w.daysOfWeek] })),
  };

  const [enabled, setEnabled] = useState(initial.enabled);
  const [windows, setWindows] = useState<ActiveHoursWindow[]>(
    initial.windows.length > 0
      ? initial.windows
      : [{ daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startTime: '09:00', endTime: '21:00' }]
  );
  const [saving, setSaving] = useState(false);

  function toggleDay(winIdx: number, isoDay: number) {
    setWindows((prev) =>
      prev.map((w, idx) => {
        if (idx !== winIdx) return w;
        const exists = w.daysOfWeek.includes(isoDay);
        const nextDays = exists
          ? w.daysOfWeek.filter((d) => d !== isoDay)
          : [...w.daysOfWeek, isoDay].sort();
        return { ...w, daysOfWeek: nextDays };
      })
    );
  }

  function updateField(winIdx: number, field: 'startTime' | 'endTime', val: string) {
    setWindows((prev) => prev.map((w, idx) => (idx === winIdx ? { ...w, [field]: val } : w)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ enabled, windows });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/12 bg-[#11151C] p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
              <Moon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Giờ Mở Cửa &amp; Tự Tắt TV Ban Đêm
              </h2>
              <p className="text-xs text-zinc-400">
                {screen.name} · Múi giờ {timezone}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Plain-language Master Switch */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#090B0F] p-4">
            <div>
              <p className="text-xs font-bold text-white">
                {enabled
                  ? 'TV tự tối màn hình khi quán đóng cửa'
                  : 'TV đang mở liên tục 24/7'}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
                Chọn giờ quán mở và giờ đóng cửa. Hết giờ bán, TV tự tối màn hình tiết kiệm điện và bảo vệ TV — sáng hôm sau tự sáng lại đúng giờ!
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEnabled((v) => !v)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                enabled
                  ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
                  : 'border-white/15 bg-zinc-900 text-zinc-400'
              }`}
            >
              {enabled ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              {enabled ? 'Đang BẬT' : 'Đang TẮT'}
            </button>
          </div>

          {/* 1-Click Business Hour Presets */}
          <div className="space-y-2 rounded-xl border border-[#D4A853]/25 bg-[#D4A853]/8 p-3.5 text-xs">
            <span className="flex items-center gap-1.5 font-bold text-[#E8C77B]">
              <Sparkles className="h-3.5 w-3.5" />
              Chọn nhanh theo mô hình quán (bấm 1 chạm):
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setEnabled(true);
                  setWindows([
                    { daysOfWeek: [3, 4, 5, 6, 7], startTime: '10:25', endTime: '20:05' },
                  ]);
                }}
                className="rounded-lg border border-[#D4A853]/40 bg-[#11151C] px-2.5 py-1.5 text-xs font-semibold text-[#F5DFAC] hover:bg-[#D4A853]/20"
              >
                Tiệm bánh / Quán ăn (T4–CN · 10:25–20:05)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEnabled(true);
                  setWindows([
                    { daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startTime: '07:00', endTime: '19:00' },
                  ]);
                }}
                className="rounded-lg border border-white/12 bg-[#11151C] px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#D4A853]/40"
              >
                Café sáng (Cả tuần · 07:00–19:00)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEnabled(true);
                  setWindows([
                    { daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startTime: '10:30', endTime: '22:00' },
                  ]);
                }}
                className="rounded-lg border border-white/12 bg-[#11151C] px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#D4A853]/40"
              >
                Nhà hàng tối (Cả tuần · 10:30–22:00)
              </button>
            </div>
          </div>

          {/* Opening Hours List */}
          <div className="space-y-3">
            {windows.map((w, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-xl border border-white/10 bg-[#090B0F] p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-200">
                    Giờ mở cửa #{idx + 1}
                  </span>
                  {windows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setWindows((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-1 text-zinc-500 hover:bg-red-500/15 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {DAY_LABELS.map((d) => {
                    const active = w.daysOfWeek.includes(d.iso);
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => toggleDay(idx, d.iso)}
                        className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                          active
                            ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                            : 'border-white/10 bg-[#11151C] text-zinc-500'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Giờ mở cửa (TV tự sáng)</label>
                    <input
                      type="time"
                      value={w.startTime}
                      onChange={(e) => updateField(idx, 'startTime', e.target.value)}
                      required
                      className="min-h-[40px] w-full rounded-lg border border-white/12 bg-[#11151C] px-3 py-1.5 text-xs text-white outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Giờ đóng cửa (TV tự tối)</label>
                    <input
                      type="time"
                      value={w.endTime}
                      onChange={(e) => updateField(idx, 'endTime', e.target.value)}
                      required
                      className="min-h-[40px] w-full rounded-lg border border-white/12 bg-[#11151C] px-3 py-1.5 text-xs text-white outline-none focus:border-[#D4A853]"
                    />
                  </div>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setWindows((prev) => [
                  ...prev,
                  { daysOfWeek: [6, 7], startTime: '10:00', endTime: '21:00' },
                ])
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-white/15 px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:border-[#D4A853]/50 hover:text-[#F5DFAC]"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm khung giờ khác (ví dụ cuối tuần mở muộn hơn)
            </button>
          </div>

          <div className="flex justify-end gap-2 border-t border-white/8 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-white/12 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/5"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2 text-xs font-extrabold text-black hover:brightness-110 disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : 'Lưu Giờ Mở Cửa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
