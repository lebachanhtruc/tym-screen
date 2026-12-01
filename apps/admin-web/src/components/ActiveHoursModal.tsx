'use client';

import { useState } from 'react';
import { Moon, Sun, Plus, Trash2, X, Sparkles } from 'lucide-react';
import type { ActiveHoursConfig, ActiveHoursWindow, Screen } from '@/lib/types';
import type { StudioLocale } from '@/lib/i18n';

const HOURS_COPY = {
  vi: {
    days: [
      { iso: 1, label: 'T2' },
      { iso: 2, label: 'T3' },
      { iso: 3, label: 'T4' },
      { iso: 4, label: 'T5' },
      { iso: 5, label: 'T6' },
      { iso: 6, label: 'T7' },
      { iso: 7, label: 'CN' },
    ],
    title: 'Giờ Mở Cửa & Tự Tắt TV Ban Đêm',
    tzPrefix: 'Múi giờ',
    closeAria: 'Đóng',
    statusOn: 'TV tự tối màn hình khi cửa hàng đóng cửa',
    statusOff: 'TV đang mở liên tục 24/7',
    statusDesc:
      'Chọn giờ cửa hàng mở và giờ đóng cửa. Hết giờ bán, TV tự tối màn hình tiết kiệm điện và bảo vệ TV — sáng hôm sau tự sáng lại đúng giờ!',
    toggleOn: 'Đang BẬT',
    toggleOff: 'Đang TẮT',
    presetTitle: 'Chọn nhanh theo mô hình cửa hàng (bấm 1 chạm):',
    preset1: 'Tiệm Nail / Spa / Shop (Cả tuần · 09:30–19:30)',
    preset2: 'Tiệm bánh / Café (T4–CN · 10:25–20:05)',
    preset3: 'Nhà hàng / Dịch vụ tối (Cả tuần · 10:30–22:00)',
    windowLabel: 'Giờ mở cửa',
    openLabel: 'Giờ mở cửa (TV tự sáng)',
    closeLabel: 'Giờ đóng cửa (TV tự tối)',
    addWindow: 'Thêm khung giờ khác (ví dụ cuối tuần mở muộn hơn)',
    cancel: 'Hủy',
    saving: 'Đang lưu...',
    save: 'Lưu Giờ Mở Cửa',
  },
  fr: {
    days: [
      { iso: 1, label: 'Lun' },
      { iso: 2, label: 'Mar' },
      { iso: 3, label: 'Mer' },
      { iso: 4, label: 'Jeu' },
      { iso: 5, label: 'Ven' },
      { iso: 6, label: 'Sam' },
      { iso: 7, label: 'Dim' },
    ],
    title: 'Heures d’ouverture & Veille TV',
    tzPrefix: 'Fuseau',
    closeAria: 'Fermer',
    statusOn: 'La TV passe en veille après la fermeture',
    statusOff: 'La TV reste allumée 24 h / 24',
    statusDesc:
      'Choisissez vos heures d’ouverture. Après la fermeture, l’écran s’assombrit automatiquement pour économiser l’énergie et se rallume le lendemain matin !',
    toggleOn: 'ACTIVÉ',
    toggleOff: 'DÉSACTIVÉ',
    presetTitle: 'Modèles rapides en 1 clic :',
    preset1: 'Salon / Spa / Boutique (Tous les jours · 09:30–19:30)',
    preset2: 'Boulangerie / Café (Mer–Dim · 10:25–20:05)',
    preset3: 'Resto / Soirée (Tous les jours · 10:30–22:00)',
    windowLabel: 'Plage horaire',
    openLabel: 'Ouverture (TV s’allume)',
    closeLabel: 'Fermeture (TV en veille)',
    addWindow: 'Ajouter une autre plage (ex. horaire de fin de semaine)',
    cancel: 'Annuler',
    saving: 'Enregistrement...',
    save: 'Enregistrer les heures',
  },
  en: {
    days: [
      { iso: 1, label: 'Mon' },
      { iso: 2, label: 'Tue' },
      { iso: 3, label: 'Wed' },
      { iso: 4, label: 'Thu' },
      { iso: 5, label: 'Fri' },
      { iso: 6, label: 'Sat' },
      { iso: 7, label: 'Sun' },
    ],
    title: 'Opening Hours & Night TV Sleep',
    tzPrefix: 'Timezone',
    closeAria: 'Close',
    statusOn: 'TV auto-sleeps after closing time',
    statusOff: 'TV plays continuously 24/7',
    statusDesc:
      'Set your store opening and closing hours once. After closing, your TV dims automatically to save power and wakes up right on schedule!',
    toggleOn: 'ON',
    toggleOff: 'OFF',
    presetTitle: '1-tap schedule presets:',
    preset1: 'Nail Salon / Spa / Retail (Daily · 09:30–19:30)',
    preset2: 'Bakery / Café (Wed–Sun · 10:25–20:05)',
    preset3: 'Restaurant / Late Hours (Daily · 10:30–22:00)',
    windowLabel: 'Opening Hours',
    openLabel: 'Opening time (TV wakes)',
    closeLabel: 'Closing time (TV sleeps)',
    addWindow: 'Add another schedule (e.g. weekend hours)',
    cancel: 'Cancel',
    saving: 'Saving...',
    save: 'Save Opening Hours',
  },
} as const;

const BAKERY_STANDARD_PRESET: ActiveHoursConfig = {
  enabled: true,
  windows: [
    { daysOfWeek: [3, 4, 5, 6, 7], startTime: '10:25', endTime: '20:05' },
  ],
};

export function ActiveHoursModal({
  screen,
  timezone,
  locale = 'vi',
  onClose,
  onSave,
}: {
  screen: Screen;
  timezone: string;
  locale?: StudioLocale;
  onClose: () => void;
  onSave: (config: ActiveHoursConfig) => Promise<void>;
}) {
  const copy = HOURS_COPY[locale];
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
              <h2 className="text-base font-extrabold text-white">{copy.title}</h2>
              <p className="text-xs text-zinc-400">
                {screen.name} · {copy.tzPrefix} {timezone}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeAria}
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
                {enabled ? copy.statusOn : copy.statusOff}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
                {copy.statusDesc}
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
              {enabled ? copy.toggleOn : copy.toggleOff}
            </button>
          </div>

          {/* 1-Click Business Hour Presets */}
          <div className="space-y-2 rounded-xl border border-[#D4A853]/25 bg-[#D4A853]/8 p-3.5 text-xs">
            <span className="flex items-center gap-1.5 font-bold text-[#E8C77B]">
              <Sparkles className="h-3.5 w-3.5" />
              {copy.presetTitle}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setEnabled(true);
                  setWindows([
                    { daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startTime: '09:30', endTime: '19:30' },
                  ]);
                }}
                className="rounded-lg border border-[#D4A853]/40 bg-[#11151C] px-2.5 py-1.5 text-xs font-semibold text-[#F5DFAC] hover:bg-[#D4A853]/20"
              >
                {copy.preset1}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEnabled(true);
                  setWindows([
                    { daysOfWeek: [3, 4, 5, 6, 7], startTime: '10:25', endTime: '20:05' },
                  ]);
                }}
                className="rounded-lg border border-white/12 bg-[#11151C] px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#D4A853]/40"
              >
                {copy.preset2}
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
                {copy.preset3}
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
                    {copy.windowLabel} #{idx + 1}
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
                  {copy.days.map((d) => {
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
                    <label className="mb-1 block text-xs text-zinc-400">{copy.openLabel}</label>
                    <input
                      type="time"
                      value={w.startTime}
                      onChange={(e) => updateField(idx, 'startTime', e.target.value)}
                      required
                      className="min-h-[40px] w-full rounded-lg border border-white/12 bg-[#11151C] px-3 py-1.5 text-xs text-white outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">{copy.closeLabel}</label>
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
              {copy.addWindow}
            </button>
          </div>

          <div className="flex justify-end gap-2 border-t border-white/8 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-white/12 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/5"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2 text-xs font-extrabold text-black hover:brightness-110 disabled:opacity-50"
            >
              {saving ? copy.saving : copy.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
