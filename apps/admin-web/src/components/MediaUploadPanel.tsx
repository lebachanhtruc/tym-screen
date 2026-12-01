'use client';

import { useRef, useState } from 'react';
import { UploadCloud, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import type { Venue } from '@/lib/types';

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

export function MediaUploadPanel({
  venues,
  selectedVenueId,
  onUploaded,
}: {
  venues: Venue[];
  selectedVenueId: string;
  onUploaded: () => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [venueId, setVenueId] = useState(selectedVenueId || venues[0]?.id || '');
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState<number>(0);

  const MAX_HARD_BYTES = 250 * 1024 * 1024; // 250 MB safety cap for 8GB Fire TV storage
  const SOFT_WARN_BYTES = 100 * 1024 * 1024; // 100 MB recommendation threshold

  function uploadFileWithProgress(url: string, file: File, onPct: (pct: number) => void): Promise<void> {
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
          reject(new Error(`Upload file thất bại (HTTP ${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error('Lỗi mạng khi tải file lên Cloudflare R2'));
      xhr.send(file);
    });
  }

  async function processFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadPct(0);
    setError(null);
    setWarning(null);
    setStatus(null);

    try {
      const warnings: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const isVideo = file.type.startsWith('video/');
        const isImage = file.type.startsWith('image/');
        if (!isVideo && !isImage) {
          throw new Error(`File "${file.name}" không phải video (.mp4) hoặc ảnh (.jpg/.png/.webp).`);
        }
        if (file.size > MAX_HARD_BYTES) {
          const mb = (file.size / (1024 * 1024)).toFixed(0);
          throw new Error(
            `File "${file.name}" quá nặng (${mb} MB > 250 MB). Vui lòng nén H.264 MP4 dưới 100 MB để TV Fire TV lưu offline mượt và không đầy bộ nhớ.`
          );
        }
        if (file.type === 'video/quicktime' || file.name.toLowerCase().endsWith('.mov')) {
          warnings.push(
            `"${file.name}" là định dạng .MOV (iPhone) — nên chuyển sang .MP4 (H.264) để mọi đời TV TCL giải mã mượt nhất.`
          );
        }
        if (file.size > SOFT_WARN_BYTES) {
          const mb = (file.size / (1024 * 1024)).toFixed(0);
          warnings.push(`"${file.name}" hơi nặng (${mb} MB) — TV sẽ mất thêm vài chục giây tải vào bộ nhớ offline.`);
        }

        setStatus(`(${i + 1}/${files.length}) Đang tính SHA-256 & đọc thông số ${file.name}...`);
        const [sha256, meta] = await Promise.all([
          computeSha256Hex(file),
          probeMediaMetadata(file),
        ]);
        if (meta.width && meta.height) {
          const orientLabel =
            meta.height > meta.width
              ? `Dọc ${meta.width}×${meta.height} (9:16)`
              : `Ngang ${meta.width}×${meta.height} (16:9)`;
          setStatus(`(${i + 1}/${files.length}) Đã đọc ${file.name} · ${orientLabel} · đang xin link upload...`);
        }

        setStatus(`(${i + 1}/${files.length}) Đang xin link upload cho ${file.name}...`);
        const venueObj = venues.find((v) => v.id === venueId);
        const presignRes = await fetch('/api/media/presign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            mimeType: file.type,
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
          throw new Error(presign.error || 'Không tạo được link upload');
        }

        const fileMb = (file.size / (1024 * 1024)).toFixed(1);
        setUploadPct(0);
        setStatus(`(${i + 1}/${files.length}) Đang tải ${file.name} (${fileMb} MB) lên kho lưu trữ...`);
        await uploadFileWithProgress(presign.uploadUrl, file, (pct) => {
          setUploadPct(pct);
          setStatus(`(${i + 1}/${files.length}) Đang tải ${file.name} (${fileMb} MB) · ${pct}%`);
        });

        const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        const regRes = await fetch('/api/media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            venueId: venueId || null,
            title: cleanTitle,
            mediaType: isVideo ? 'video' : 'image',
            mimeType: file.type,
            r2Key: presign.r2Key,
            publicUrl: presign.publicUrl,
            sha256,
            fileSizeBytes: file.size,
            durationSec: meta.durationSec,
            width: meta.width,
            height: meta.height,
          }),
        });
        const reg = (await regRes.json()) as { error?: string };
        if (!regRes.ok) {
          throw new Error(reg.error || 'Lưu thông tin media thất bại');
        }
      }

      if (warnings.length > 0) {
        setWarning(warnings.join(' · '));
      }
      setStatus(`Đã tải lên thành công ${files.length} file và xác thực SHA-256!`);
      await onUploaded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload thất bại');
      setStatus(null);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white">Tải Video / Poster Mới Lên Thư Viện</h3>
          <p className="text-xs text-zinc-400">
            Hỗ trợ Video MP4 và Ảnh Poster (JPG, PNG, WebP) · TV tự tải về bộ nhớ trong để phát mượt dù rớt Wi-Fi
          </p>
        </div>
        <select
          value={venueId}
          onChange={(e) => setVenueId(e.target.value)}
          className="rounded-lg border border-white/12 bg-[#090B0F] px-3 py-1.5 text-xs text-zinc-200 outline-none focus:border-[#D4A853]"
        >
          {venues.map((v) => (
            <option key={v.id} value={v.id}>
              Quán: {v.name}
            </option>
          ))}
        </select>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void processFiles(e.dataTransfer.files);
        }}
        onClick={() => !uploading && inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
          dragging
            ? 'border-[#D4A853] bg-[#D4A853]/10'
            : 'border-white/15 bg-[#090B0F]/70 hover:border-[#D4A853]/50 hover:bg-[#090B0F]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="video/mp4,video/quicktime,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => void processFiles(e.target.files)}
        />
        {uploading ? (
          <Loader2 className="mb-2 h-8 w-8 animate-spin text-[#D4A853]" />
        ) : (
          <UploadCloud className="mb-2 h-8 w-8 text-[#D4A853]" />
        )}
        <p className="text-sm font-semibold text-white">
          {uploading ? 'Đang xử lý & tải lên...' : 'Kéo thả video/ảnh vào đây hoặc bấm để chọn file'}
        </p>
        <p className="mt-1 text-xs text-zinc-400">
          Khuyên dùng video MP4 dưới 100 MB để TV tải về nhanh chóng (hỗ trợ cả TV ngang 16:9 và TV dọc 9:16)
        </p>
      </div>

      {uploading && (
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-zinc-300">
            <span className="truncate">{status || 'Đang chuẩn bị...'}</span>
            <span className="ml-2 shrink-0 font-mono font-bold text-[#F5DFAC]">{uploadPct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D4A853] to-[#F5DFAC] transition-all duration-150"
              style={{ width: `${Math.max(4, uploadPct)}%` }}
            />
          </div>
        </div>
      )}

      {!uploading && status && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{status}</span>
        </div>
      )}

      {warning && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>Lưu ý tối ưu TV: {warning}</span>
        </div>
      )}

      {error && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
