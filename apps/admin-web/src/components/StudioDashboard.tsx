'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Tv,
  Film,
  ListVideo,
  CalendarClock,
  Store,
  Plus,
  RefreshCw,
  Volume2,
  VolumeX,
  RotateCw,
  HardDrive,
  Wifi,
  WifiOff,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Play,
  LogOut,
  CheckCircle2,
  Clock,
  Sparkles,
  ExternalLink,
  X,
  Moon,
  Download,
  ArrowUpCircle,
  ShieldCheck,
  Camera,
  Bell,
  AlertTriangle,
  Maximize2,
  Minimize2,
  Pencil,
  Megaphone,
  Tag,
  RotateCcw,
  Layers,
  BarChart3,
} from 'lucide-react';
import type {
  ActiveHoursConfig,
  AlertSettings,
  FlashNoticeConfig,
  MediaAsset,
  OfflineAlertItem,
  OrientationDeg,
  OverlayConfig,
  Playlist,
  ScaleMode,
  Screen,
  ScreenSchedule,
  StudioSession,
  StudioUser,
  Venue,
} from '@/lib/types';
import {
  isAppOutdated,
  supportsInAppOta,
  type AppReleaseConfig,
} from '@/lib/app-release';
import { isWithinActiveHours, resolveActivePlaylist } from '@/lib/schedule-evaluator';
import { PairingModal } from './PairingModal';
import { MediaUploadPanel } from './MediaUploadPanel';
import { ActiveHoursModal } from './ActiveHoursModal';
import { AlertSettingsModal } from './AlertSettingsModal';
import { MarketingOverlayModal } from './MarketingOverlayModal';
import { AnalyticsAndAgencyTab } from './AnalyticsAndAgencyTab';
import { AiCopilotBar } from './AiCopilotBar';

type TabKey = 'screens' | 'media' | 'playlists' | 'schedules' | 'venues' | 'analytics';

interface DashboardStateResponse {
  mode: 'supabase' | 'local';
  storageMode: 'r2' | 'local';
  latestAppRelease?: AppReleaseConfig;
  alertSettings?: AlertSettings;
  offlineAlerts?: OfflineAlertItem[];
  customDomain?: string | null;
  session?: StudioSession | null;
  studioUsers?: StudioUser[];
  serverTimeIso: string;
  venues: Venue[];
  mediaAssets: MediaAsset[];
  playlists: Playlist[];
  screens: Screen[];
  schedules: ScreenSchedule[];
}

const DAY_LABELS: { iso: number; label: string }[] = [
  { iso: 1, label: 'T2' },
  { iso: 2, label: 'T3' },
  { iso: 3, label: 'T4' },
  { iso: 4, label: 'T5' },
  { iso: 5, label: 'T6' },
  { iso: 6, label: 'T7' },
  { iso: 7, label: 'CN' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isScreenOnline(lastSeenAt?: string | null): boolean {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() < 2 * 60 * 1000;
}

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Chưa kết nối';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 15) return 'Vừa xong';
  if (diffSec < 60) return `${diffSec} giây trước`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  return `${hours} giờ trước`;
}

export function StudioDashboard({ onLogout }: { onLogout: () => Promise<void> }) {
  const [tab, setTab] = useState<TabKey>('screens');
  const [state, setState] = useState<DashboardStateResponse | null>(null);
  const [selectedVenueFilter, setSelectedVenueFilter] = useState<string>('all');
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>('all');
  const [bulkPlaylistId, setBulkPlaylistId] = useState<string>('');
  const [editingTagsScreen, setEditingTagsScreen] = useState<{ id: string; name: string; raw: string } | null>(null);
  const [auditingVisionScreenId, setAuditingVisionScreenId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [showPairingModal, setShowPairingModal] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [activeHoursScreen, setActiveHoursScreen] = useState<Screen | null>(null);
  const [otaGuideScreen, setOtaGuideScreen] = useState<Screen | null>(null);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [screenshotPreview, setScreenshotPreview] = useState<{
    screenName: string;
    url: string;
    capturedAt?: string | null;
  } | null>(null);
  const [renamingScreen, setRenamingScreen] = useState<{ id: string; name: string } | null>(null);
  const [marketingScreen, setMarketingScreen] = useState<Screen | null>(null);
  const [editingVenue, setEditingVenue] = useState<{
    id: string;
    name: string;
    address: string;
    phone: string;
    timezone: string;
  } | null>(null);

  // Playlist editor state
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('');
  const [draftItems, setDraftItems] = useState<{ mediaId: string; durationSec: number }[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [savingPlaylist, setSavingPlaylist] = useState(false);

  // Schedule form state
  const [schedScreenId, setSchedScreenId] = useState('');
  const [schedName, setSchedName] = useState('');
  const [schedPlaylistId, setSchedPlaylistId] = useState('');
  const [schedDays, setSchedDays] = useState<number[]>([3, 4, 5, 6, 7]);
  const [schedStart, setSchedStart] = useState('15:30');
  const [schedEnd, setSchedEnd] = useState('20:00');
  const [schedStartDate, setSchedStartDate] = useState('');
  const [schedEndDate, setSchedEndDate] = useState('');
  const [schedPriority, setSchedPriority] = useState(20);

  // Venue form state
  const [venueName, setVenueName] = useState('');
  const [venueTimezone, setVenueTimezone] = useState('America/Toronto');
  const [venueAddress, setVenueAddress] = useState('');
  const [venuePhone, setVenuePhone] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as DashboardStateResponse;
      setState(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState();
    const timer = setInterval(() => void fetchState(), 15000);
    return () => clearInterval(timer);
  }, [fetchState]);

  // Keep selected playlist & schedule screen synced once data loads
  useEffect(() => {
    if (!state) return;
    if (!selectedPlaylistId && state.playlists[0]) {
      setSelectedPlaylistId(state.playlists[0].id);
    }
    if (!schedScreenId && state.screens[0]) {
      setSchedScreenId(state.screens[0].id);
    }
    if (!schedPlaylistId && state.playlists[0]) {
      setSchedPlaylistId(state.playlists[0].id);
    }
  }, [state, selectedPlaylistId, schedScreenId, schedPlaylistId]);

  const activePlaylist = useMemo(
    () => state?.playlists.find((p) => p.id === selectedPlaylistId) ?? null,
    [state, selectedPlaylistId]
  );

  useEffect(() => {
    if (!activePlaylist || !state) {
      setDraftItems([]);
      return;
    }
    setDraftItems(
      activePlaylist.items
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((it) => {
          const m = state.mediaAssets.find((a) => a.id === it.mediaId);
          return {
            mediaId: it.mediaId,
            durationSec: it.durationSec ?? m?.durationSec ?? 10,
          };
        })
    );
  }, [activePlaylist, state]);

  const allTags = useMemo(() => {
    if (!state) return [] as string[];
    const set = new Set<string>();
    for (const s of state.screens) {
      for (const t of s.tags ?? []) set.add(t);
    }
    return Array.from(set).sort();
  }, [state]);

  const filteredScreens = useMemo(() => {
    if (!state) return [];
    return state.screens.filter((s) => {
      if (selectedVenueFilter !== 'all' && s.venueId !== selectedVenueFilter) return false;
      if (selectedTagFilter !== 'all' && !(s.tags ?? []).includes(selectedTagFilter)) return false;
      return true;
    });
  }, [state, selectedVenueFilter, selectedTagFilter]);

  const filteredMedia = useMemo(() => {
    if (!state) return [];
    if (selectedVenueFilter === 'all') return state.mediaAssets;
    return state.mediaAssets.filter(
      (m) => !m.venueId || m.venueId === selectedVenueFilter
    );
  }, [state, selectedVenueFilter]);

  async function patchScreen(
    screenId: string,
    payload: {
      name?: string;
      orientationDeg?: OrientationDeg;
      scaleMode?: ScaleMode;
      muted?: boolean;
      volumePct?: number;
      defaultPlaylistId?: string | null;
      activeHours?: ActiveHoursConfig | null;
      flashNotice?: FlashNoticeConfig | null;
      overlayConfig?: OverlayConfig | null;
      tags?: string[];
      pixelShiftEnabled?: boolean;
      dailyRestartHour?: number | null;
      requestRestart?: boolean;
      triggerOtaPrompt?: boolean;
      requestScreenshot?: boolean;
      forceBump?: boolean;
    },
    successLabel: string
  ) {
    const res = await fetch(`/api/screens/${screenId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      await fetchState();
      showToast(successLabel);
    } else {
      const data = (await res.json()) as { error?: string };
      showToast(`Lỗi: ${data.error || 'Không thể cập nhật TV'}`);
    }
  }

  async function handleBulkPushPlaylist() {
    if (!bulkPlaylistId) return;
    const tag = selectedTagFilter === 'all' ? '__all__' : selectedTagFilter;
    const res = await fetch('/api/screens/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag, defaultPlaylistId: bulkPlaylistId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { updatedCount: number };
      await fetchState();
      showToast(
        `Đã đẩy Playlist hàng loạt xuống ${data.updatedCount} TV (${tag === '__all__' ? 'Tất cả TV' : `#${tag}`})!`
      );
    }
  }

  async function handleBulkRestart() {
    const tag = selectedTagFilter === 'all' ? '__all__' : selectedTagFilter;
    if (
      !window.confirm(
        `Khởi động lại bộ phát TYM Screen trên tất cả TV thuộc nhóm "${tag === '__all__' ? 'Tất cả TV' : `#${tag}`}"?`
      )
    ) {
      return;
    }
    const res = await fetch('/api/screens/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag, requestRestart: true }),
    });
    if (res.ok) {
      const data = (await res.json()) as { updatedCount: number };
      await fetchState();
      showToast(`Đã gửi lệnh Restart bộ phát tới ${data.updatedCount} TV!`);
    }
  }

  async function handleRunVisionAudit(screen: Screen) {
    setAuditingVisionScreenId(screen.id);
    try {
      const res = await fetch('/api/ai/vision-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screenId: screen.id }),
      });
      const data = (await res.json()) as {
        audit?: { status: string; summary: string };
        error?: string;
      };
      if (!res.ok) {
        showToast(`AI QA: ${data.error || 'Không thể kiểm tra ảnh'}`);
        return;
      }
      await fetchState();
      showToast(`AI Vision QA (${screen.name}): ${data.audit?.summary || 'Đã hoàn tất kiểm tra'}`);
    } finally {
      setAuditingVisionScreenId(null);
    }
  }

  async function handleDeleteScreen(screen: Screen) {
    if (
      !window.confirm(
        `Ngắt ghép và xóa "${screen.name}" khỏi hệ thống? TV sẽ quay về màn hình mã ghép 6 ký tự.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/screens/${screen.id}`, { method: 'DELETE' });
    if (res.ok) {
      await fetchState();
      showToast(`Đã ngắt ghép và xóa ${screen.name}`);
    } else {
      const d = (await res.json()) as { error?: string };
      showToast(`Lỗi: ${d.error || 'Không thể xóa TV'}`);
    }
  }

  async function handleDeletePlaylist(pl: Playlist) {
    if (!window.confirm(`Xóa Playlist "${pl.name}"? Các lịch gắn Playlist này cũng sẽ bị gỡ.`)) {
      return;
    }
    const res = await fetch(`/api/playlists?id=${encodeURIComponent(pl.id)}`, { method: 'DELETE' });
    if (res.ok) {
      if (selectedPlaylistId === pl.id) setSelectedPlaylistId('');
      await fetchState();
      showToast(`Đã xóa Playlist "${pl.name}"`);
    } else {
      const d = (await res.json()) as { error?: string };
      showToast(`Lỗi: ${d.error || 'Không thể xóa Playlist'}`);
    }
  }

  async function handleDeleteVenue(venue: Venue) {
    if (!window.confirm(`Xóa quán "${venue.name}"?`)) return;
    const res = await fetch(`/api/venues?id=${encodeURIComponent(venue.id)}`, { method: 'DELETE' });
    if (res.ok) {
      if (selectedVenueFilter === venue.id) setSelectedVenueFilter('all');
      await fetchState();
      showToast(`Đã xóa quán "${venue.name}"`);
    } else {
      const d = (await res.json()) as { error?: string };
      showToast(`Lỗi: ${d.error || 'Không thể xóa quán'}`);
    }
  }

  async function handleSaveEditedVenue(e: React.FormEvent) {
    e.preventDefault();
    if (!editingVenue || !editingVenue.name.trim()) return;
    const res = await fetch('/api/venues', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editingVenue.id,
        name: editingVenue.name.trim(),
        address: editingVenue.address.trim() || null,
        phone: editingVenue.phone.trim() || null,
        timezone: editingVenue.timezone,
      }),
    });
    if (res.ok) {
      setEditingVenue(null);
      await fetchState();
      showToast('Đã cập nhật thông tin quán!');
    } else {
      const d = (await res.json()) as { error?: string };
      showToast(`Lỗi: ${d.error || 'Không thể sửa quán'}`);
    }
  }

  async function handleDeleteMedia(id: string) {
    const res = await fetch(`/api/media?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await fetchState();
      showToast('Đã xóa file khỏi thư viện.');
    } else {
      const data = (await res.json()) as { error?: string };
      showToast(data.error || 'Không thể xóa file này.');
    }
  }

  async function handleCreatePlaylist(e: React.FormEvent) {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const res = await fetch('/api/playlists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newPlaylistName.trim(),
        description: newPlaylistDesc.trim() || undefined,
        venueId: selectedVenueFilter === 'all' ? state?.venues[0]?.id ?? null : selectedVenueFilter,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { playlist: Playlist };
      setNewPlaylistName('');
      setNewPlaylistDesc('');
      await fetchState();
      setSelectedPlaylistId(data.playlist.id);
      showToast(`Đã tạo Playlist "${data.playlist.name}"`);
    }
  }

  async function handleSavePlaylist() {
    if (!selectedPlaylistId) return;
    setSavingPlaylist(true);
    try {
      const res = await fetch('/api/playlists', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playlistId: selectedPlaylistId,
          items: draftItems,
        }),
      });
      if (res.ok) {
        await fetchState();
        showToast('Đã lưu Playlist & tăng Manifest Version để đẩy xuống TV!');
      }
    } finally {
      setSavingPlaylist(false);
    }
  }

  function moveDraftItem(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= draftItems.length) return;
    const copy = draftItems.slice();
    const [picked] = copy.splice(idx, 1);
    copy.splice(target, 0, picked);
    setDraftItems(copy);
  }

  async function handleCreateSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!schedScreenId || !schedPlaylistId || !schedName.trim()) return;
    const res = await fetch('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        screenId: schedScreenId,
        playlistId: schedPlaylistId,
        name: schedName.trim(),
        daysOfWeek: schedDays,
        startTime: schedStart,
        endTime: schedEnd,
        startDate: schedStartDate || null,
        endDate: schedEndDate || null,
        priority: schedPriority,
        enabled: true,
      }),
    });
    if (res.ok) {
      setSchedName('');
      setSchedStartDate('');
      setSchedEndDate('');
      await fetchState();
      showToast('Đã thêm lịch phát khung giờ mới (TV sẽ tự lưu offline)!');
    } else {
      const data = (await res.json()) as { error?: string };
      showToast(data.error || 'Không thể tạo lịch phát');
    }
  }

  async function handleDeleteSchedule(id: string) {
    const res = await fetch(`/api/schedules?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await fetchState();
      showToast('Đã xóa khung giờ phát.');
    }
  }

  async function handleCreateVenue(e: React.FormEvent) {
    e.preventDefault();
    if (!venueName.trim()) return;
    const res = await fetch('/api/venues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: venueName.trim(),
        timezone: venueTimezone,
        address: venueAddress.trim() || undefined,
        phone: venuePhone.trim() || undefined,
      }),
    });
    if (res.ok) {
      setVenueName('');
      setVenueAddress('');
      setVenuePhone('');
      await fetchState();
      showToast('Đã thêm Quán khách hàng mới vào hệ thống TYM Screen!');
    }
  }

  if (loading || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090B0F] text-zinc-400">
        <RefreshCw className="mr-2 h-5 w-5 animate-spin text-[#D4A853]" />
        Đang tải TYM Screen Studio...
      </div>
    );
  }

  const onlineCount = state.screens.filter((s) => isScreenOnline(s.lastSeenAt)).length;
  const isAdmin = state.session?.role !== 'venue_owner';

  const navItems: { key: TabKey; label: string; icon: React.ReactNode; badge?: number }[] = [
    { key: 'screens', label: 'Màn Hình TV', icon: <Tv className="h-4 w-4" />, badge: state.screens.length },
    { key: 'media', label: 'Thư Viện Media', icon: <Film className="h-4 w-4" />, badge: state.mediaAssets.length },
    { key: 'playlists', label: 'Playlist', icon: <ListVideo className="h-4 w-4" />, badge: state.playlists.length },
    { key: 'schedules', label: 'Lịch Khung Giờ', icon: <CalendarClock className="h-4 w-4" />, badge: state.schedules.length },
    ...(isAdmin
      ? [{ key: 'venues' as TabKey, label: 'Quán / Khách Hàng', icon: <Store className="h-4 w-4" />, badge: state.venues.length }]
      : []),
    {
      key: 'analytics',
      label: isAdmin ? 'Báo Cáo & Agency' : 'Báo Cáo Phát',
      icon: <BarChart3 className="h-4 w-4" />,
    },
  ];

  return (
    <div className="min-h-screen bg-[#090B0F] text-zinc-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0B0E14]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/tym-logo.png"
              alt="TYM Production"
              className="h-11 w-11 rounded-xl shadow-md shadow-[#D4A853]/15 ring-1 ring-[#D4A853]/30"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">
                  TYM Screen <span className="text-[#D4A853]">Studio</span>
                </h1>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                    state.mode === 'supabase'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-[#D4A853]/15 text-[#E8C77B] border border-[#D4A853]/30'
                  }`}
                >
                  {state.mode === 'supabase' ? 'Cloud · Supabase + R2' : 'Local Pilot Mode'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                {isAdmin
                  ? 'Điều khiển TV quảng cáo Offline-First · TYM Production White-Label'
                  : `Cổng Chủ Quán · ${state.session?.displayName ?? ''} (${state.venues[0]?.name ?? 'Quán của bạn'})`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {isAdmin && (
              <select
                value={selectedVenueFilter}
                onChange={(e) => setSelectedVenueFilter(e.target.value)}
                aria-label="Lọc theo quán"
                className="rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs font-medium text-zinc-200 outline-none focus:border-[#D4A853]"
              >
                <option value="all">Tất cả quán ({state.venues.length})</option>
                {state.venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowPairingModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-3.5 py-2 text-xs font-bold text-black shadow-lg shadow-[#D4A853]/15 transition hover:brightness-110"
              >
                <Plus className="h-4 w-4" />
                Ghép TV Mới
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAlertModal(true)}
                title="Cài đặt cảnh báo TV rớt mạng"
                className={`relative rounded-xl border p-2 transition ${
                  (state.offlineAlerts?.length ?? 0) > 0
                    ? 'border-red-500/45 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                    : 'border-white/10 bg-[#11151C] text-zinc-400 hover:border-[#D4A853]/40 hover:text-[#F5DFAC]'
                }`}
              >
                <Bell className="h-4 w-4" />
                {(state.offlineAlerts?.length ?? 0) > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                    {state.offlineAlerts!.length}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => void fetchState()}
              title="Làm mới trạng thái"
              className="rounded-xl border border-white/10 bg-[#11151C] p-2 text-zinc-400 transition hover:border-white/25 hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => void onLogout()}
              title="Đăng xuất"
              className="rounded-xl border border-white/10 bg-[#11151C] p-2 text-zinc-400 transition hover:border-red-500/40 hover:text-red-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === item.key
                  ? 'bg-[#D4A853]/15 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="rounded-md bg-black/40 px-1.5 py-0.5 text-[10px] text-zinc-300">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-[#D4A853]/40 bg-[#141923] px-4 py-3 text-xs font-medium text-[#F5DFAC] shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Active-Hours-Aware Offline Alert Strip */}
        {(state.offlineAlerts?.length ?? 0) > 0 && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div className="text-xs text-red-200">
                <p className="font-bold text-red-300">
                  Cảnh báo: {state.offlineAlerts!.length} TV đang mất tín hiệu trong giờ mở cửa!
                </p>
                <p className="mt-0.5 text-red-200/80">
                  {state.offlineAlerts!
                    .map((a) => `${a.screenName} (${a.minutesOffline} phút)`)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAlertModal(true)}
              className="rounded-xl border border-red-400/40 bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-100 hover:bg-red-500/30"
            >
              Cấu hình cảnh báo Telegram / Webhook
            </button>
          </div>
        )}

        {/* KPI Strip */}
        <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/8 bg-[#11151C] p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              TV Online / Tổng
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">
                {onlineCount}
                <span className="text-sm font-normal text-zinc-500"> / {state.screens.length}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Live
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#11151C] p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Kho Video & Ảnh
            </p>
            <p className="mt-1.5 text-2xl font-bold text-white">
              {state.mediaAssets.length}{' '}
              <span className="text-xs font-normal text-zinc-400">file SHA-256</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#11151C] p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Playlist & Lịch Giờ
            </p>
            <p className="mt-1.5 text-2xl font-bold text-white">
              {state.playlists.length}{' '}
              <span className="text-xs font-normal text-zinc-400">
                playlist · {state.schedules.length} lịch
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#11151C] p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Quán Đang Quản Lý
            </p>
            <p className="mt-1.5 text-2xl font-bold text-[#E8C77B]">
              {state.venues.length}{' '}
              <span className="text-xs font-normal text-zinc-400">khách hàng</span>
            </p>
          </div>
        </section>

        {/* ===================== TAB 1: SCREENS / FLEET ===================== */}
        {tab === 'screens' && (
          <section className="space-y-4">
            {/* Sprint 6: AI Copilot Command Bar */}
            <AiCopilotBar
              screens={filteredScreens}
              onApplyPlan={async (screenId, patch, label) => {
                await patchScreen(screenId, patch, label);
              }}
            />

            {/* Sprint 3: Screen Tag Filter & Bulk Fleet Action Bar */}
            {state.screens.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#11151C] px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <Tag className="h-3.5 w-3.5 text-[#D4A853]" />
                    Nhóm TV:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedTagFilter('all')}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      selectedTagFilter === 'all'
                        ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                        : 'border-white/10 bg-[#090B0F] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Tất cả ({state.screens.length})
                  </button>
                  {allTags.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSelectedTagFilter(t)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                        selectedTagFilter === t
                          ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                          : 'border-white/10 bg-[#090B0F] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      #{t}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={bulkPlaylistId}
                    onChange={(e) => setBulkPlaylistId(e.target.value)}
                    aria-label="Đẩy Playlist hàng loạt"
                    className="rounded-lg border border-white/12 bg-[#090B0F] px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-[#D4A853]"
                  >
                    <option value="">Đẩy Playlist cho cả nhóm...</option>
                    {state.playlists.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleBulkPushPlaylist()}
                    disabled={!bulkPlaylistId}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#D4A853]/20 px-2.5 py-1.5 text-[11px] font-bold text-[#F5DFAC] ring-1 ring-[#D4A853]/40 hover:bg-[#D4A853]/30 disabled:opacity-40"
                  >
                    <Layers className="h-3 w-3" />
                    Đẩy nhóm ({filteredScreens.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkRestart()}
                    title="Khởi động lại bộ phát TV trên tất cả màn hình trong nhóm này"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#090B0F] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 hover:border-amber-400/50 hover:text-amber-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restart nhóm
                  </button>
                </div>
              </div>
            )}

            {filteredScreens.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-[#11151C] p-12 text-center">
                <Tv className="mx-auto mb-3 h-10 w-10 text-zinc-600" />
                <h2 className="text-base font-bold text-white">Chưa có TV nào được ghép</h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Cài app từ <code>tym-screen.vercel.app/apk</code> lên TV TCL rồi bấm &ldquo;Ghép TV Mới&rdquo;.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {filteredScreens.map((screen) => {
                  const venue = state.venues.find((v) => v.id === screen.venueId);
                  const online = isScreenOnline(screen.lastSeenAt);
                  const screenSchedules = state.schedules.filter((sc) => sc.screenId === screen.id);
                  const activeResolved = resolveActivePlaylist({
                    schedules: screenSchedules,
                    defaultPlaylistId: screen.defaultPlaylistId ?? null,
                    timezone: venue?.timezone ?? 'America/Toronto',
                  });
                  const activePlName =
                    state.playlists.find((p) => p.id === activeResolved.playlistId)?.name ??
                    'Chưa gán Playlist';
                  const awakeNow = isWithinActiveHours({
                    activeHours: screen.activeHours,
                    timezone: venue?.timezone ?? 'America/Toronto',
                  });
                  const latestRelease = state.latestAppRelease;
                  const outdated = latestRelease
                    ? isAppOutdated(screen.appVersion, latestRelease.versionName)
                    : false;
                  const canOta = supportsInAppOta(screen.appVersion);
                  const otaReady = Boolean(
                    latestRelease &&
                      screen.otaReadyVersion &&
                      screen.otaReadyVersion === latestRelease.versionName
                  );

                  return (
                    <article
                      key={screen.id}
                      className="rounded-2xl border border-white/10 bg-[#11151C] p-5 shadow-lg transition hover:border-[#D4A853]/30"
                    >
                      {/* Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                online
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-zinc-700/40 text-zinc-400 border border-white/10'
                              }`}
                            >
                              {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                              {online ? 'Online' : 'Offline Cache'}
                            </span>
                            <span
                              title="Phiên bản cấu hình đồng bộ (Manifest Version)"
                              className="rounded-md bg-white/5 px-2 py-0.5 font-mono text-[11px] text-zinc-400"
                            >
                              v{screen.manifestVersion}
                            </span>
                            {screen.appVersion && (
                              <span
                                title={
                                  outdated && latestRelease
                                    ? `TV đang dùng bản v${screen.appVersion} (bản mới nhất: v${latestRelease.versionName})`
                                    : canOta
                                      ? `App TV v${screen.appVersion} — Mới nhất · Hỗ trợ tự tải OTA`
                                      : `App TV v${screen.appVersion}`
                                }
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                  outdated
                                    ? 'border border-amber-400/35 bg-amber-500/15 text-amber-200'
                                    : 'border border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                                }`}
                              >
                                {outdated ? (
                                  <ArrowUpCircle className="h-3 w-3" />
                                ) : (
                                  <ShieldCheck className="h-3 w-3" />
                                )}
                                App v{screen.appVersion}
                                {outdated && latestRelease ? ` → v${latestRelease.versionName}` : canOta ? ' · OTA' : ''}
                              </span>
                            )}
                            {screen.activeHours?.enabled && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  awakeNow
                                    ? 'bg-[#D4A853]/15 text-[#F5DFAC] border border-[#D4A853]/30'
                                    : 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/35'
                                }`}
                              >
                                <Moon className="h-3 w-3" />
                                {awakeNow ? 'Giờ sáng' : 'Ngủ đen'}
                              </span>
                            )}
                            <span className="text-[11px] text-zinc-500">
                              {formatRelativeTime(screen.lastSeenAt)}
                            </span>
                          </div>
                          <h3 className="mt-2 text-lg font-bold text-white">{screen.name}</h3>
                          <p className="text-xs text-zinc-400">
                            {venue?.name ?? 'Chưa gắn quán'} · {venue?.timezone ?? 'America/Toronto'}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {(screen.tags ?? []).map((t) => (
                              <span
                                key={t}
                                className="rounded-md bg-white/6 px-2 py-0.5 text-[10px] font-medium text-zinc-300"
                              >
                                #{t}
                              </span>
                            ))}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingTagsScreen({
                                    id: screen.id,
                                    name: screen.name,
                                    raw: (screen.tags ?? []).join(', '),
                                  })
                                }
                                className="rounded-md border border-dashed border-white/15 px-1.5 py-0.5 text-[10px] text-zinc-400 hover:border-[#D4A853]/50 hover:text-[#F5DFAC]"
                              >
                                + Tag
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void patchScreen(
                                screen.id,
                                { requestScreenshot: true },
                                `Đã gửi lệnh chụp màn hình thật cho ${screen.name} (chờ 5–60 giây)...`
                              )
                            }
                            title="Chụp khung hình thật đang hiển thị trên TV ngoài quán"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#090B0F] px-2.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-[#D4A853]/50 hover:text-[#F5DFAC]"
                          >
                            <Camera className="h-3.5 w-3.5 text-[#D4A853]" />
                            {screen.screenshotRequestedAt ? 'Đang chụp...' : 'Chụp TV'}
                          </button>

                          <Link
                            href={`/tv-preview?screenId=${screen.id}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4A853]/40 bg-[#D4A853]/12 px-3 py-2 text-xs font-semibold text-[#F5DFAC] transition hover:bg-[#D4A853]/25"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Xem thử TV
                            <ExternalLink className="h-3 w-3 opacity-70" />
                          </Link>

                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => setRenamingScreen({ id: screen.id, name: screen.name })}
                                title="Đổi tên TV"
                                className="rounded-xl border border-white/10 bg-[#090B0F] p-2 text-zinc-400 transition hover:border-white/25 hover:text-white"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleDeleteScreen(screen)}
                                title="Ngắt ghép & xóa TV"
                                className="rounded-xl border border-white/10 bg-[#090B0F] p-2 text-zinc-500 transition hover:border-red-500/40 hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Live Captured Screenshot Strip + AI Vision QA (Sprint 6) */}
                      {screen.lastScreenshotUrl && (
                        <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-[#090B0F] p-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setScreenshotPreview({
                                    screenName: screen.name,
                                    url: screen.lastScreenshotUrl!,
                                    capturedAt: screen.lastScreenshotAt,
                                  })
                                }
                                className="h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-black hover:border-[#D4A853]"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={screen.lastScreenshotUrl}
                                  alt={`Ảnh thật ${screen.name}`}
                                  className="h-full w-full object-cover"
                                />
                              </button>
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold text-zinc-200">
                                  Ảnh chụp thực tế từ TV
                                </p>
                                <p className="text-[10px] text-zinc-500">
                                  Chụp {formatRelativeTime(screen.lastScreenshotAt)} · Bấm ảnh để phóng to
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleRunVisionAudit(screen)}
                                disabled={auditingVisionScreenId === screen.id}
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D4A853]/40 bg-[#D4A853]/12 px-2.5 py-1 text-[11px] font-semibold text-[#F5DFAC] hover:bg-[#D4A853]/25 disabled:opacity-50"
                              >
                                <Sparkles className="h-3 w-3" />
                                {auditingVisionScreenId === screen.id ? 'Đang soi...' : 'AI Kiểm Tra Ảnh'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setScreenshotPreview({
                                    screenName: screen.name,
                                    url: screen.lastScreenshotUrl!,
                                    capturedAt: screen.lastScreenshotAt,
                                  })
                                }
                                className="shrink-0 rounded-lg border border-white/12 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-[#D4A853]/50 hover:text-[#F5DFAC]"
                              >
                                Phóng to
                              </button>
                            </div>
                          </div>

                          {screen.lastVisionAudit && (
                            <div
                              className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                                screen.lastVisionAudit.status === 'healthy'
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                                  : screen.lastVisionAudit.status === 'critical'
                                    ? 'border-red-500/35 bg-red-500/10 text-red-200'
                                    : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                              }`}
                            >
                              <p className="font-semibold">
                                AI Vision QA ({screen.lastVisionAudit.status.toUpperCase()}):{' '}
                                <span className="font-normal">{screen.lastVisionAudit.summary}</span>
                              </p>
                              {screen.lastVisionAudit.detectedIssues?.length > 0 && (
                                <p className="mt-0.5 text-[10px] opacity-85">
                                  Phát hiện: {screen.lastVisionAudit.detectedIssues.join(' · ')}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Live Telemetry Bar */}
                      <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-white/8 bg-[#090B0F] p-3 sm:grid-cols-3">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                            Đang phát theo lịch
                          </p>
                          <p className="mt-0.5 truncate text-xs font-semibold text-[#E8C77B]">
                            {activePlName}
                          </p>
                          <p className="text-[10px] text-zinc-500">
                            {activeResolved.matchedScheduleName
                              ? `Khung: ${activeResolved.matchedScheduleName}`
                              : 'Playlist mặc định'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                            Clip gần nhất trên TV
                          </p>
                          <p className="mt-0.5 truncate text-xs font-medium text-zinc-200">
                            {screen.lastPlayingTitle || 'Đang chờ đồng bộ'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 sm:justify-end">
                          <HardDrive className="h-4 w-4 text-zinc-500" />
                          <div className="text-right">
                            <p className="text-xs font-semibold text-zinc-200">
                              {screen.freeStorageMb ? `${screen.freeStorageMb} MB trống` : 'N/A'}
                            </p>
                            <p className="text-[10px] text-zinc-500">
                              Cache offline: {screen.cacheFilesCount ?? 0} file
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Quick Controls */}
                      <div className="mt-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
                            <RotateCw className="h-3.5 w-3.5 text-[#D4A853]" />
                            {isAdmin ? 'Xoay màn hình & Tỷ lệ:' : 'Tỷ lệ hiển thị TV:'}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isAdmin && (
                              <>
                                {([0, 90, 180, 270] as OrientationDeg[]).map((deg) => (
                                  <button
                                    key={deg}
                                    type="button"
                                    onClick={() =>
                                      void patchScreen(
                                        screen.id,
                                        { orientationDeg: deg },
                                        `Đã đổi góc xoay ${screen.name} sang ${deg}° (v${screen.manifestVersion + 1})`
                                      )
                                    }
                                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                                      screen.orientationDeg === deg
                                        ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                                        : 'border-white/10 bg-[#090B0F] text-zinc-400 hover:border-white/25'
                                    }`}
                                  >
                                    {deg}°
                                  </button>
                                ))}
                                <span className="mx-1 h-4 w-px bg-white/10" />
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                void patchScreen(
                                  screen.id,
                                  { scaleMode: screen.scaleMode === 'fill' ? 'fit' : 'fill' },
                                  screen.scaleMode === 'fill'
                                    ? `Đã chuyển ${screen.name} sang Vừa khung (Fit)`
                                    : `Đã chuyển ${screen.name} sang Phủ tràn (Fill)`
                                )
                              }
                              title="Chuyển đổi giữa Vừa khung (Fit) và Phủ tràn màn hình (Fill)"
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                                screen.scaleMode === 'fill'
                                  ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                                  : 'border-white/10 bg-[#090B0F] text-zinc-300 hover:border-white/25'
                              }`}
                            >
                              {screen.scaleMode === 'fill' ? (
                                <>
                                  <Maximize2 className="h-3 w-3" /> Fill
                                </>
                              ) : (
                                <>
                                  <Minimize2 className="h-3 w-3" /> Fit
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Granular Volume Slider (0–100%) */}
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#090B0F] px-3 py-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                            {screen.muted ? (
                              <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                            )}
                            Âm lượng TV:{' '}
                            <strong className="font-mono text-zinc-200">
                              {screen.muted ? '0% (Tắt tiếng)' : `${screen.volumePct ?? 100}%`}
                            </strong>
                          </span>
                          <div className="flex items-center gap-1">
                            {[25, 50, 75, 100].map((pct) => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() =>
                                  void patchScreen(
                                    screen.id,
                                    { muted: false, volumePct: pct },
                                    `Đã chỉnh âm lượng ${screen.name} về ${pct}%`
                                  )
                                }
                                className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                                  !screen.muted && (screen.volumePct ?? 100) === pct
                                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                                    : 'border-white/10 bg-[#11151C] text-zinc-400 hover:border-white/25'
                                }`}
                              >
                                {pct}%
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <select
                            value={screen.defaultPlaylistId ?? ''}
                            onChange={(e) =>
                              void patchScreen(
                                screen.id,
                                { defaultPlaylistId: e.target.value || null },
                                `Đã đổi Playlist mặc định cho ${screen.name}`
                              )
                            }
                            aria-label="Playlist mặc định"
                            className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                          >
                            <option value="">-- Chưa chọn Playlist mặc định --</option>
                            {state.playlists.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.items.length} clip)
                              </option>
                            ))}
                          </select>

                          <div className="flex flex-wrap items-center gap-2">

                          <button
                            type="button"
                            onClick={() =>
                              void patchScreen(
                                screen.id,
                                { muted: !screen.muted },
                                screen.muted
                                  ? `Đã bật tiếng cho ${screen.name}`
                                  : `Đã tắt tiếng cho ${screen.name}`
                              )
                            }
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                              screen.muted
                                ? 'border-white/12 bg-[#090B0F] text-zinc-300'
                                : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                            }`}
                          >
                            {screen.muted ? (
                              <>
                                <VolumeX className="h-3.5 w-3.5" /> Tắt tiếng
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3.5 w-3.5" /> Có tiếng
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setActiveHoursScreen(screen)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                              screen.activeHours?.enabled
                                ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
                                : 'border-white/12 bg-[#090B0F] text-zinc-300 hover:border-indigo-400/40'
                            }`}
                          >
                            <Moon className="h-3.5 w-3.5" />
                            {screen.activeHours?.enabled ? 'Ngủ đen: BẬT' : 'Giờ ngủ đen'}
                          </button>

                          <button
                            type="button"
                            onClick={() => setMarketingScreen(screen)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                              screen.flashNotice?.enabled ||
                              screen.overlayConfig?.qrEnabled ||
                              screen.overlayConfig?.tickerEnabled
                                ? 'border-[#D4A853]/50 bg-[#D4A853]/18 text-[#F5DFAC] hover:bg-[#D4A853]/28'
                                : 'border-white/12 bg-[#090B0F] text-zinc-300 hover:border-[#D4A853]/40'
                            }`}
                          >
                            <Megaphone className="h-3.5 w-3.5" />
                            {screen.flashNotice?.enabled
                              ? 'Thông báo: BẬT'
                              : screen.overlayConfig?.qrEnabled || screen.overlayConfig?.tickerEnabled
                                ? 'QR / Chữ chạy: BẬT'
                                : 'Thông báo & QR'}
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                void patchScreen(
                                  screen.id,
                                  { pixelShiftEnabled: !screen.pixelShiftEnabled },
                                  screen.pixelShiftEnabled
                                    ? `Đã tắt chống lưu ảnh (Pixel Shift) trên ${screen.name}`
                                    : `Đã bật chống lưu ảnh (±3px mỗi 10 phút) bảo vệ tấm nền ${screen.name}`
                                )
                              }
                              title="Dịch nhẹ khung hình ±3px mỗi 10 phút giúp chống lưu ảnh/cháy tấm nền khi chiếu menu tĩnh"
                              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                                screen.pixelShiftEnabled
                                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                                  : 'border-white/12 bg-[#090B0F] text-zinc-300 hover:border-emerald-500/40'
                              }`}
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              {screen.pixelShiftEnabled ? 'Chống lưu ảnh: BẬT' : 'Chống lưu ảnh'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              void patchScreen(
                                screen.id,
                                { requestRestart: true },
                                `Đã gửi lệnh khởi động lại bộ phát (dọn RAM) tới ${screen.name}`
                              )
                            }
                            title="Khởi động lại bộ phát video trên TV từ xa (tự làm mới RAM mỗi 04:00 sáng)"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-200"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restart TV
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void patchScreen(
                                screen.id,
                                { forceBump: true },
                                `Đã gửi lệnh Force Sync (v${screen.manifestVersion + 1}) xuống ${screen.name}`
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-[#D4A853]/50 hover:text-[#F5DFAC]"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Force Sync
                          </button>
                          </div>
                        </div>

                        {/* OTA Firmware / App Update Banner when TV is behind latest release (Admin only) */}
                        {isAdmin && outdated && latestRelease && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2.5">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-amber-200">
                                {otaReady
                                  ? `Đã tải sẵn bản v${latestRelease.versionName} trong TV (SHA-256 OK)`
                                  : canOta
                                    ? `Có bản mới v${latestRelease.versionName} · TV đang tự tải ngầm`
                                    : `Bản v${screen.appVersion} chưa có OTA tự động · Cần lên v${latestRelease.versionName} 1 lần cuối`}
                              </p>
                              <p className="mt-0.5 truncate text-[10px] text-amber-200/70">
                                {screen.otaPromptAt && canOta
                                  ? `Đã đẩy lệnh cập nhật ${formatRelativeTime(screen.otaPromptAt)} · Bấm OK trên remote để cài`
                                  : latestRelease.releaseNotes}
                              </p>
                            </div>
                            {canOta ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void patchScreen(
                                    screen.id,
                                    { triggerOtaPrompt: true },
                                    `Đã gửi lệnh mở bảng Update v${latestRelease.versionName} trên ${screen.name} — bấm 1 nút OK trên remote!`
                                  )
                                }
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#D4A853] px-3 py-1.5 text-xs font-bold text-[#090B0F] transition hover:bg-[#E8C77B]"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Đẩy cài đặt v{latestRelease.versionName}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setOtaGuideScreen(screen)}
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-400/25"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Cài lên v{latestRelease.versionName}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ===================== TAB 2: MEDIA LIBRARY ===================== */}
        {tab === 'media' && (
          <section className="space-y-6">
            <MediaUploadPanel
              venues={state.venues}
              selectedVenueId={selectedVenueFilter === 'all' ? state.venues[0]?.id ?? '' : selectedVenueFilter}
              onUploaded={fetchState}
            />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {filteredMedia.map((asset) => (
                <div
                  key={asset.id}
                  className="group overflow-hidden rounded-2xl border border-white/10 bg-[#11151C] transition hover:border-[#D4A853]/40"
                >
                  <div
                    onClick={() => setPreviewAsset(asset)}
                    className="relative aspect-[9/14] cursor-pointer overflow-hidden bg-black"
                  >
                    {asset.mediaType === 'video' ? (
                      <video
                        src={asset.publicUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={asset.publicUrl}
                        alt={asset.title}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25" />
                    <span className="absolute left-2.5 top-2.5 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase text-[#E8C77B] backdrop-blur">
                      {asset.mediaType === 'video' ? `MP4 · ${asset.durationSec}s` : 'IMAGE'}
                    </span>
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] text-zinc-300">
                      <span>
                        {asset.width && asset.height ? `${asset.width}×${asset.height}` : 'HD'}
                      </span>
                      <span>{formatBytes(asset.fileSizeBytes)}</span>
                    </div>
                  </div>

                  <div className="p-3.5">
                    <h4 className="line-clamp-2 text-xs font-bold text-white">{asset.title}</h4>
                    <div className="mt-2 flex items-center justify-between">
                      <code className="text-[10px] text-zinc-500">
                        SHA: {asset.sha256.slice(0, 10)}…
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMedia(asset.id)}
                        title="Xóa file"
                        className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-red-500/15 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ===================== TAB 3: PLAYLISTS ===================== */}
        {tab === 'playlists' && (
          <section className="grid gap-6 lg:grid-cols-12">
            {/* Left sidebar: list + create */}
            <div className="space-y-4 lg:col-span-4">
              <div className="rounded-2xl border border-white/10 bg-[#11151C] p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Danh Sách Playlist ({state.playlists.length})
                </h3>
                <div className="space-y-2">
                  {state.playlists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => setSelectedPlaylistId(pl.id)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        pl.id === selectedPlaylistId
                          ? 'border-[#D4A853] bg-[#D4A853]/12'
                          : 'border-white/8 bg-[#090B0F] hover:border-white/20'
                      }`}
                    >
                      <p className="text-sm font-bold text-white">{pl.name}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">
                        {pl.items.length} clip · Tổng{' '}
                        {pl.items.reduce((acc, it) => {
                          const m = state.mediaAssets.find((a) => a.id === it.mediaId);
                          return acc + (it.durationSec ?? m?.durationSec ?? 10);
                        }, 0)}
                        s / vòng lặp
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleCreatePlaylist}
                className="rounded-2xl border border-white/10 bg-[#11151C] p-4 space-y-3"
              >
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#E8C77B]">
                  + Tạo Playlist Mới
                </h4>
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="VD: Menu Sáng Bánh Mì + Cà Phê"
                  required
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                />
                <input
                  type="text"
                  value={newPlaylistDesc}
                  onChange={(e) => setNewPlaylistDesc(e.target.value)}
                  placeholder="Mô tả ngắn (tuỳ chọn)"
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#D4A853]/20 py-2 text-xs font-bold text-[#F5DFAC] ring-1 ring-[#D4A853]/40 transition hover:bg-[#D4A853]/30"
                >
                  Tạo Playlist
                </button>
              </form>
            </div>

            {/* Right panel: reorder items + add media */}
            <div className="space-y-4 lg:col-span-8">
              {activePlaylist ? (
                <>
                  <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-white">{activePlaylist.name}</h3>
                        {activePlaylist.description && (
                          <p className="text-xs text-zinc-400">{activePlaylist.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDeletePlaylist(activePlaylist)}
                          title="Xóa Playlist này"
                          className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs font-semibold text-zinc-400 transition hover:border-red-500/40 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSavePlaylist()}
                          disabled={savingPlaylist}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-4 py-2 text-xs font-bold text-black shadow-lg shadow-[#D4A853]/15 transition hover:brightness-110 disabled:opacity-50"
                        >
                          <Save className="h-4 w-4" />
                          {savingPlaylist ? 'Đang lưu...' : 'Lưu & Đẩy Lên TV'}
                        </button>
                      </div>
                    </div>

                    {draftItems.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-white/12 py-8 text-center text-xs text-zinc-500">
                        Playlist đang trống — bấm &ldquo;+ Thêm&rdquo; ở kho Media phía dưới.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {draftItems.map((item, idx) => {
                          const media = state.mediaAssets.find((m) => m.id === item.mediaId);
                          return (
                            <div
                              key={`${item.mediaId}-${idx}`}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#090B0F] px-3.5 py-2.5"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#D4A853]/15 font-mono text-xs font-bold text-[#E8C77B]">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-white">
                                    {media?.title ?? 'Media không tồn tại'}
                                  </p>
                                  <p className="text-[10px] text-zinc-500">
                                    {media?.mediaType === 'video' ? 'Video MP4' : 'Poster Ảnh'} ·{' '}
                                    {media ? formatBytes(media.fileSizeBytes) : ''}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                                  <Clock className="h-3 w-3" />
                                  <input
                                    type="number"
                                    min={3}
                                    max={600}
                                    value={item.durationSec}
                                    onChange={(e) => {
                                      const val = Math.max(3, Number(e.target.value) || 10);
                                      setDraftItems((prev) =>
                                        prev.map((p, i) =>
                                          i === idx ? { ...p, durationSec: val } : p
                                        )
                                      );
                                    }}
                                    className="w-14 rounded-lg border border-white/12 bg-[#11151C] px-2 py-1 text-center text-xs text-white outline-none focus:border-[#D4A853]"
                                  />
                                  <span>giây</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => moveDraftItem(idx, -1)}
                                  disabled={idx === 0}
                                  className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white disabled:opacity-30"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveDraftItem(idx, 1)}
                                  disabled={idx === draftItems.length - 1}
                                  className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white disabled:opacity-30"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="rounded-lg border border-white/10 p-1.5 text-zinc-500 hover:border-red-500/40 hover:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Quick-add from library */}
                  <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-400">
                      Thêm Clip Từ Thư Viện Vào Playlist Này
                    </h4>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {state.mediaAssets.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) => [
                              ...prev,
                              { mediaId: m.id, durationSec: m.durationSec },
                            ])
                          }
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#090B0F] px-3 py-2.5 text-left transition hover:border-[#D4A853]/50"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-zinc-100">
                              {m.title}
                            </p>
                            <p className="text-[10px] text-zinc-500">
                              {m.mediaType.toUpperCase()} · {m.durationSec}s
                            </p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-[#D4A853]/15 px-2 py-1 text-[11px] font-bold text-[#E8C77B]">
                            + Thêm
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-[#11151C] p-8 text-center text-xs text-zinc-400">
                  Chọn hoặc tạo 1 Playlist ở cột bên trái để chỉnh sửa.
                </div>
              )}
            </div>
          </section>
        )}

        {/* ===================== TAB 4: DAYPARTING SCHEDULES ===================== */}
        {tab === 'schedules' && (
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <form
                onSubmit={handleCreateSchedule}
                className="rounded-2xl border border-white/10 bg-[#11151C] p-5 space-y-4"
              >
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Tạo Lịch Chạy Khung Giờ (Offline-Safe Dayparting)
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    TV tải sẵn mọi Playlist & tự chuyển theo đồng hồ thực tế dù rớt Wi-Fi.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Màn hình TV</label>
                  <select
                    value={schedScreenId}
                    onChange={(e) => setSchedScreenId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                  >
                    {state.screens.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Tên khung giờ
                  </label>
                  <input
                    type="text"
                    value={schedName}
                    onChange={(e) => setSchedName(e.target.value)}
                    placeholder="VD: Khung Sáng Xôi Gà (10:30–14:00)"
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Playlist sẽ chạy
                  </label>
                  <select
                    value={schedPlaylistId}
                    onChange={(e) => setSchedPlaylistId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                  >
                    {state.playlists.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Các ngày trong tuần
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {DAY_LABELS.map((d) => {
                      const active = schedDays.includes(d.iso);
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          onClick={() =>
                            setSchedDays((prev) =>
                              active ? prev.filter((x) => x !== d.iso) : [...prev, d.iso].sort()
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                              : 'border-white/10 bg-[#090B0F] text-zinc-400'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Từ giờ</label>
                    <input
                      type="time"
                      value={schedStart}
                      onChange={(e) => setSchedStart(e.target.value)}
                      className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-2.5 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Đến giờ</label>
                    <input
                      type="time"
                      value={schedEnd}
                      onChange={(e) => setSchedEnd(e.target.value)}
                      className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-2.5 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Độ ưu tiên</label>
                    <input
                      type="number"
                      value={schedPriority}
                      onChange={(e) => setSchedPriority(Number(e.target.value) || 10)}
                      className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-2.5 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    />
                  </div>
                </div>

                {/* Campaign Date Window (Auto Start & Auto Expiry) */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">
                      Ngày bắt đầu (tuỳ chọn)
                    </label>
                    <input
                      type="date"
                      value={schedStartDate}
                      onChange={(e) => setSchedStartDate(e.target.value)}
                      className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-2.5 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">
                      Ngày tự hết hạn (tuỳ chọn)
                    </label>
                    <input
                      type="date"
                      value={schedEndDate}
                      onChange={(e) => setSchedEndDate(e.target.value)}
                      className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-2.5 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] py-2.5 text-xs font-bold text-black shadow-lg shadow-[#D4A853]/15 transition hover:brightness-110"
                >
                  Lưu Khung Giờ & Đồng Bộ TV
                </button>
              </form>

              {/* TCL Fire TV Power Routine tip */}
              <div className="rounded-2xl border border-[#D4A853]/25 bg-[#D4A853]/8 p-4 text-xs text-zinc-300 space-y-1.5">
                <p className="flex items-center gap-1.5 font-bold text-[#E8C77B]">
                  <Sparkles className="h-4 w-4" />
                  Mẹo Tự Bật / Tắt Nguồn TV TCL Fire TV (Miễn Phí)
                </p>
                <p className="text-zinc-400 leading-relaxed">
                  Tạo 3 Alexa Routines trên điện thoại: <strong>10:25 sáng (T4–CN)</strong> bật TV
                  + mở TYM Screen; <strong>20:05 tối (T4–CN)</strong> tắt TV; và{' '}
                  <strong>12:00 trưa Thứ 3</strong> bật 5 phút rồi tắt để TV không bị ngủ sâu
                  (anti-deep-sleep) qua 2 ngày nghỉ T2–T3.
                </p>
              </div>
            </div>

            <div className="space-y-3 lg:col-span-7">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Các Khung Giờ Đang Kích Hoạt ({state.schedules.length})
              </h3>
              {state.schedules.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/12 bg-[#11151C] p-10 text-center text-xs text-zinc-500">
                  Chưa có khung giờ riêng — mọi TV đang chạy Playlist mặc định cả ngày.
                </div>
              ) : (
                state.schedules.map((sc) => {
                  const scr = state.screens.find((s) => s.id === sc.screenId);
                  const pl = state.playlists.find((p) => p.id === sc.playlistId);
                  return (
                    <div
                      key={sc.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#11151C] p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-[#D4A853]/15 px-2 py-0.5 text-[10px] font-bold text-[#E8C77B]">
                            Priority {sc.priority}
                          </span>
                          <span className="text-xs font-bold text-white">{sc.name}</span>
                        </div>
                        <p className="text-xs text-zinc-400">
                          TV: <strong className="text-zinc-200">{scr?.name ?? 'TV'}</strong> · Phát:{' '}
                          <strong className="text-[#E8C77B]">{pl?.name ?? 'Playlist'}</strong>
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                          <span className="rounded bg-black/50 px-2 py-0.5 font-mono text-zinc-200">
                            {sc.startTime} → {sc.endTime}
                          </span>
                          <span>
                            {sc.daysOfWeek
                              .map((d) => DAY_LABELS.find((x) => x.iso === d)?.label ?? d)
                              .join(', ')}
                          </span>
                          {(sc.startDate || sc.endDate) && (
                            <span className="rounded bg-[#D4A853]/15 px-2 py-0.5 font-mono text-[10px] text-[#F5DFAC]">
                              Chiến dịch: {sc.startDate || 'Ngay lập tức'} → {sc.endDate || 'Không hết hạn'}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSchedule(sc.id)}
                        className="rounded-xl border border-white/10 p-2 text-zinc-400 transition hover:border-red-500/40 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* ===================== TAB 5: VENUES / MULTI-TENANT ===================== */}
        {tab === 'venues' && (
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              {state.venues.map((venue) => {
                const tvCount = state.screens.filter((s) => s.venueId === venue.id).length;
                return (
                  <div
                    key={venue.id}
                    className="rounded-2xl border border-white/10 bg-[#11151C] p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-white">{venue.name}</h3>
                        <p className="mt-1 text-xs text-zinc-400">
                          {venue.address || 'Chưa cập nhật địa chỉ'}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          Múi giờ: <code>{venue.timezone}</code>
                          {venue.phone ? ` · SĐT: ${venue.phone}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-xl bg-[#D4A853]/15 px-3 py-1.5 text-xs font-bold text-[#E8C77B]">
                          {tvCount} màn hình
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingVenue({
                              id: venue.id,
                              name: venue.name,
                              address: venue.address ?? '',
                              phone: venue.phone ?? '',
                              timezone: venue.timezone,
                            })
                          }
                          title="Chỉnh sửa thông tin quán"
                          className="rounded-xl border border-white/10 bg-[#090B0F] p-2 text-zinc-400 hover:border-white/25 hover:text-white"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteVenue(venue)}
                          title="Xóa quán"
                          className="rounded-xl border border-white/10 bg-[#090B0F] p-2 text-zinc-500 hover:border-red-500/40 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleCreateVenue}
              className="rounded-2xl border border-white/10 bg-[#11151C] p-5 space-y-4 lg:col-span-5 h-fit"
            >
              <div>
                <h3 className="text-sm font-bold text-white">Thêm Quán / Khách Hàng Mới</h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Mở rộng TYM Screen cho các nhà hàng, tiệm bánh, quán trà sữa mới của TYM Production.
                </p>
              </div>
              <input
                type="text"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="Tên quán (VD: Phở Sài Gòn — Montréal)"
                required
                className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
              />
              <input
                type="text"
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                placeholder="Địa chỉ quán"
                className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={venuePhone}
                  onChange={(e) => setVenuePhone(e.target.value)}
                  placeholder="Số điện thoại"
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                />
                <select
                  value={venueTimezone}
                  onChange={(e) => setVenueTimezone(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2.5 text-xs text-white outline-none focus:border-[#D4A853]"
                >
                  <option value="America/Toronto">America/Toronto (EST/EDT)</option>
                  <option value="America/Vancouver">America/Vancouver (PST)</option>
                  <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh (ICT)</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] py-2.5 text-xs font-bold text-black transition hover:brightness-110"
              >
                + Thêm Khách Hàng
              </button>
            </form>
          </section>
        )}
        {/* ===================== TAB 6: PROOF OF PLAY & AGENCY PORTAL ===================== */}
        {tab === 'analytics' && (
          <AnalyticsAndAgencyTab
            isAdmin={isAdmin}
            venues={state.venues}
            selectedVenueFilter={selectedVenueFilter}
            studioUsers={state.studioUsers ?? []}
            initialCustomDomain={state.customDomain ?? null}
            onRefreshState={fetchState}
            onToast={showToast}
          />
        )}
      </main>

      {/* Pairing Modal */}
      {showPairingModal && (
        <PairingModal
          venues={state.venues}
          playlists={state.playlists}
          onClose={() => setShowPairingModal(false)}
          onSuccess={async () => {
            await fetchState();
            showToast('Ghép TV mới thành công! TV sẽ tự tải video về bộ nhớ offline.');
          }}
        />
      )}

      {/* Active Hours / Blackout Sleep Modal */}
      {activeHoursScreen && (
        <ActiveHoursModal
          screen={activeHoursScreen}
          timezone={
            state.venues.find((v) => v.id === activeHoursScreen.venueId)?.timezone ??
            'America/Toronto'
          }
          onClose={() => setActiveHoursScreen(null)}
          onSave={async (cfg) => {
            await patchScreen(
              activeHoursScreen.id,
              { activeHours: cfg },
              cfg.enabled
                ? `Đã bật lịch Ngủ Đen màn hình cho ${activeHoursScreen.name} (đang đồng bộ TV!)`
                : `Đã tắt lịch Ngủ Đen — ${activeHoursScreen.name} chạy 24/7`
            );
          }}
        />
      )}

      {/* One-time Upgrade Guide Modal for legacy < v1.3.0 TVs */}
      {otaGuideScreen && state.latestAppRelease && (
        <div
          onClick={() => setOtaGuideScreen(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#D4A853]/35 bg-[#11151C] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D4A853]">
                  Kích hoạt OTA tự tải ngầm
                </p>
                <h3 className="mt-1 text-base font-bold text-white">
                  Nâng {otaGuideScreen.name} lên v{state.latestAppRelease.versionName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOtaGuideScreen(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-zinc-300">
              TV này đang chạy <strong className="text-amber-200">v{otaGuideScreen.appVersion}</strong> (chưa có module tự tải APK ngầm). Chỉ cần cài đè bản{' '}
              <strong className="text-white">v{state.latestAppRelease.versionName}</strong> qua Downloader đúng{' '}
              <strong className="text-[#F5DFAC]">1 lần cuối</strong> — từ các bản sau TV sẽ tự tải APK ngầm và bạn chỉ việc bấm nút &ldquo;Đẩy cài đặt&rdquo; ngay từ đây.
            </p>

            <ol className="mt-4 space-y-2 rounded-xl border border-white/10 bg-[#090B0F] p-3.5 text-xs text-zinc-200">
              <li>
                <span className="font-bold text-[#D4A853]">1.</span> Mở app <strong>Downloader</strong> trên TV TCL.
              </li>
              <li>
                <span className="font-bold text-[#D4A853]">2.</span> Nhập đúng link:{' '}
                <code className="rounded bg-white/10 px-1.5 py-0.5 text-[#F5DFAC]">
                  tym-screen.vercel.app/apk
                </code>
              </li>
              <li>
                <span className="font-bold text-[#D4A853]">3.</span> Chọn <strong>Update / Install</strong> đè lên app cũ (giữ nguyên ghép nối, video 4K &amp; lịch ngủ đen).
              </li>
            </ol>

            <p className="mt-3 text-[11px] text-zinc-400">
              Mẹo sau khi lên v{state.latestAppRelease.versionName}: Trong <em>Settings → Device &amp; Software → Developer Options → Install Unknown Apps</em>, bật <strong>ON</strong> cho <strong>TYM Screen</strong> 1 lần để các lần cập nhật sau chỉ cần bấm 1 nút OK.
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <a
                href="/apk"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                Tải APK v{state.latestAppRelease.versionName}
              </a>
              <button
                type="button"
                onClick={() => setOtaGuideScreen(null)}
                className="rounded-xl bg-[#D4A853] px-4 py-2 text-xs font-bold text-[#090B0F] hover:bg-[#E8C77B]"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Flash Notice + QR Code + Scrolling Ticker Overlay Modal */}
      {marketingScreen && (
        <MarketingOverlayModal
          screen={marketingScreen}
          onClose={() => setMarketingScreen(null)}
          onSave={async ({ flashNotice, overlayConfig }) => {
            await patchScreen(
              marketingScreen.id,
              { flashNotice, overlayConfig },
              `Đã cập nhật Thông báo / QR / Chữ chạy cho ${marketingScreen.name} (đang đồng bộ TV!)`
            );
          }}
        />
      )}

      {/* Offline Alert Settings Modal */}
      {showAlertModal && (
        <AlertSettingsModal
          initialSettings={
            state.alertSettings ?? {
              offlineThresholdMin: 15,
              telegramBotToken: null,
              telegramChatId: null,
              webhookUrl: null,
            }
          }
          activeAlerts={state.offlineAlerts ?? []}
          onClose={() => setShowAlertModal(false)}
          onSaved={fetchState}
        />
      )}

      {/* Edit Screen Tags Modal */}
      {editingTagsScreen && (
        <div
          onClick={() => setEditingTagsScreen(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const parsed = editingTagsScreen.raw
                .split(',')
                .map((x) => x.trim().toLowerCase().replace(/^#/, ''))
                .filter(Boolean);
              await patchScreen(
                editingTagsScreen.id,
                { tags: parsed },
                `Đã cập nhật nhóm Tag cho ${editingTagsScreen.name}`
              );
              setEditingTagsScreen(null);
            }}
            className="w-full max-w-sm rounded-2xl border border-[#D4A853]/35 bg-[#11151C] p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-sm font-bold text-white">Gắn Nhóm Tag — {editingTagsScreen.name}</h3>
              <p className="mt-1 text-xs text-zinc-400">
                Nhập các tag cách nhau bằng dấu phẩy (VD: <code>cua-kinh, menu-chinh, brossard</code>).
              </p>
            </div>
            <input
              type="text"
              value={editingTagsScreen.raw}
              onChange={(e) => setEditingTagsScreen({ ...editingTagsScreen, raw: e.target.value })}
              placeholder="cua-kinh, brossard"
              className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#D4A853]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTagsScreen(null)}
                className="rounded-xl border border-white/12 px-3.5 py-2 text-xs text-zinc-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#D4A853] px-4 py-2 text-xs font-bold text-black"
              >
                Lưu Tag
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename TV Modal */}
      {renamingScreen && (
        <div
          onClick={() => setRenamingScreen(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!renamingScreen.name.trim()) return;
              await patchScreen(
                renamingScreen.id,
                { name: renamingScreen.name.trim() },
                `Đã đổi tên TV thành "${renamingScreen.name.trim()}"`
              );
              setRenamingScreen(null);
            }}
            className="w-full max-w-sm rounded-2xl border border-[#D4A853]/35 bg-[#11151C] p-5 space-y-4 shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white">Đổi Tên Màn Hình TV</h3>
            <input
              type="text"
              value={renamingScreen.name}
              onChange={(e) => setRenamingScreen({ ...renamingScreen, name: e.target.value })}
              required
              className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#D4A853]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingScreen(null)}
                className="rounded-xl border border-white/12 px-3.5 py-2 text-xs text-zinc-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#D4A853] px-4 py-2 text-xs font-bold text-black"
              >
                Lưu tên mới
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Venue Modal */}
      {editingVenue && (
        <div
          onClick={() => setEditingVenue(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEditedVenue}
            className="w-full max-w-md rounded-2xl border border-[#D4A853]/35 bg-[#11151C] p-5 space-y-3.5 shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white">Chỉnh Sửa Thông Tin Quán</h3>
            <input
              type="text"
              value={editingVenue.name}
              onChange={(e) => setEditingVenue({ ...editingVenue, name: e.target.value })}
              required
              placeholder="Tên quán"
              className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
            />
            <input
              type="text"
              value={editingVenue.address}
              onChange={(e) => setEditingVenue({ ...editingVenue, address: e.target.value })}
              placeholder="Địa chỉ"
              className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={editingVenue.phone}
                onChange={(e) => setEditingVenue({ ...editingVenue, phone: e.target.value })}
                placeholder="Số điện thoại"
                className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
              />
              <input
                type="text"
                value={editingVenue.timezone}
                onChange={(e) => setEditingVenue({ ...editingVenue, timezone: e.target.value })}
                placeholder="America/Toronto"
                className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingVenue(null)}
                className="rounded-xl border border-white/12 px-3.5 py-2 text-xs text-zinc-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#D4A853] px-4 py-2 text-xs font-bold text-black"
              >
                Lưu thay đổi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Live TV Screenshot Lightbox */}
      {screenshotPreview && (
        <div
          onClick={() => setScreenshotPreview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#11151C]"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div>
                <p className="text-xs font-bold text-white">
                  Ảnh chụp thực tế — {screenshotPreview.screenName}
                </p>
                <p className="text-[10px] text-zinc-400">
                  Cập nhật {formatRelativeTime(screenshotPreview.capturedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScreenshotPreview(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-black p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={screenshotPreview.url}
                alt={screenshotPreview.screenName}
                className="max-h-[75vh] w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Media Preview Lightbox */}
      {previewAsset && (
        <div
          onClick={() => setPreviewAsset(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] max-w-md flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#11151C]"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <p className="truncate text-xs font-bold text-white">{previewAsset.title}</p>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-black">
              {previewAsset.mediaType === 'video' ? (
                <video
                  src={previewAsset.publicUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="max-h-[75vh] w-full object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewAsset.publicUrl}
                  alt={previewAsset.title}
                  className="max-h-[75vh] w-full object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
