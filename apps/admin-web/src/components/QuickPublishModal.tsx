'use client';

import { useRef, useState } from 'react';
import {
  UploadCloud,
  Tv,
  CheckCircle2,
  X,
  Loader2,
  Film,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import type { MediaAsset, Playlist, Screen, Venue } from '@/lib/types';
import type { StudioLocale } from '@/lib/i18n';

const QP_COPY = {
  vi: {
    title: 'Đưa Video / Ảnh Mới Lên TV',
    subtitle: 'Chỉ cần chọn file & bấm nút — hệ thống tự xếp vào danh sách và đẩy thẳng xuống TV.',
    pickScreen: '1. Chọn màn hình TV muốn phát',
    uploadTab: 'Tải từ máy / điện thoại',
    libraryTab: 'Chọn có sẵn',
    dropTitle: 'Bấm để chọn Video MP4 hoặc Ảnh Poster',
    dropSub: 'Khuyên dùng video dưới 100 MB để TV tải xuống nhanh',
    changeFile: 'Bấm để đổi file khác',
    modeLabel: 'Cách phát trên',
    appendTitle: 'Phát nối tiếp cùng menu cũ',
    appendDesc: 'Giữ nguyên các video đang có và thêm video mới vào vòng lặp.',
    replaceTitle: 'Chỉ phát riêng video/ảnh này',
    replaceDesc: 'Thay thế danh sách hiện tại để chiếu lặp duy nhất nội dung vừa chọn.',
    cancel: 'Hủy',
    pushNow: 'Đưa Lên TV Ngay',
    pushing: 'Đang đẩy lên TV...',
  },
  fr: {
    title: 'Publier une vidéo ou affiche sur la TV',
    subtitle: 'Choisissez votre fichier et cliquez — le système l’ajoute et l’envoie automatiquement à la TV.',
    pickScreen: '1. Choisir l’écran TV cible',
    uploadTab: 'Téléverser un fichier',
    libraryTab: 'Bibliothèque',
    dropTitle: 'Appuyez pour choisir une vidéo MP4 ou affiche',
    dropSub: 'Recommandé : vidéo sous 100 Mo pour une synchro rapide',
    changeFile: 'Appuyez pour changer de fichier',
    modeLabel: 'Mode de diffusion sur',
    appendTitle: 'Ajouter à la suite du menu actuel',
    appendDesc: 'Conserve vos vidéos actuelles et ajoute celle-ci dans la boucle.',
    replaceTitle: 'Diffuser uniquement ce fichier',
    replaceDesc: 'Remplace la playlist actuelle par ce seul contenu en boucle.',
    cancel: 'Annuler',
    pushNow: 'Publier sur la TV',
    pushing: 'Envoi vers la TV...',
  },
  en: {
    title: 'Push New Video / Poster to TV',
    subtitle: 'Just pick a file & click — we automatically organize the playlist and sync your TV.',
    pickScreen: '1. Select target TV screen',
    uploadTab: 'Upload from device',
    libraryTab: 'Pick from library',
    dropTitle: 'Tap to choose an MP4 Video or Poster Image',
    dropSub: 'Recommended: videos under 100 MB for fast offline caching',
    changeFile: 'Tap to pick another file',
    modeLabel: 'Playback mode on',
    appendTitle: 'Add to current menu loop',
    appendDesc: 'Keep existing clips and append this new item into rotation.',
    replaceTitle: 'Play only this video/poster',
    replaceDesc: 'Replace the current playlist to loop only this item.',
    cancel: 'Cancel',
    pushNow: 'Push to TV Now',
    pushing: 'Pushing to TV...',
  },
} as const;

async function computeSha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function probeMediaMetadata(file: File): Promise<{
  durationSec: number;
  width: number | null;
  height: number | null;
}> {
  if (file.type.startsWith('video/')) {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      const url = URL.createObjectURL(file);
      video.onloadedmetadata = () => {
        const durationSec = Math.max(1, Math.round(video.duration || 15));
        const width = video.videoWidth || null;
        const height = video.videoHeight || null;
        URL.revokeObjectURL(url);
        resolve({ durationSec, width, height });
      };
      video.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({ durationSec: 15, width: null, height: null });
      };
      video.src = url;
    });
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const width = img.naturalWidth || null;
      const height = img.naturalHeight || null;
      URL.revokeObjectURL(url);
      resolve({ durationSec: 10, width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ durationSec: 10, width: null, height: null });
    };
    img.src = url;
  });
}

function uploadWithProgress(url: string, file: File, onPct: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onPct(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onPct(100);
        resolve();
      } else {
        reject(new Error(`Tải file lên thất bại (HTTP ${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('Lỗi mạng khi tải file lên.'));
    xhr.send(file);
  });
}

interface Props {
  screens: Screen[];
  venues: Venue[];
  mediaAssets: MediaAsset[];
  playlists: Playlist[];
  initialScreenId?: string;
  initialMediaId?: string;
  locale?: StudioLocale;
  onClose: () => void;
  onPublished: (message: string) => Promise<void>;
}

/**
 * Guided 1-Flow "Đưa Video / Ảnh Lên TV Ngay" Wizard.
 * Eliminates the confusing 3-tab jump (Media -> Playlist -> Screen) for restaurant owners & new admins.
 */
export function QuickPublishModal({
  screens,
  venues,
  mediaAssets,
  playlists,
  initialScreenId,
  initialMediaId,
  locale = 'vi',
  onClose,
  onPublished,
}: Props) {
  const copy = QP_COPY[locale];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [targetScreenId, setTargetScreenId] = useState(initialScreenId || screens[0]?.id || '');
  const [sourceMode, setSourceMode] = useState<'upload' | 'library'>(
    initialMediaId ? 'library' : 'upload'
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedMediaId, setSelectedMediaId] = useState<string>(
    initialMediaId || mediaAssets[0]?.id || ''
  );
  const [publishMode, setPublishMode] = useState<'append' | 'replace'>('append');
  const [busy, setBusy] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [stepMsg, setStepMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const targetScreen = screens.find((s) => s.id === targetScreenId) ?? screens[0] ?? null;

  async function handlePublish() {
    if (!targetScreen) {
      setError('Chưa có màn hình TV nào được ghép. Hãy ghép TV trước nhé.');
      return;
    }
    if (sourceMode === 'upload' && !selectedFile) {
      setError('Vui lòng chọn 1 video (.mp4) hoặc ảnh (.jpg/.png) từ máy của bạn.');
      return;
    }
    if (sourceMode === 'library' && !selectedMediaId) {
      setError('Vui lòng chọn 1 video/ảnh có sẵn trong thư viện.');
      return;
    }

    setBusy(true);
    setError(null);
    setProgressPct(0);

    try {
      let mediaIdToPlay = selectedMediaId;
      let mediaDuration = mediaAssets.find((m) => m.id === selectedMediaId)?.durationSec ?? 15;
      let mediaTitle = mediaAssets.find((m) => m.id === selectedMediaId)?.title ?? 'Video mới';

      // 1. Upload new file if chosen
      if (sourceMode === 'upload' && selectedFile) {
        if (selectedFile.size > 250 * 1024 * 1024) {
          throw new Error('File quá nặng (> 250 MB). Vui lòng dùng video MP4 dưới 100 MB để TV chạy mượt.');
        }
        setStepMsg('Đang kiểm tra video/ảnh...');
        const [sha256, meta] = await Promise.all([
          computeSha256Hex(selectedFile),
          probeMediaMetadata(selectedFile),
        ]);
        const venueObj = venues.find((v) => v.id === targetScreen.venueId);

        const presignRes = await fetch('/api/media/presign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: selectedFile.name,
            mimeType: selectedFile.type,
            venueSlug: venueObj?.name || 'tym-agency',
          }),
        });
        const presign = (await presignRes.json()) as {
          r2Key?: string;
          uploadUrl?: string;
          publicUrl?: string;
          error?: string;
        };
        if (!presignRes.ok || !presign.uploadUrl || !presign.r2Key || !presign.publicUrl) {
          throw new Error(presign.error || 'Không tạo được đường dẫn tải lên.');
        }

        setStepMsg(`Đang tải "${selectedFile.name}" lên máy chủ...`);
        await uploadWithProgress(presign.uploadUrl, selectedFile, setProgressPct);

        setStepMsg('Đang lưu vào thư viện của quán...');
        const cleanTitle = selectedFile.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        const regRes = await fetch('/api/media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            venueId: targetScreen.venueId ?? venues[0]?.id ?? null,
            title: cleanTitle,
            mediaType: selectedFile.type.startsWith('video/') ? 'video' : 'image',
            mimeType: selectedFile.type,
            r2Key: presign.r2Key,
            publicUrl: presign.publicUrl,
            sha256,
            fileSizeBytes: selectedFile.size,
            durationSec: meta.durationSec,
            width: meta.width,
            height: meta.height,
          }),
        });
        const reg = (await regRes.json()) as { asset?: MediaAsset; error?: string };
        if (!regRes.ok || !reg.asset) {
          throw new Error(reg.error || 'Lưu thông tin video thất bại.');
        }
        mediaIdToPlay = reg.asset.id;
        mediaDuration = reg.asset.durationSec;
        mediaTitle = reg.asset.title;
      }

      // 2. Attach to TV's active Playlist (or auto-create one if TV has none)
      setStepMsg(`Đang cập nhật danh sách phát cho ${targetScreen.name}...`);
      let playlistId = targetScreen.defaultPlaylistId;
      let existingItems: { mediaId: string; durationSec: number }[] = [];

      if (playlistId) {
        const pl = playlists.find((p) => p.id === playlistId);
        if (pl) {
          existingItems = pl.items
            .slice()
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((it) => ({
              mediaId: it.mediaId,
              durationSec: it.durationSec ?? 15,
            }));
        } else {
          playlistId = null;
        }
      }

      if (!playlistId) {
        const createRes = await fetch('/api/playlists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: `Danh sách phát · ${targetScreen.name}`,
            venueId: targetScreen.venueId ?? venues[0]?.id ?? null,
          }),
        });
        const created = (await createRes.json()) as { playlist?: Playlist; error?: string };
        if (!createRes.ok || !created.playlist) {
          throw new Error(created.error || 'Không tạo được danh sách phát mới.');
        }
        playlistId = created.playlist.id;
      }

      const nextItems =
        publishMode === 'replace'
          ? [{ mediaId: mediaIdToPlay, durationSec: mediaDuration }]
          : [...existingItems, { mediaId: mediaIdToPlay, durationSec: mediaDuration }];

      const patchPlRes = await fetch('/api/playlists', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playlistId, items: nextItems }),
      });
      if (!patchPlRes.ok) {
        const err = (await patchPlRes.json()) as { error?: string };
        throw new Error(err.error || 'Không cập nhật được danh sách phát.');
      }

      // 3. Assign playlist & bump screen so TV downloads immediately
      const screenRes = await fetch(`/api/screens/${targetScreen.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultPlaylistId: playlistId, forceBump: true }),
      });
      if (!screenRes.ok) {
        const err = (await screenRes.json()) as { error?: string };
        throw new Error(err.error || 'Không gửi được lệnh phát xuống TV.');
      }

      await onPublished(
        `Đã đưa "${mediaTitle}" lên ${targetScreen.name}! TV sẽ tự tải và phát trong dưới 1 phút.`
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Có lỗi xảy ra khi đưa nội dung lên TV.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      onClick={() => !busy && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#D4A853]/40 bg-[#11151C] p-5 shadow-2xl sm:p-6 space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#D4A853] to-[#B98B35] text-black shadow-lg shadow-[#D4A853]/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">{copy.title}</h2>
              <p className="text-xs text-zinc-400">{copy.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step 1: Choose TV (if multiple) */}
        {screens.length > 1 && (
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-200">
              <Tv className="h-3.5 w-3.5 text-[#D4A853]" />
              {copy.pickScreen}
            </label>
            <select
              value={targetScreenId}
              onChange={(e) => setTargetScreenId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2 text-xs font-semibold text-white outline-none focus:border-[#D4A853]"
            >
              {screens.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Step 2: Upload New vs Pick Existing */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#090B0F] p-1">
            <button
              type="button"
              onClick={() => setSourceMode('upload')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                sourceMode === 'upload'
                  ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <UploadCloud className="h-4 w-4" />
              {copy.uploadTab}
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('library')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                sourceMode === 'library'
                  ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Film className="h-4 w-4" />
              {copy.libraryTab} ({mediaAssets.length})
            </button>
          </div>

          {sourceMode === 'upload' ? (
            <div
              onClick={() => !busy && fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-7 text-center transition ${
                selectedFile
                  ? 'border-emerald-400/50 bg-emerald-500/8'
                  : 'border-white/15 bg-[#090B0F] hover:border-[#D4A853]/50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/quicktime,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] ?? null);
                  setError(null);
                }}
              />
              {selectedFile ? (
                <>
                  <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-400" />
                  <p className="text-sm font-bold text-white">{selectedFile.name}</p>
                  <p className="mt-1 text-xs text-zinc-400">
                    {(selectedFile.size / (1024 * 1024)).toFixed(1)} MB · {copy.changeFile}
                  </p>
                </>
              ) : (
                <>
                  <UploadCloud className="mb-2 h-8 w-8 text-[#D4A853]" />
                  <p className="text-sm font-bold text-white">{copy.dropTitle}</p>
                  <p className="mt-1 text-xs text-zinc-400">{copy.dropSub}</p>
                </>
              )}
            </div>
          ) : (
            <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
              {mediaAssets.map((m) => {
                const picked = selectedMediaId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMediaId(m.id)}
                    className={`overflow-hidden rounded-xl border text-left transition ${
                      picked
                        ? 'border-[#D4A853] ring-2 ring-[#D4A853]/35'
                        : 'border-white/10 bg-[#090B0F] hover:border-white/25'
                    }`}
                  >
                    <div className="relative h-24 w-full bg-black">
                      {m.mediaType === 'video' ? (
                        <video
                          src={`${m.publicUrl}#t=2.5`}
                          muted
                          preload="metadata"
                          className="h-full w-full object-contain bg-black"
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.publicUrl} alt={m.title} className="h-full w-full object-contain bg-black" />
                      )}
                    </div>
                    <p className="truncate px-2 py-1.5 text-[11px] font-semibold text-white">
                      {m.title}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Step 3: Append vs Replace */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-zinc-200">
            {copy.modeLabel} {targetScreen?.name ?? 'TV'}:
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setPublishMode('append')}
              className={`rounded-xl border p-3 text-left text-xs transition ${
                publishMode === 'append'
                  ? 'border-[#D4A853] bg-[#D4A853]/12 text-white'
                  : 'border-white/10 bg-[#090B0F] text-zinc-300 hover:border-white/20'
              }`}
            >
              <p className="font-bold text-[#F5DFAC]">{copy.appendTitle}</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">{copy.appendDesc}</p>
            </button>
            <button
              type="button"
              onClick={() => setPublishMode('replace')}
              className={`rounded-xl border p-3 text-left text-xs transition ${
                publishMode === 'replace'
                  ? 'border-[#D4A853] bg-[#D4A853]/12 text-white'
                  : 'border-white/10 bg-[#090B0F] text-zinc-300 hover:border-white/20'
              }`}
            >
              <p className="font-bold text-[#F5DFAC]">{copy.replaceTitle}</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">{copy.replaceDesc}</p>
            </button>
          </div>
        </div>

        {/* Progress & Error */}
        {busy && (
          <div className="space-y-1.5 rounded-xl border border-[#D4A853]/30 bg-[#090B0F] p-3">
            <div className="flex items-center justify-between text-xs text-zinc-200">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D4A853]" />
                {stepMsg || '...'}
              </span>
              {progressPct > 0 && <span className="font-mono font-bold text-[#F5DFAC]">{progressPct}%</span>}
            </div>
            {progressPct > 0 && (
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D4A853] to-[#F5DFAC] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Footer CTA */}
        <div className="flex justify-end gap-2 border-t border-white/8 pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-white/12 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/5"
          >
            {copy.cancel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePublish()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2 text-xs font-bold text-black shadow-lg shadow-[#D4A853]/20 hover:brightness-110 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Tv className="h-4 w-4" />}
            {busy ? copy.pushing : copy.pushNow}
          </button>
        </div>
      </div>
    </div>
  );
}
