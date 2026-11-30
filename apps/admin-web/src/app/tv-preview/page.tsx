'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, WifiOff, Wifi, Volume2, VolumeX, RotateCw, SkipForward } from 'lucide-react';
import type { MediaAsset, Playlist, Screen, ScreenSchedule, Venue } from '@/lib/types';
import { resolveActivePlaylist } from '@/lib/schedule-evaluator';

interface StatePayload {
  venues: Venue[];
  mediaAssets: MediaAsset[];
  playlists: Playlist[];
  screens: Screen[];
  schedules: ScreenSchedule[];
}

function TvPreviewContent() {
  const params = useSearchParams();
  const screenId = params.get('screenId');

  const [data, setData] = useState<StatePayload | null>(null);
  const [index, setIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [simulateOffline, setSimulateOffline] = useState(false);

  useEffect(() => {
    fetch('/api/state', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: StatePayload) => {
        setData(d);
        const scr = d.screens.find((s) => s.id === screenId) ?? d.screens[0];
        if (scr) setMuted(scr.muted);
      });
  }, [screenId]);

  const screen = useMemo(
    () => data?.screens.find((s) => s.id === screenId) ?? data?.screens[0] ?? null,
    [data, screenId]
  );

  const venue = useMemo(
    () => data?.venues.find((v) => v.id === screen?.venueId) ?? null,
    [data, screen]
  );

  const activeItems = useMemo(() => {
    if (!data || !screen) return [];
    const schedules = data.schedules.filter((sc) => sc.screenId === screen.id);
    const resolved = resolveActivePlaylist({
      schedules,
      defaultPlaylistId: screen.defaultPlaylistId ?? null,
      timezone: venue?.timezone ?? 'America/Toronto',
    });
    const pl = data.playlists.find((p) => p.id === resolved.playlistId);
    if (!pl) return [];
    return pl.items
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((it) => ({
        item: it,
        media: data.mediaAssets.find((m) => m.id === it.mediaId),
      }))
      .filter((x): x is { item: typeof x.item; media: MediaAsset } => Boolean(x.media));
  }, [data, screen, venue]);

  const current = activeItems[index % Math.max(1, activeItems.length)] ?? null;

  // Image auto-advance timer
  useEffect(() => {
    if (!current || current.media.mediaType !== 'image' || activeItems.length <= 1) return;
    const sec = current.item.durationSec ?? current.media.durationSec ?? 10;
    const timer = setTimeout(() => {
      setIndex((i) => (i + 1) % activeItems.length);
    }, sec * 1000);
    return () => clearTimeout(timer);
  }, [current, activeItems.length]);

  const isPortrait = screen ? screen.orientationDeg === 90 || screen.orientationDeg === 270 : true;
  const mediaFitClass = screen?.scaleMode === 'fill' ? 'object-cover' : 'object-contain';

  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-[#050608] px-4 py-6 text-white">
      <div className="flex w-full max-w-4xl flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-[#D4A853]/50"
        >
          <ArrowLeft className="h-4 w-4" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/tym-logo.png" alt="TYM Production" className="h-5 w-5 rounded-md" />
          Quay về TYM Screen Studio
        </Link>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#11151C] px-3 py-2 text-zinc-300">
            <RotateCw className="h-3.5 w-3.5 text-[#D4A853]" />
            Góc xoay TV: <strong>{screen?.orientationDeg ?? 90}°</strong>
          </span>

          <button
            type="button"
            onClick={() => setSimulateOffline((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition ${
              simulateOffline
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
            }`}
          >
            {simulateOffline ? (
              <>
                <WifiOff className="h-3.5 w-3.5" /> Đang mô phỏng Mất Wi-Fi (Chạy Cache)
              </>
            ) : (
              <>
                <Wifi className="h-3.5 w-3.5" /> Wi-Fi Online
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-zinc-200"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {muted ? 'Tắt tiếng' : 'Có tiếng'}
          </button>

          {activeItems.length > 1 && (
            <button
              type="button"
              onClick={() => setIndex((i) => (i + 1) % activeItems.length)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4A853]/40 bg-[#D4A853]/15 px-3 py-2 font-semibold text-[#F5DFAC]"
            >
              <SkipForward className="h-3.5 w-3.5" />
              Clip tiếp ({(index % activeItems.length) + 1}/{activeItems.length})
            </button>
          )}
        </div>
      </div>

      {/* Simulated TCL Fire TV Bezel */}
      <div className="my-6 flex flex-1 items-center justify-center">
        <div
          className={`relative overflow-hidden rounded-[24px] border-[10px] border-zinc-900 bg-black shadow-[0_0_80px_rgba(212,168,83,0.12)] ring-1 ring-white/15 ${
            isPortrait ? 'aspect-[9/16] h-[76vh] max-h-[760px]' : 'aspect-[16/9] w-[85vw] max-w-4xl'
          }`}
        >
          {current ? (
            current.media.mediaType === 'video' ? (
              <video
                key={current.media.id}
                src={current.media.publicUrl}
                autoPlay
                muted={muted}
                playsInline
                loop={activeItems.length === 1}
                onEnded={() => setIndex((i) => (i + 1) % activeItems.length)}
                className={`h-full w-full ${mediaFitClass}`}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={current.media.id}
                src={current.media.publicUrl}
                alt={current.media.title}
                className={`h-full w-full ${mediaFitClass}`}
              />
            )
          ) : (
            <div className="flex h-full w-full items-center justify-center p-6 text-center text-xs text-zinc-500">
              TV chưa có clip nào trong Playlist hiện tại.
            </div>
          )}

          {/* Subtle status pill */}
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-lg bg-black/65 px-3 py-1.5 text-[11px] backdrop-blur">
            <span className="truncate font-medium text-white">
              {current?.media.title ?? 'TYM Screen'}
            </span>
            <span className="ml-2 shrink-0 font-mono text-[#E8C77B]">
              {simulateOffline ? 'OFFLINE CACHE' : `v${screen?.manifestVersion ?? 1}`}
            </span>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-zinc-500">
        {screen?.name ?? 'TV Preview'} · {venue?.name ?? 'TYM Production'} · Chạy vòng lặp liên tục không cần USB
      </p>
    </main>
  );
}

export default function TvPreviewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-black text-xs text-zinc-400">
          Đang tải trình mô phỏng TV...
        </div>
      }
    >
      <TvPreviewContent />
    </Suspense>
  );
}
