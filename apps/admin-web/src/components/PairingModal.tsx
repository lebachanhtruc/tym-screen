'use client';

import { useState } from 'react';
import { X, Tv, Sparkles, CheckCircle2, RotateCw, Link2, ShieldCheck } from 'lucide-react';
import type { OrientationDeg, Playlist, Screen, Venue } from '@/lib/types';
import type { StudioLocale } from '@/lib/i18n';

const MODAL_COPY = {
  vi: {
    newTitle: 'Ghép Màn Hình TV Mới',
    newSubtitle: 'Nhập mã 6 ký tự hiển thị trên app TYM Screen ở màn hình TV',
    repairTitle: 'Ghép Lại Mã Cho TV Có Sẵn',
    repairSubtitle: 'Dùng khi vừa gỡ cài lại app hoặc thay TV Box / Fire Stick mới',
    tabNew: 'Ghép TV Mới',
    tabRepair: 'Ghép lại TV có sẵn',
    simTitle: 'Chưa mở TV thật bên cạnh?',
    simDesc: 'Bấm nút bên cạnh để tạo 1 TV giả lập sinh mã ghép 6 ký tự ngay.',
    simBtn: 'Sinh mã thử',
    simLoading: 'Đang tạo...',
    simReady: 'TV giả lập',
    simShowingCode: 'đang hiện mã:',
    codeLabel: 'Mã ghép 6 ký tự *',
    codePlaceholder: 'VD: KJK-Y6P',
    targetScreenLabel: 'Chọn chiếc TV cũ cần ghép lại *',
    preserveTitle: 'Giữ nguyên 100% cấu hình hiện tại',
    preserveDesc:
      'Tự động giữ nguyên tên TV, Bộ Nội Dung đang phát, giờ bật/ngủ, bảng khuyến mãi QR, lịch hẹn & dữ liệu thống kê — không tạo 2 thẻ TV bị trùng.',
    venueLabel: 'Thuộc Cửa Hàng / Địa Điểm *',
    nameLabel: 'Tên màn hình TV *',
    namePlaceholder: 'VD: TV Cửa Kính Dọc, TV Menu Trên Quầy...',
    orientationLabel: 'Góc xoay màn hình',
    orientationHint: '90° / 270° dùng cho TV treo dọc 9:16',
    playlistLabel: 'Bộ Nội Dung mặc định',
    playlistNone: '-- Chọn sau --',
    mutedLabel: 'Tắt tiếng mặc định (khuyên dùng cho TV cửa kính)',
    cancel: 'Hủy',
    submitNew: 'Xác nhận ghép TV',
    submitNewLoading: 'Đang ghép...',
    submitRepair: 'Xác nhận ghép lại TV',
    submitRepairLoading: 'Đang ghép lại...',
    errSim: 'Không tạo được TV giả lập',
    errSimNet: 'Lỗi kết nối khi tạo TV giả lập',
    errClaim: 'Ghép TV thất bại',
    errRepair: 'Ghép lại TV thất bại',
    errNet: 'Lỗi mạng khi gửi mã ghép TV',
  },
  fr: {
    newTitle: 'Jumeler une Nouvelle TV',
    newSubtitle: 'Saisissez le code à 6 caractères affiché sur l’app TYM Screen de la TV',
    repairTitle: 'Rejumeler une TV Existante',
    repairSubtitle: 'Idéal après une réinstallation d’app ou un remplacement de Fire Stick',
    tabNew: 'Nouvelle TV',
    tabRepair: 'Rejumeler TV existante',
    simTitle: 'Pas de vraie TV à proximité ?',
    simDesc: 'Générez une TV simulée avec un code à 6 caractères pour tester.',
    simBtn: 'Code test',
    simLoading: 'Création...',
    simReady: 'TV simulée',
    simShowingCode: 'affiche le code :',
    codeLabel: 'Code à 6 caractères *',
    codePlaceholder: 'Ex : KJK-Y6P',
    targetScreenLabel: 'Sélectionner la TV existante à remplacer *',
    preserveTitle: '100 % des réglages conservés',
    preserveDesc:
      'Conserve le nom, la boucle de contenu, les heures d’ouverture/veille, les promos QR, les horaires et les statistiques — sans créer de doublon.',
    venueLabel: 'Commerce / Emplacement *',
    nameLabel: 'Nom de l’écran TV *',
    namePlaceholder: 'Ex : TV Vitrine, Menu Comptoir...',
    orientationLabel: 'Rotation de l’écran',
    orientationHint: '90° / 270° pour une TV verticale 9:16',
    playlistLabel: 'Boucle par défaut',
    playlistNone: '-- Choisir plus tard --',
    mutedLabel: 'Son coupé par défaut (recommandé en vitrine)',
    cancel: 'Annuler',
    submitNew: 'Confirmer le jumelage',
    submitNewLoading: 'Jumelage...',
    submitRepair: 'Confirmer le rejumelage',
    submitRepairLoading: 'Rejumelage...',
    errSim: 'Impossible de créer la TV simulée',
    errSimNet: 'Erreur réseau lors de la simulation',
    errClaim: 'Échec du jumelage',
    errRepair: 'Échec du rejumelage',
    errNet: 'Erreur réseau lors de l’envoi du code',
  },
  en: {
    newTitle: 'Pair a New TV Screen',
    newSubtitle: 'Enter the 6-character code shown on the TYM Screen TV app',
    repairTitle: 'Re-pair an Existing TV',
    repairSubtitle: 'Use after reinstalling the TV app or swapping to a new Fire Stick / Box',
    tabNew: 'Pair New TV',
    tabRepair: 'Re-pair Existing TV',
    simTitle: 'No physical TV next to you?',
    simDesc: 'Spawn a simulated TV that generates a live 6-character pairing code.',
    simBtn: 'Generate Test Code',
    simLoading: 'Creating...',
    simReady: 'Simulated TV',
    simShowingCode: 'is showing code:',
    codeLabel: '6-Character Code *',
    codePlaceholder: 'e.g. KJK-Y6P',
    targetScreenLabel: 'Select existing TV slot to re-pair *',
    preserveTitle: '100% of settings preserved',
    preserveDesc:
      'Keeps the TV name, assigned loop, opening/sleep hours, QR overlays, schedules & playback stats — with zero duplicate screens.',
    venueLabel: 'Store / Location *',
    nameLabel: 'TV Screen Name *',
    namePlaceholder: 'e.g. Front Window TV, Counter Menu...',
    orientationLabel: 'Screen Rotation',
    orientationHint: '90° / 270° for vertical 9:16 displays',
    playlistLabel: 'Default TV Loop',
    playlistNone: '-- Choose later --',
    mutedLabel: 'Mute audio by default (recommended for storefronts)',
    cancel: 'Cancel',
    submitNew: 'Confirm & Pair TV',
    submitNewLoading: 'Pairing...',
    submitRepair: 'Confirm Re-pair',
    submitRepairLoading: 'Re-pairing...',
    errSim: 'Could not create simulated TV',
    errSimNet: 'Connection error creating simulated TV',
    errClaim: 'TV pairing failed',
    errRepair: 'TV re-pair failed',
    errNet: 'Network error while pairing TV',
  },
} as const;

export function PairingModal({
  venues,
  playlists,
  screens = [],
  initialRepairScreen = null,
  locale = 'vi',
  onClose,
  onSuccess,
}: {
  venues: Venue[];
  playlists: Playlist[];
  screens?: Screen[];
  initialRepairScreen?: Screen | null;
  locale?: StudioLocale;
  onClose: () => void;
  onSuccess: (mode: 'new' | 'repair', screenName?: string) => Promise<void>;
}) {
  const copy = MODAL_COPY[locale];
  const [mode, setMode] = useState<'new' | 'repair'>(initialRepairScreen ? 'repair' : 'new');
  const [repairScreenId, setRepairScreenId] = useState(
    initialRepairScreen?.id ?? screens[0]?.id ?? ''
  );
  const [pairingCode, setPairingCode] = useState('');
  const [venueId, setVenueId] = useState(venues[0]?.id ?? '');
  const [name, setName] = useState('');
  const [orientationDeg, setOrientationDeg] = useState<OrientationDeg>(0);
  const [defaultPlaylistId, setDefaultPlaylistId] = useState(playlists[0]?.id ?? '');
  const [muted, setMuted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [simDeviceInfo, setSimDeviceInfo] = useState<{ uuid: string; code: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedRepairScreen = screens.find((s) => s.id === repairScreenId) ?? null;

  async function handleSimulateTv() {
    setSimulating(true);
    setError(null);
    try {
      const uuid = `sim-tcl-tv-${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetch('/api/devices/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceUuid: uuid, appVersion: '1.9.0-sim' }),
      });
      const data = (await res.json()) as { pairingCode?: string; error?: string };
      if (!res.ok || !data.pairingCode) {
        setError(data.error || copy.errSim);
        return;
      }
      setSimDeviceInfo({ uuid, code: data.pairingCode });
      setPairingCode(data.pairingCode);
      if (mode === 'new' && !name) setName('TV Quầy Thu Ngân (Demo)');
    } catch {
      setError(copy.errSimNet);
    } finally {
      setSimulating(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'repair') {
        if (!repairScreenId) {
          setError(copy.errRepair);
          return;
        }
        const res = await fetch(`/api/screens/${repairScreenId}/repair`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pairingCode }),
        });
        const data = (await res.json()) as { screen?: Screen; error?: string };
        if (!res.ok) {
          setError(data.error || copy.errRepair);
          return;
        }
        await onSuccess('repair', data.screen?.name ?? selectedRepairScreen?.name);
        onClose();
        return;
      }

      const res = await fetch('/api/screens/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pairingCode,
          venueId,
          name,
          orientationDeg,
          defaultPlaylistId: defaultPlaylistId || null,
          muted,
        }),
      });
      const data = (await res.json()) as { screen?: Screen; error?: string };
      if (!res.ok) {
        setError(data.error || copy.errClaim);
        return;
      }
      await onSuccess('new', data.screen?.name ?? name);
      onClose();
    } catch {
      setError(copy.errNet);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/12 bg-[#11151C] p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#D4A853]">
              {mode === 'repair' ? <Link2 className="h-5 w-5" /> : <Tv className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                {mode === 'repair' ? copy.repairTitle : copy.newTitle}
              </h2>
              <p className="text-xs text-zinc-400">
                {mode === 'repair' ? copy.repairSubtitle : copy.newSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher: Pair New TV vs Re-pair Existing TV */}
        {screens.length > 0 && (
          <div
            role="tablist"
            className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#090B0F] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'new'}
              onClick={() => {
                setMode('new');
                setError(null);
              }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                mode === 'new'
                  ? 'bg-[#D4A853] text-black shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Tv className="h-3.5 w-3.5" />
              {copy.tabNew}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'repair'}
              onClick={() => {
                setMode('repair');
                if (!repairScreenId && screens[0]) setRepairScreenId(screens[0].id);
                setError(null);
              }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                mode === 'repair'
                  ? 'bg-[#D4A853] text-black shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              {copy.tabRepair}
            </button>
          </div>
        )}

        {/* Built-in simulator helper */}
        <div className="mb-4 rounded-xl border border-[#D4A853]/25 bg-[#D4A853]/8 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-semibold text-[#E8C77B]">{copy.simTitle}</p>
              <p className="mt-0.5 text-zinc-400">{copy.simDesc}</p>
            </div>
            <button
              type="button"
              onClick={handleSimulateTv}
              disabled={simulating}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#D4A853]/40 bg-[#D4A853]/15 px-3 py-1.5 text-xs font-semibold text-[#F5DFAC] transition hover:bg-[#D4A853]/25 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {simulating ? copy.simLoading : copy.simBtn}
            </button>
          </div>
          {simDeviceInfo && (
            <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-black/40 px-3 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {copy.simReady} <code>{simDeviceInfo.uuid}</code> {copy.simShowingCode}{' '}
                <strong className="tracking-widest text-white">{simDeviceInfo.code}</strong>
              </span>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'repair' ? (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  {copy.targetScreenLabel}
                </label>
                <select
                  value={repairScreenId}
                  onChange={(e) => setRepairScreenId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm font-semibold text-white outline-none focus:border-[#D4A853]"
                >
                  {screens.map((sc) => {
                    const vName = venues.find((v) => v.id === sc.venueId)?.name;
                    return (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                        {vName ? ` · ${vName}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  {copy.codeLabel}
                </label>
                <input
                  type="text"
                  value={pairingCode}
                  onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
                  placeholder={copy.codePlaceholder}
                  autoFocus
                  required
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-3 text-center font-mono text-xl font-bold tracking-[0.22em] text-[#E8C77B] uppercase placeholder-zinc-600 outline-none focus:border-[#D4A853]"
                />
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3 text-xs text-emerald-200">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <p className="font-bold text-emerald-200">{copy.preserveTitle}</p>
                  <p className="mt-0.5 leading-relaxed text-zinc-300">{copy.preserveDesc}</p>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    {copy.codeLabel}
                  </label>
                  <input
                    type="text"
                    value={pairingCode}
                    onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
                    placeholder={copy.codePlaceholder}
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 font-mono text-base font-bold tracking-widest text-[#E8C77B] uppercase placeholder-zinc-600 outline-none focus:border-[#D4A853]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    {copy.venueLabel}
                  </label>
                  <select
                    value={venueId}
                    onChange={(e) => setVenueId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2.5 text-sm text-white outline-none focus:border-[#D4A853]"
                  >
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  {copy.nameLabel}
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={copy.namePlaceholder}
                  required
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <RotateCw className="h-3.5 w-3.5 text-[#D4A853]" />
                    {copy.orientationLabel}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([0, 90, 180, 270] as OrientationDeg[]).map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setOrientationDeg(deg)}
                        className={`rounded-lg border py-2 text-xs font-semibold transition ${
                          orientationDeg === deg
                            ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                            : 'border-white/10 bg-[#090B0F] text-zinc-400 hover:border-white/25'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500">{copy.orientationHint}</p>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    {copy.playlistLabel}
                  </label>
                  <select
                    value={defaultPlaylistId}
                    onChange={(e) => setDefaultPlaylistId(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2.5 text-sm text-white outline-none focus:border-[#D4A853]"
                  >
                    <option value="">{copy.playlistNone}</option>
                    {playlists.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={muted}
                      onChange={(e) => setMuted(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-black accent-[#D4A853]"
                    />
                    {copy.mutedLabel}
                  </label>
                </div>
              </div>
            </>
          )}

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/12 px-4 py-2.5 text-xs font-semibold text-zinc-300 transition hover:bg-white/5"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2.5 text-xs font-bold text-black shadow-lg shadow-[#D4A853]/15 transition hover:brightness-110 disabled:opacity-50"
            >
              {mode === 'repair'
                ? submitting
                  ? copy.submitRepairLoading
                  : copy.submitRepair
                : submitting
                  ? copy.submitNewLoading
                  : copy.submitNew}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
