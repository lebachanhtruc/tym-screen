'use client';

import { useState } from 'react';
import { X, Tv, Sparkles, CheckCircle2, RotateCw } from 'lucide-react';
import type { OrientationDeg, Playlist, Venue } from '@/lib/types';

export function PairingModal({
  venues,
  playlists,
  onClose,
  onSuccess,
}: {
  venues: Venue[];
  playlists: Playlist[];
  onClose: () => void;
  onSuccess: () => Promise<void>;
}) {
  const [pairingCode, setPairingCode] = useState('');
  const [venueId, setVenueId] = useState(venues[0]?.id ?? '');
  const [name, setName] = useState('');
  const [orientationDeg, setOrientationDeg] = useState<OrientationDeg>(90);
  const [defaultPlaylistId, setDefaultPlaylistId] = useState(playlists[0]?.id ?? '');
  const [muted, setMuted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [simDeviceInfo, setSimDeviceInfo] = useState<{ uuid: string; code: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSimulateTv() {
    setSimulating(true);
    setError(null);
    try {
      const uuid = `sim-tcl-tv-${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetch('/api/devices/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceUuid: uuid, appVersion: '1.0.0-sim' }),
      });
      const data = (await res.json()) as { pairingCode?: string; error?: string };
      if (!res.ok || !data.pairingCode) {
        setError(data.error || 'Không tạo được TV giả lập');
        return;
      }
      setSimDeviceInfo({ uuid, code: data.pairingCode });
      setPairingCode(data.pairingCode);
      if (!name) setName('TV Quầy Thu Ngân (Demo)');
    } catch {
      setError('Lỗi kết nối khi tạo TV giả lập');
    } finally {
      setSimulating(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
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
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Ghép TV thất bại');
        return;
      }
      await onSuccess();
      onClose();
    } catch {
      setError('Lỗi mạng khi ghép TV');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-white/12 bg-[#11151C] p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#D4A853]">
              <Tv className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Ghép Màn Hình TV Mới</h2>
              <p className="text-xs text-zinc-400">
                Nhập mã 6 ký tự hiển thị trên app TYM Screen ở màn hình TV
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

        {/* Built-in simulator helper */}
        <div className="mb-5 rounded-xl border border-[#D4A853]/25 bg-[#D4A853]/8 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-semibold text-[#E8C77B]">Chưa mở TV thật bên cạnh?</p>
              <p className="mt-0.5 text-zinc-400">
                Bấm nút bên cạnh để tạo 1 TV TCL giả lập sinh mã ghép 6 ký tự ngay.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSimulateTv}
              disabled={simulating}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#D4A853]/40 bg-[#D4A853]/15 px-3 py-1.5 text-xs font-semibold text-[#F5DFAC] transition hover:bg-[#D4A853]/25 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {simulating ? 'Đang tạo...' : 'Sinh mã thử'}
            </button>
          </div>
          {simDeviceInfo && (
            <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-black/40 px-3 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                TV giả lập <code>{simDeviceInfo.uuid}</code> đang hiện mã:{' '}
                <strong className="tracking-widest text-white">{simDeviceInfo.code}</strong>
              </span>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Mã ghép 6 ký tự *
              </label>
              <input
                type="text"
                value={pairingCode}
                onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
                placeholder="VD: K9P-4M2"
                required
                className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 font-mono text-base font-bold tracking-widest text-[#E8C77B] uppercase placeholder-zinc-600 outline-none focus:border-[#D4A853]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Thuộc Quán / Địa Điểm *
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
              Tên màn hình TV *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: TV Cửa Kính Dọc, TV Menu Trên Quầy..."
              required
              className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                <RotateCw className="h-3.5 w-3.5 text-[#D4A853]" />
                Góc xoay màn hình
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
              <p className="mt-1 text-[11px] text-zinc-500">
                90° / 270° dùng cho TV treo dọc 9:16
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Playlist mặc định
              </label>
              <select
                value={defaultPlaylistId}
                onChange={(e) => setDefaultPlaylistId(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2.5 text-sm text-white outline-none focus:border-[#D4A853]"
              >
                <option value="">-- Chọn sau --</option>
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
                Tắt tiếng mặc định (khuyên dùng cho TV cửa kính)
              </label>
            </div>
          </div>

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
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2.5 text-xs font-bold text-black shadow-lg shadow-[#D4A853]/15 transition hover:brightness-110 disabled:opacity-50"
            >
              {submitting ? 'Đang ghép...' : 'Xác nhận ghép TV'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
