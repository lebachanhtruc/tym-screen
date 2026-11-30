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

const PATISSERIE_DZUNG_PRESET: ActiveHoursConfig = {
  enabled: true,
  windows: [
    { daysOfWeek: [3, 4, 5, 6, 7], startTime: '10:25', endTime: '20:05' },
    { daysOfWeek: [1, 2], startTime: '12:00', endTime: '12:05' },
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
    windows: PATISSERIE_DZUNG_PRESET.windows.map((w) => ({ ...w, daysOfWeek: [...w.daysOfWeek] })),
  };

  const [enabled, setEnabled] = useState(initial.enabled);
  const [windows, setWindows] = useState<ActiveHoursWindow[]>(
    initial.windows.length > 0
      ? initial.windows
      : [{ daysOfWeek: [3, 4, 5, 6, 7], startTime: '10:25', endTime: '20:05' }]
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/12 bg-[#11151C] p-6 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
              <Moon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Lịch Ngủ Đen Màn Hình (Giảm Tải Tấm Nền)
              </h2>
              <p className="text-xs text-zinc-400">
                {screen.name} · Múi giờ <code>{timezone}</code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Master switch */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#090B0F] p-4">
            <div>
              <p className="text-xs font-bold text-white">
                {enabled
                  ? 'Đang bật chế độ Ngủ Đen ngoài khung giờ hoạt động'
                  : 'Đang chạy 24/7 (chưa bật ngủ đen theo giờ)'}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Ngoài giờ bên dưới, TV tự dừng giải mã video 4K, phủ đen tuyền #000000 và giảm sáng
                tối thiểu (vẫn giữ Wi-Fi để tự thức đúng giờ).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEnabled((v) => !v)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                enabled
                  ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
                  : 'border-white/15 bg-zinc-900 text-zinc-400'
              }`}
            >
              {enabled ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              {enabled ? 'Đang BẬT' : 'Đang TẮT'}
            </button>
          </div>

          {/* White-Label Quick Presets */}
          <div className="rounded-xl border border-[#D4A853]/25 bg-[#D4A853]/8 p-3.5 space-y-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#E8C77B]">
              <Sparkles className="h-3.5 w-3.5" />
              Chọn nhanh mẫu giờ mở cửa phổ biến:
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setEnabled(true);
                  setWindows(
                    PATISSERIE_DZUNG_PRESET.windows.map((w) => ({
                      ...w,
                      daysOfWeek: [...w.daysOfWeek],
                    }))
                  );
                }}
                className="rounded-lg border border-[#D4A853]/40 bg-[#11151C] px-2.5 py-1.5 text-xs font-semibold text-[#F5DFAC] hover:bg-[#D4A853]/20"
              >
                Tiệm bánh / Quán ăn (T4–CN 10:25–20:05)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEnabled(true);
                  setWindows([{ daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startTime: '07:00', endTime: '19:00' }]);
                }}
                className="rounded-lg border border-white/12 bg-[#11151C] px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#D4A853]/40"
              >
                Café sáng (Cả tuần 07:00–19:00)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEnabled(true);
                  setWindows([{ daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startTime: '10:30', endTime: '22:00' }]);
                }}
                className="rounded-lg border border-white/12 bg-[#11151C] px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#D4A853]/40"
              >
                Nhà hàng tối (Cả tuần 10:30–22:00)
              </button>
            </div>
          </div>

          {/* Windows list */}
          <div className="space-y-3">
            {windows.map((w, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-white/10 bg-[#090B0F] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-300">
                    Khung giờ sáng màn hình #{idx + 1}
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
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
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
                    <label className="mb-1 block text-[11px] text-zinc-400">Giờ bật sáng</label>
                    <input
                      type="time"
                      value={w.startTime}
                      onChange={(e) => updateField(idx, 'startTime', e.target.value)}
                      required
                      className="w-full rounded-lg border border-white/12 bg-[#11151C] px-3 py-1.5 text-xs text-white outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">Giờ ngủ đen</label>
                    <input
                      type="time"
                      value={w.endTime}
                      onChange={(e) => updateField(idx, 'endTime', e.target.value)}
                      required
                      className="w-full rounded-lg border border-white/12 bg-[#11151C] px-3 py-1.5 text-xs text-white outline-none focus:border-[#D4A853]"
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
                  { daysOfWeek: [1, 2], startTime: '12:00', endTime: '12:05' },
                ])
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-white/15 px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-[#D4A853]/50 hover:text-[#F5DFAC]"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm khung giờ khác (VD: ngày nghỉ bật 5 phút)
            </button>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/12 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/5"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2 text-xs font-bold text-black shadow-lg shadow-[#D4A853]/15 transition hover:brightness-110 disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : 'Lưu & Đồng Bộ Xuống TV'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
