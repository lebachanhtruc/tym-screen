'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { MonitorPlay } from 'lucide-react';
import type { FlashNoticeConfig, OrientationDeg, OverlayConfig } from '@/lib/types';
import type { StudioLocale } from '@/lib/i18n';

interface Props {
  screenName: string;
  orientationDeg: OrientationDeg;
  backdropUrl?: string | null;
  backdropMediaType?: 'video' | 'image';
  flashNotice?: FlashNoticeConfig | null;
  overlayConfig?: OverlayConfig | null;
  venueName?: string | null;
  venueLogoUrl?: string | null;
  locale?: StudioLocale;
  compact?: boolean;
}

const PREVIEW_COPY = {
  vi: {
    playing: 'Video Menu đang phát',
    previewLabel: 'Xem trước mặt TV',
    portrait: 'Dọc 9:16',
    landscape: 'Ngang 16:9',
  },
  fr: {
    playing: 'Menu vidéo en cours',
    previewLabel: 'Aperçu écran TV',
    portrait: 'Vertical 9:16',
    landscape: 'Paysage 16:9',
  },
  en: {
    playing: 'Menu video playing',
    previewLabel: 'Live TV Preview',
    portrait: 'Vertical 9:16',
    landscape: 'Landscape 16:9',
  },
} as const;

/**
 * WYSIWYG Live Mini-TV Bezel Preview.
 * Mirrors the exact Android TV v1.9.0 rounded safe-area styling & QR-above-Ticker positioning.
 */
export function MiniTvPreview({
  screenName,
  orientationDeg,
  backdropUrl,
  backdropMediaType = 'image',
  flashNotice,
  overlayConfig,
  venueName,
  venueLogoUrl,
  locale = 'vi',
  compact = false,
}: Props) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const isPortrait = orientationDeg === 90 || orientationDeg === 270;
  const copy = PREVIEW_COPY[locale];

  useEffect(() => {
    const url = overlayConfig?.qrEnabled ? overlayConfig.qrUrl?.trim() : '';
    if (!url) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(url, { width: 140, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [overlayConfig?.qrEnabled, overlayConfig?.qrUrl]);

  const showFlash = Boolean(flashNotice?.enabled && flashNotice.title?.trim());
  const showTicker = Boolean(overlayConfig?.tickerEnabled && overlayConfig.tickerText?.trim());
  const showQr = Boolean(overlayConfig?.qrEnabled && qrDataUrl);

  const flashThemeClass =
    flashNotice?.theme === 'urgent'
      ? 'border-red-400/80 bg-red-950/95 text-white'
      : flashNotice?.theme === 'emerald'
        ? 'border-emerald-400/80 bg-emerald-950/95 text-white'
        : 'border-[#D4A853]/80 bg-[#14110B]/95 text-[#F5DFAC]';

  const frameSize = compact
    ? isPortrait
      ? 'w-[144px] aspect-[9/16]'
      : 'w-[228px] aspect-[16/9]'
    : isPortrait
      ? 'w-[204px] aspect-[9/16]'
      : 'w-full max-w-[320px] aspect-[16/9]';

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className={`tym-tv-stage relative overflow-hidden rounded-[18px] border-[5px] border-zinc-800 bg-black shadow-2xl ring-1 ring-white/15 ${frameSize}`}
      >
        {/* Backdrop: real latest TV screenshot or live Menu video/image */}
        {backdropUrl ? (
          backdropMediaType === 'video' ? (
            <video
              src={`${backdropUrl}#t=2.5`}
              muted
              playsInline
              preload="metadata"
              className="h-full w-full object-cover opacity-90"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={backdropUrl}
              alt={`${copy.previewLabel} ${screenName}`}
              className="h-full w-full object-cover opacity-90"
            />
          )
        ) : (
          <div
            className="flex h-full w-full flex-col items-center justify-center p-4 text-center"
            style={{
              background:
                'radial-gradient(circle at 50% 35%, rgba(212,168,83,0.18) 0%, #0d1016 70%, #050608 100%)',
            }}
          >
            <MonitorPlay className="h-6 w-6 text-[#D4A853]/60" />
            <span className="mt-1.5 text-[10px] font-semibold tracking-wide text-zinc-400">
              {copy.playing}
            </span>
          </div>
        )}

        {/* Flash Notice (mirrors Android TV v1.9.0 floating safe-area card or fullscreen) */}
        {showFlash && flashNotice && (
          <div
            className={`absolute z-20 flex flex-col items-center justify-center text-center shadow-xl backdrop-blur-sm ${flashThemeClass} ${
              flashNotice.mode === 'fullscreen'
                ? 'inset-2 rounded-xl border p-3'
                : 'inset-x-2.5 top-2.5 rounded-xl border px-2.5 py-2'
            }`}
          >
            <p
              className={`font-extrabold uppercase leading-tight tracking-wide ${
                compact ? 'text-[9px]' : 'text-[11px]'
              }`}
            >
              {flashNotice.title}
            </p>
            {flashNotice.message && (
              <p
                className={`mt-0.5 leading-snug text-zinc-100/90 ${
                  compact ? 'text-[8px] line-clamp-2' : 'text-[9px] line-clamp-3'
                }`}
              >
                {flashNotice.message}
              </p>
            )}
          </div>
        )}

        {/* Corner QR Code (automatically lifted above Ticker just like Android TV v1.9.0) */}
        {showQr && (
          <div
            className={`absolute z-10 flex flex-col items-center rounded-lg border border-[#D4A853]/60 bg-white p-1 shadow-xl ${
              overlayConfig?.qrPosition === 'top-right'
                ? 'right-2 top-2'
                : overlayConfig?.qrPosition === 'bottom-left'
                  ? showTicker
                    ? 'bottom-8 left-2'
                    : 'bottom-2.5 left-2'
                  : showTicker
                    ? 'bottom-8 right-2'
                    : 'bottom-2.5 right-2'
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt="QR Preview"
              className={compact ? 'h-9 w-9' : 'h-12 w-12'}
            />
            {overlayConfig?.qrLabel && (
              <span className="mt-0.5 max-w-[52px] truncate text-[7px] font-bold leading-tight text-black">
                {overlayConfig.qrLabel}
              </span>
            )}
          </div>
        )}

        {/* Bottom Scrolling Ticker Bar */}
        {showTicker && (
          <div className="absolute inset-x-0 bottom-0 z-10 border-t border-[#D4A853]/70 bg-black/90 px-2.5 py-1 text-[8px] font-bold text-[#F5DFAC] truncate">
            ✦ {overlayConfig?.tickerText}
          </div>
        )}
      </div>

      {/* Venue Brand Identity + Orientation Caption */}
      <div className="flex flex-col items-center gap-0.5 text-center text-[11px] font-medium text-zinc-400">
        {venueName && (
          <div className="inline-flex items-center gap-1.5 font-bold text-zinc-200">
            {venueLogoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={venueLogoUrl}
                alt={venueName}
                className="h-4 w-4 rounded object-cover ring-1 ring-[#D4A853]/40"
              />
            )}
            <span>{venueName}</span>
          </div>
        )}
        <span>
          {copy.previewLabel} ({isPortrait ? copy.portrait : copy.landscape} · {orientationDeg}°)
        </span>
      </div>
    </div>
  );
}
