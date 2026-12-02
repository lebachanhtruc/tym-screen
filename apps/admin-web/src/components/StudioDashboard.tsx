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
  Sun,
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
  ChevronDown,
  ChevronUp,
  Search,
  GripVertical,
  SlidersHorizontal,
  Check,
  HelpCircle,
  UploadCloud,
  KeyRound,
  CreditCard,
  PauseCircle,
  PlayCircle,
  Link2,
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
  VenueBillingStatus,
  VenuePlanTier,
} from '@/lib/types';
import {
  isAppOutdated,
  supportsInAppOta,
  type AppReleaseConfig,
} from '@/lib/app-release';
import { isWithinActiveHours, resolveActivePlaylist } from '@/lib/schedule-evaluator';
import { STUDIO_COPY, type StudioLocale } from '@/lib/i18n';
import { STUDIO_TIPS } from '@/lib/tooltips';
import { PairingModal } from './PairingModal';
import { MediaUploadPanel } from './MediaUploadPanel';
import { ActiveHoursModal } from './ActiveHoursModal';
import { AlertSettingsModal } from './AlertSettingsModal';
import { MarketingOverlayModal } from './MarketingOverlayModal';
import { AnalyticsAndAgencyTab } from './AnalyticsAndAgencyTab';
import { ConfirmModal, type ConfirmDialogState } from './ConfirmModal';
import { ScheduleTimeline24h } from './ScheduleTimeline24h';
import { QuickPublishModal } from './QuickPublishModal';
import { QuickGuideModal } from './QuickGuideModal';
import { ChangePasswordModal } from './ChangePasswordModal';
import { StudioTooltipLayer } from './StudioTooltipLayer';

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

function getVenueInitials(name?: string | null): string {
  if (!name?.trim()) return 'TV';
  const words = name
    .replace(/[—–\-|·]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+/u, ''))
    .filter(Boolean);
  if (words.length === 0) return 'TV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function StudioDashboard({
  onLogout,
  locale = 'vi',
  onChangeLocale,
}: {
  onLogout: () => Promise<void>;
  locale?: StudioLocale;
  onChangeLocale?: (next: StudioLocale) => void;
}) {
  const t = STUDIO_COPY[locale];
  const tips = STUDIO_TIPS[locale];
  const [tab, setTab] = useState<TabKey>('screens');
  const [state, setState] = useState<DashboardStateResponse | null>(null);
  const [selectedVenueFilter, setSelectedVenueFilter] = useState<string>('all');
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>('all');
  const [bulkPlaylistId, setBulkPlaylistId] = useState<string>('');
  const [editingTagsScreen, setEditingTagsScreen] = useState<{ id: string; name: string; raw: string } | null>(null);
  const [auditingVisionScreenId, setAuditingVisionScreenId] = useState<string | null>(null);
  const [expandedAdvanced, setExpandedAdvanced] = useState<Record<string, boolean>>({});
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'video' | 'image'>('all');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dismissedOnboarding, setDismissedOnboarding] = useState(false);
  const [showQuickPublish, setShowQuickPublish] = useState(false);
  const [quickPublishScreenId, setQuickPublishScreenId] = useState<string | undefined>(undefined);
  const [quickPublishMediaId, setQuickPublishMediaId] = useState<string | undefined>(undefined);
  const [showQuickGuide, setShowQuickGuide] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [showPairingModal, setShowPairingModal] = useState(false);
  const [repairTargetScreen, setRepairTargetScreen] = useState<Screen | null>(null);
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
    logoUrl: string;
  } | null>(null);
  const [uploadingLogoVenueId, setUploadingLogoVenueId] = useState<string | null>(null);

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
  const schedPriority = 20;

  // Venue form state
  const [venueName, setVenueName] = useState('');
  const [venueTimezone, setVenueTimezone] = useState('America/Toronto');
  const [venueAddress, setVenueAddress] = useState('');
  const [venuePhone, setVenuePhone] = useState('');
  const [venuePlanTier, setVenuePlanTier] = useState<VenuePlanTier>('pro');
  const [venueBillingStatus, setVenueBillingStatus] = useState<VenueBillingStatus>('trial');
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [daylightMode, setDaylightMode] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem('tym_studio_theme') === 'light';
    setDaylightMode(saved);
    document.documentElement.classList.toggle('tym-daylight', saved);
    return () => {
      document.documentElement.classList.remove('tym-daylight');
    };
  }, []);

  function toggleDaylightMode() {
    setDaylightMode((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('tym_studio_theme', next ? 'light' : 'dark');
        document.documentElement.classList.toggle('tym-daylight', next);
      }
      return next;
    });
  }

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
    const q = mediaSearch.trim().toLowerCase();
    return state.mediaAssets.filter((m) => {
      if (selectedVenueFilter !== 'all' && m.venueId && m.venueId !== selectedVenueFilter) {
        return false;
      }
      if (mediaTypeFilter !== 'all' && m.mediaType !== mediaTypeFilter) {
        return false;
      }
      if (q && !m.title.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [state, selectedVenueFilter, mediaTypeFilter, mediaSearch]);

  const isPlaylistDirty = useMemo(() => {
    if (!activePlaylist || !state) return false;
    const saved = activePlaylist.items
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((it) => {
        const m = state.mediaAssets.find((a) => a.id === it.mediaId);
        return { mediaId: it.mediaId, durationSec: it.durationSec ?? m?.durationSec ?? 10 };
      });
    if (saved.length !== draftItems.length) return true;
    return saved.some(
      (s, i) => s.mediaId !== draftItems[i]?.mediaId || s.durationSec !== draftItems[i]?.durationSec
    );
  }, [activePlaylist, state, draftItems]);

  function selectPlaylistSafely(nextId: string) {
    if (nextId === selectedPlaylistId) return;
    if (isPlaylistDirty) {
      setConfirmDialog({
        title: 'Playlist có thay đổi chưa lưu',
        message: 'Bạn vừa chỉnh sửa thứ tự hoặc danh sách clip nhưng chưa bấm "Lưu & Đẩy Lên TV". Bạn có muốn bỏ thay đổi để chuyển sang Playlist khác?',
        confirmLabel: 'Bỏ thay đổi & Chuyển',
        destructive: true,
        onConfirm: () => {
          setSelectedPlaylistId(nextId);
        },
      });
      return;
    }
    setSelectedPlaylistId(nextId);
  }

  function reorderDraftItem(fromIdx: number, toIdx: number) {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || toIdx >= draftItems.length) return;
    setDraftItems((prev) => {
      const next = prev.slice();
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  }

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

  function handleBulkRestart() {
    const tag = selectedTagFilter === 'all' ? '__all__' : selectedTagFilter;
    setConfirmDialog({
      title: 'Khởi động lại bộ phát TV theo nhóm',
      message: `Gửi lệnh làm mới bộ phát video (dọn RAM) tới tất cả TV thuộc nhóm "${tag === '__all__' ? 'Tất cả TV' : `#${tag}`}"?`,
      confirmLabel: 'Restart ngay',
      onConfirm: async () => {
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
      },
    });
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

  function handleDeleteScreen(screen: Screen) {
    setConfirmDialog({
      title: `Ngắt ghép & xóa "${screen.name}"?`,
      message: 'TV này sẽ bị gỡ khỏi tài khoản và quay về màn hình mã ghép 6 ký tự. Bạn vẫn có thể ghép lại bất cứ lúc nào.',
      confirmLabel: 'Ngắt ghép & Xóa',
      destructive: true,
      onConfirm: async () => {
        const res = await fetch(`/api/screens/${screen.id}`, { method: 'DELETE' });
        if (res.ok) {
          await fetchState();
          showToast(`Đã ngắt ghép và xóa ${screen.name}`);
        } else {
          const d = (await res.json()) as { error?: string };
          showToast(`Lỗi: ${d.error || 'Không thể xóa TV'}`);
        }
      },
    });
  }

  function handleDeletePlaylist(pl: Playlist) {
    setConfirmDialog({
      title: `Xóa Playlist "${pl.name}"?`,
      message: 'Các lịch khung giờ đang gắn Playlist này cũng sẽ được gỡ sạch. File video gốc trong Thư viện vẫn được giữ nguyên.',
      confirmLabel: 'Xóa Playlist',
      destructive: true,
      onConfirm: async () => {
        const res = await fetch(`/api/playlists?id=${encodeURIComponent(pl.id)}`, { method: 'DELETE' });
        if (res.ok) {
          if (selectedPlaylistId === pl.id) setSelectedPlaylistId('');
          await fetchState();
          showToast(`Đã xóa Playlist "${pl.name}"`);
        } else {
          const d = (await res.json()) as { error?: string };
          showToast(`Lỗi: ${d.error || 'Không thể xóa Playlist'}`);
        }
      },
    });
  }

  function handleDeleteVenue(venue: Venue) {
    setConfirmDialog({
      title: `Xóa quán "${venue.name}"?`,
      message: 'Chỉ có thể xóa quán khi không còn màn hình TV nào đang hoạt động thuộc quán này.',
      confirmLabel: 'Xóa quán',
      destructive: true,
      onConfirm: async () => {
        const res = await fetch(`/api/venues?id=${encodeURIComponent(venue.id)}`, { method: 'DELETE' });
        if (res.ok) {
          if (selectedVenueFilter === venue.id) setSelectedVenueFilter('all');
          await fetchState();
          showToast(`Đã xóa quán "${venue.name}"`);
        } else {
          const d = (await res.json()) as { error?: string };
          showToast(`Lỗi: ${d.error || 'Không thể xóa quán'}`);
        }
      },
    });
  }

  async function uploadVenueLogoFile(file: File): Promise<string | null> {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast(
        locale === 'fr'
          ? 'Veuillez choisir une image PNG, JPG ou WebP.'
          : locale === 'en'
            ? 'Please choose a PNG, JPG, or WebP logo image.'
            : 'Vui lòng chọn ảnh logo định dạng PNG, JPG hoặc WebP.'
      );
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast(
        locale === 'fr'
          ? 'Logo trop lourd (max 5 Mo).'
          : locale === 'en'
            ? 'Logo file is too large (max 5 MB).'
            : 'File logo quá lớn (tối đa 5 MB).'
      );
      return null;
    }
    const presignRes = await fetch('/api/media/presign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        mimeType: file.type,
        venueSlug: 'venue-logos',
      }),
    });
    const presignData = (await presignRes.json()) as {
      uploadUrl?: string;
      publicUrl?: string;
      error?: string;
    };
    if (!presignRes.ok || !presignData.uploadUrl || !presignData.publicUrl) {
      showToast(presignData.error || 'Không thể tải logo lên máy chủ.');
      return null;
    }
    const putRes = await fetch(presignData.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
    });
    if (!putRes.ok) {
      showToast('Tải ảnh logo thất bại, vui lòng thử lại.');
      return null;
    }
    return presignData.publicUrl;
  }

  async function handleQuickVenueLogoUpload(venue: Venue, file: File) {
    setUploadingLogoVenueId(venue.id);
    try {
      const publicUrl = await uploadVenueLogoFile(file);
      if (!publicUrl) return;
      const res = await fetch('/api/venues', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: venue.id, logoUrl: publicUrl }),
      });
      if (res.ok) {
        await fetchState();
        showToast(
          locale === 'fr'
            ? `Logo mis à jour pour ${venue.name} !`
            : locale === 'en'
              ? `Updated brand logo for ${venue.name}!`
              : `Đã cập nhật logo thương hiệu cho ${venue.name}!`
        );
      } else {
        const d = (await res.json()) as { error?: string };
        showToast(d.error || 'Không thể lưu logo quán.');
      }
    } finally {
      setUploadingLogoVenueId(null);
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
        logoUrl: editingVenue.logoUrl.trim() || null,
      }),
    });
    if (res.ok) {
      setEditingVenue(null);
      await fetchState();
      showToast('Đã cập nhật thông tin & logo quán!');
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
    const planDefaults =
      venuePlanTier === 'starter'
        ? { monthlyPriceCad: 39, maxScreens: 1 }
        : venuePlanTier === 'agency'
          ? { monthlyPriceCad: 149, maxScreens: 10 }
          : { monthlyPriceCad: 89, maxScreens: 3 };
    const res = await fetch('/api/venues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: venueName.trim(),
        timezone: venueTimezone,
        address: venueAddress.trim() || undefined,
        phone: venuePhone.trim() || undefined,
        planTier: venuePlanTier,
        billingStatus: venueBillingStatus,
        ...planDefaults,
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

  async function handleUpdateVenueBilling(
    venue: Venue,
    patch: {
      billingStatus?: VenueBillingStatus;
      planTier?: VenuePlanTier;
      monthlyPriceCad?: number;
      maxScreens?: number;
      suspendedReason?: string | null;
    },
    successMsg: string
  ) {
    const res = await fetch('/api/venues', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: venue.id, ...patch }),
    });
    if (res.ok) {
      await fetchState();
      showToast(successMsg);
    } else {
      const d = (await res.json()) as { error?: string };
      showToast(d.error || 'Không thể cập nhật gói cước');
    }
  }

  async function handleStartStripeCheckout(venue: Venue) {
    const res = await fetch('/api/billing/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ venueId: venue.id }),
    });
    const data = (await res.json()) as {
      configured?: boolean;
      checkoutUrl?: string;
      message?: string;
      error?: string;
    };
    if (data.checkoutUrl) {
      window.open(data.checkoutUrl, '_blank', 'noopener,noreferrer');
      showToast(`Đã mở link thanh toán Stripe cho ${venue.name}`);
    } else {
      showToast(data.message || data.error || 'Stripe chưa cấu hình.');
    }
  }

  if (loading || !state) {
    return (
      <div className="min-h-screen bg-[#090B0F] text-zinc-100">
        <div className="border-b border-white/8 bg-[#0B0E14] px-6 py-4">
          <div className="mx-auto flex max-w-7xl items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 animate-pulse rounded-xl bg-white/10" />
              <div className="space-y-2">
                <div className="h-4 w-40 animate-pulse rounded bg-white/10" />
                <div className="h-3 w-56 animate-pulse rounded bg-white/6" />
              </div>
            </div>
            <div className="h-9 w-28 animate-pulse rounded-xl bg-[#D4A853]/20" />
          </div>
        </div>
        <div className="mx-auto max-w-7xl space-y-6 px-6 py-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 animate-pulse rounded-2xl border border-white/8 bg-[#11151C]" />
            ))}
          </div>
          <div className="h-28 animate-pulse rounded-2xl border border-[#D4A853]/20 bg-[#11151C]" />
          <div className="grid gap-4 lg:grid-cols-2">
            {[1, 2].map((n) => (
              <div key={n} className="h-72 animate-pulse rounded-2xl border border-white/8 bg-[#11151C]" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const onlineCount = state.screens.filter((s) => isScreenOnline(s.lastSeenAt)).length;
  const isAdmin = state.session?.role !== 'venue_owner';
  const ownerVenue = !isAdmin
    ? state.venues.find((v) => v.id === state.session?.venueId) ?? state.venues[0] ?? null
    : null;
  const isOwnerVenueSuspended = ownerVenue?.billingStatus === 'suspended';
  const showOnboarding =
    !dismissedOnboarding &&
    (state.mediaAssets.length === 0 || state.playlists.length === 0 || state.screens.length === 0);

  const navItems: {
    key: TabKey;
    label: string;
    mobileLabel: string;
    tip: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    { key: 'screens', label: t.tabScreens, mobileLabel: t.mobileTabScreens, tip: tips.tabScreens, icon: <Tv className="h-4 w-4" />, badge: state.screens.length },
    { key: 'media', label: t.tabMedia, mobileLabel: t.mobileTabMedia, tip: tips.tabMedia, icon: <Film className="h-4 w-4" />, badge: state.mediaAssets.length },
    { key: 'playlists', label: t.tabPlaylists, mobileLabel: t.mobileTabPlaylists, tip: tips.tabPlaylists, icon: <ListVideo className="h-4 w-4" />, badge: state.playlists.length },
    { key: 'schedules', label: t.tabSchedules, mobileLabel: t.mobileTabSchedules, tip: tips.tabSchedules, icon: <CalendarClock className="h-4 w-4" />, badge: state.schedules.length },
    ...(isAdmin
      ? [{ key: 'venues' as TabKey, label: t.tabVenues, mobileLabel: t.mobileTabVenues, tip: tips.tabVenues, icon: <Store className="h-4 w-4" />, badge: state.venues.length }]
      : []),
    {
      key: 'analytics',
      label: isAdmin ? t.tabAnalyticsAdmin : t.tabAnalytics,
      mobileLabel: t.mobileTabAnalytics,
      tip: isAdmin ? tips.tabAnalyticsAdmin : tips.tabAnalytics,
      icon: <BarChart3 className="h-4 w-4" />,
    },
  ];

  const activeBrandVenue = !isAdmin
    ? (state.venues[0] ?? null)
    : selectedVenueFilter !== 'all'
      ? (state.venues.find((v) => v.id === selectedVenueFilter) ?? null)
      : null;

  return (
    <div className="tym-studio-root min-h-screen w-full overflow-x-clip bg-[#090B0F] pb-24 text-zinc-100 md:pb-10">
      <StudioTooltipLayer />
      {/* Top Bar — Guaranteed single clean row on Mobile (390px) & Desktop */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0B0E14]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {activeBrandVenue ? (
              <label
                data-tip={tips.brandLogoUpload}
                className="group relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-[#D4A853]/45 bg-gradient-to-br from-[#1C1810] to-[#0D1017] shadow-md shadow-[#D4A853]/15 transition hover:border-[#D4A853] sm:h-11 sm:w-11"
              >
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  disabled={uploadingLogoVenueId === activeBrandVenue.id}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleQuickVenueLogoUpload(activeBrandVenue, f);
                    e.target.value = '';
                  }}
                />
                {activeBrandVenue.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeBrandVenue.logoUrl}
                    alt={activeBrandVenue.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-mono text-xs font-extrabold tracking-tight text-[#F5DFAC] sm:text-sm">
                    {getVenueInitials(activeBrandVenue.name)}
                  </span>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition group-hover:opacity-100">
                  <Camera className="h-3.5 w-3.5 text-[#F5DFAC]" />
                </span>
              </label>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/tym-logo.png"
                alt="TYM Production"
                className="h-8 w-8 shrink-0 rounded-xl shadow-md shadow-[#D4A853]/15 ring-1 ring-[#D4A853]/30 sm:h-11 sm:w-11"
              />
            )}
            <div className="min-w-0">
              {activeBrandVenue ? (
                <>
                  <h1 className="truncate text-sm font-extrabold tracking-tight text-white sm:text-base">
                    {activeBrandVenue.name}
                  </h1>
                  <p className="hidden truncate text-xs text-zinc-400 sm:block">
                    TYM Screen <span className="text-[#D4A853]">Studio</span> ·{' '}
                    {locale === 'fr'
                      ? 'Portail Client'
                      : locale === 'en'
                        ? 'Client Portal'
                        : 'Cổng Khách Hàng'}
                  </p>
                </>
              ) : (
                <>
                  <h1 className="truncate text-[13px] font-extrabold tracking-tight text-white sm:text-base">
                    TYM Screen <span className="hidden text-[#D4A853] sm:inline">Studio</span>
                  </h1>
                  <p className="hidden truncate text-xs text-zinc-400 sm:block">
                    {t.studioSubtitle}
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {/* Always-available 3-min Quick Guide button */}
            <button
              type="button"
              onClick={() => setShowQuickGuide(true)}
              data-tip={tips.guideBtn}
              aria-label={t.guideBtn}
              className="inline-flex h-8 w-8 items-center justify-center gap-1.5 rounded-xl border border-[#D4A853]/35 bg-[#D4A853]/10 text-xs font-bold text-[#F5DFAC] transition hover:bg-[#D4A853]/20 sm:h-auto sm:min-h-[38px] sm:w-auto sm:px-3 sm:py-1.5"
            >
              <HelpCircle className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{t.guideBtn}</span>
            </button>

            {!isAdmin && (
              <button
                type="button"
                onClick={() => setShowPasswordModal(true)}
                data-tip={tips.changePasswordBtn}
                aria-label={t.changePasswordBtn}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#11151C] text-zinc-300 transition hover:border-[#D4A853]/40 hover:text-[#F5DFAC] sm:h-10 sm:w-10"
              >
                <KeyRound className="h-4 w-4" />
              </button>
            )}

            {onChangeLocale && (
              <>
                {/* Compact 1-tap locale cycle button on phones so + Pair TV fits cleanly */}
                <button
                  type="button"
                  onClick={() => {
                    const order: StudioLocale[] = ['vi', 'fr', 'en'];
                    const next = order[(order.indexOf(locale) + 1) % order.length];
                    onChangeLocale(next);
                  }}
                  data-tip={tips.localeSwitch}
                  aria-label="Language"
                  className="inline-flex h-8 min-w-[30px] items-center justify-center rounded-xl border border-white/10 bg-[#11151C] px-1.5 text-[10px] font-bold uppercase text-[#F5DFAC] transition hover:border-[#D4A853]/40 sm:hidden"
                >
                  {locale}
                </button>
                <div
                  data-tip={tips.localeSwitch}
                  className="hidden rounded-xl border border-white/10 bg-[#11151C] p-0.5 text-[11px] font-bold sm:inline-flex"
                  role="group"
                  aria-label="Language"
                >
                  {(['vi', 'fr', 'en'] as StudioLocale[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onChangeLocale(code)}
                      className={`rounded-lg px-2 py-1.5 uppercase transition ${
                        locale === code
                          ? 'bg-[#D4A853]/20 text-[#F5DFAC]'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </>
            )}

            {isAdmin && state.venues.length > 1 && (
              <select
                value={selectedVenueFilter}
                onChange={(e) => setSelectedVenueFilter(e.target.value)}
                data-tip={tips.venueFilter}
                aria-label={t.allVenues}
                className="hidden min-h-[38px] max-w-[190px] rounded-xl border border-white/12 bg-[#11151C] px-3 py-1.5 text-xs font-medium text-zinc-200 outline-none focus:border-[#D4A853] md:block"
              >
                <option value="all">{t.allVenues} ({state.venues.length})</option>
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
                onClick={() => {
                  setRepairTargetScreen(null);
                  setShowPairingModal(true);
                }}
                data-tip={tips.pairTvBtn}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-2 text-[11px] font-bold text-black shadow-lg shadow-[#D4A853]/15 transition hover:brightness-110 sm:h-auto sm:min-h-[38px] sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-xs"
              >
                <Plus className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span className="sm:hidden">{t.pairTvShort}</span>
                <span className="hidden sm:inline">{t.pairTvBtn}</span>
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAlertModal(true)}
                data-tip={tips.alertsBtn}
                aria-label={tips.alertsBtn}
                className={`relative flex h-8 w-8 items-center justify-center rounded-xl border transition sm:h-10 sm:w-10 ${
                  (state.offlineAlerts?.length ?? 0) > 0
                    ? 'border-red-500/45 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                    : 'border-white/10 bg-[#11151C] text-zinc-300 hover:border-[#D4A853]/40 hover:text-[#F5DFAC]'
                }`}
              >
                <Bell className="h-4 w-4" />
                {(state.offlineAlerts?.length ?? 0) > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {state.offlineAlerts!.length}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={toggleDaylightMode}
              data-tip={daylightMode ? tips.daylightToggleDark : tips.daylightToggleLight}
              aria-label={daylightMode ? 'Dark mode' : 'Daylight mode'}
              className="hidden h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#11151C] text-zinc-300 transition hover:border-[#D4A853]/40 hover:text-[#F5DFAC] sm:flex"
            >
              {daylightMode ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-[#E8C77B]" />}
            </button>

            <button
              type="button"
              onClick={() => void fetchState()}
              data-tip={tips.refreshBtn}
              aria-label={tips.refreshBtn}
              className="hidden h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#11151C] text-zinc-300 transition hover:border-white/25 hover:text-white sm:flex"
            >
              <RefreshCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => void onLogout()}
              data-tip={tips.logoutBtn}
              aria-label={t.logoutBtn}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#11151C] text-zinc-300 transition hover:border-red-500/40 hover:text-red-300 sm:h-10 sm:w-10"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Desktop Navigation Tabs (Mobile uses ergonomic bottom thumb bar) */}
        <div className="mx-auto hidden max-w-7xl gap-1 overflow-x-auto px-4 pb-2.5 sm:px-6 md:flex">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              data-tip={item.tip}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === item.key
                  ? 'bg-[#D4A853]/15 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="rounded-md bg-black/40 px-1.5 py-0.5 text-[11px] text-zinc-300">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 left-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-[#D4A853]/45 bg-[#141923] px-4 py-3 text-xs font-medium text-[#F5DFAC] shadow-2xl sm:left-auto sm:right-5 sm:max-w-md md:bottom-5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="leading-snug">{toast}</span>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-3.5 py-4 sm:px-6 sm:py-6">
        {/* Suspended Subscription Banner for Venue Owners */}
        {isOwnerVenueSuspended && (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-500/45 bg-amber-500/12 px-4 py-3.5 text-xs text-amber-100">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="font-bold text-amber-200">{t.suspendedTitle}</p>
              <p className="mt-0.5 text-amber-100/80">
                {ownerVenue?.suspendedReason || t.suspendedDesc}
              </p>
            </div>
          </div>
        )}

        {/* 3-Step Onboarding Checklist (auto-appears for fresh venues) */}
        {showOnboarding && (
          <div className="mb-5 rounded-2xl border border-[#D4A853]/35 bg-gradient-to-r from-[#151821] to-[#11151C] p-4 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#E8C77B]">
                  {t.onboardingTitle}
                </p>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                  {[
                    { done: state.mediaAssets.length > 0, label: t.onboardingStep1, go: () => setTab('media') },
                    { done: state.playlists.length > 0, label: t.onboardingStep2, go: () => setTab('playlists') },
                    { done: state.screens.length > 0, label: isAdmin ? t.onboardingStep3 : t.onboardingStep3Client, go: () => isAdmin ? setShowPairingModal(true) : setTab('screens') },
                  ].map((step, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={step.go}
                      className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs transition ${
                        step.done
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                          : 'border-white/10 bg-[#090B0F] text-zinc-200 hover:border-[#D4A853]/40'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          step.done
                            ? 'bg-emerald-500 text-black'
                            : 'bg-[#D4A853]/20 text-[#F5DFAC]'
                        }`}
                      >
                        {step.done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                      </span>
                      <span className="font-medium leading-snug">{step.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismissedOnboarding(true)}
                aria-label="Ẩn hướng dẫn"
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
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
            {isAdmin ? (
              <button
                type="button"
                onClick={() => setShowAlertModal(true)}
                className="rounded-xl border border-red-400/40 bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-100 hover:bg-red-500/30"
              >
                Cấu hình cảnh báo Telegram / Webhook
              </button>
            ) : (
              <a
                href="/#demo"
                className="rounded-xl border border-red-400/40 bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-100 hover:bg-red-500/30"
              >
                {locale === 'fr'
                  ? 'Besoin d’aide ? Contacter TYM →'
                  : locale === 'en'
                    ? 'Need help? Contact TYM →'
                    : 'Cần hỗ trợ? Nhắn TYM ngay →'}
              </a>
            )}
          </div>
        )}

        {/* ===================== TAB 1: SCREENS / FLEET (TASK-FIRST REDESIGN) ===================== */}
        {tab === 'screens' && (
          <section className="space-y-5">
            {/* Compact 1-line Live Status Summary + Role-Tailored Quick Actions */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    {onlineCount}/{state.screens.length} {t.statusOnlineSummary}
                  </span>
                  <span className="text-zinc-600">·</span>
                  <span>{state.mediaAssets.length} {t.statusMediaCount}</span>
                  <span className="text-zinc-600">·</span>
                  <span>{state.playlists.length} {t.statusPlaylistCount}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={toggleDaylightMode}
                    className="inline-flex items-center gap-1 font-semibold text-zinc-300 hover:text-[#E8C77B] sm:hidden"
                  >
                    {daylightMode ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-[#D4A853]" />}
                    {daylightMode
                      ? locale === 'fr'
                        ? 'Mode nuit'
                        : locale === 'en'
                          ? 'Dark'
                          : 'Nền tối'
                      : locale === 'fr'
                        ? 'Mode jour'
                        : locale === 'en'
                          ? 'Daylight'
                          : 'Nền sáng'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQuickGuide(true)}
                    className="inline-flex items-center gap-1 font-semibold text-[#E8C77B] hover:underline"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    {t.newUserGuideLink}
                  </button>
                </div>
              </div>

              {/* 4 Localized Task-First Cards */}
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                <button
                  type="button"
                  data-tip={tips.qaPublish}
                  onClick={() => {
                    setQuickPublishScreenId(filteredScreens[0]?.id);
                    setShowQuickPublish(true);
                  }}
                  className="tym-hero-action group flex min-w-0 flex-col items-start gap-1.5 rounded-2xl border border-[#D4A853]/45 bg-gradient-to-br from-[#D4A853]/18 to-[#11151C] p-3.5 text-left transition hover:border-[#D4A853] hover:brightness-110 sm:p-4"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D4A853] text-black shadow-md shadow-[#D4A853]/20">
                    <UploadCloud className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-extrabold text-white sm:text-sm">
                    {t.qaPublishTitle}
                  </span>
                  <span className="line-clamp-2 text-[11px] leading-snug text-zinc-300">
                    {t.qaPublishDesc}
                  </span>
                </button>

                <button
                  type="button"
                  data-tip={tips.qaPromo}
                  onClick={() => {
                    const target = filteredScreens[0];
                    if (target) setMarketingScreen(target);
                    else showToast('Hãy ghép ít nhất 1 màn hình TV trước nhé!');
                  }}
                  className="group flex min-w-0 flex-col items-start gap-1.5 rounded-2xl border border-white/10 bg-[#11151C] p-3.5 text-left transition hover:border-[#D4A853]/50 sm:p-4"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
                    <Megaphone className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-extrabold text-white sm:text-sm">
                    {t.qaPromoTitle}
                  </span>
                  <span className="line-clamp-2 text-[11px] leading-snug text-zinc-400">
                    {t.qaPromoDesc}
                  </span>
                </button>

                {isAdmin ? (
                  <button
                    type="button"
                    data-tip={tips.qaPair}
                    onClick={() => {
                      setRepairTargetScreen(null);
                      setShowPairingModal(true);
                    }}
                    className="group flex min-w-0 flex-col items-start gap-1.5 rounded-2xl border border-white/10 bg-[#11151C] p-3.5 text-left transition hover:border-emerald-400/50 sm:p-4"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30">
                      <Tv className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-extrabold text-white sm:text-sm">
                      {t.qaPairTitle}
                    </span>
                    <span className="line-clamp-2 text-[11px] leading-snug text-zinc-400">
                      {t.qaPairDesc}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-tip={tips.qaHours}
                    onClick={() => {
                      const target = filteredScreens[0];
                      if (target) setActiveHoursScreen(target);
                      else setTab('schedules');
                    }}
                    className="group flex min-w-0 flex-col items-start gap-1.5 rounded-2xl border border-white/10 bg-[#11151C] p-3.5 text-left transition hover:border-indigo-400/50 sm:p-4"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-400/30">
                      <Moon className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-extrabold text-white sm:text-sm">
                      {t.qaHoursTitle}
                    </span>
                    <span className="line-clamp-2 text-[11px] leading-snug text-zinc-400">
                      {t.qaHoursDesc}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  data-tip={tips.qaGuide}
                  onClick={() => setShowQuickGuide(true)}
                  className="group flex min-w-0 flex-col items-start gap-1.5 rounded-2xl border border-white/10 bg-[#11151C] p-3.5 text-left transition hover:border-sky-400/50 sm:p-4"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/30">
                    <HelpCircle className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-extrabold text-white sm:text-sm">
                    {isAdmin ? t.qaAdminGuideTitle : t.qaOwnerGuideTitle}
                  </span>
                  <span className="line-clamp-2 text-[11px] leading-snug text-zinc-400">
                    {isAdmin ? t.qaAdminGuideDesc : t.qaOwnerGuideDesc}
                  </span>
                </button>
              </div>
            </div>

            {/* Bulk Fleet Action Bar — ONLY shown to Admin when managing 2+ TVs */}
            {isAdmin && state.screens.length >= 2 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#11151C] px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-400">
                    <Tag className="h-3.5 w-3.5 text-[#D4A853]" />
                    Nhóm TV:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedTagFilter('all')}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      selectedTagFilter === 'all'
                        ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                        : 'border-white/10 bg-[#090B0F] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Tất cả ({state.screens.length})
                  </button>
                  {allTags.map((tagName) => (
                    <button
                      key={tagName}
                      type="button"
                      onClick={() => setSelectedTagFilter(tagName)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                        selectedTagFilter === tagName
                          ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                          : 'border-white/10 bg-[#090B0F] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      #{tagName}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={bulkPlaylistId}
                    onChange={(e) => setBulkPlaylistId(e.target.value)}
                    aria-label="Đẩy Playlist hàng loạt"
                    className="max-w-full rounded-lg border border-white/12 bg-[#090B0F] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#D4A853]"
                  >
                    <option value="">Đổi danh sách phát cho cả nhóm...</option>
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
                    className="inline-flex items-center gap-1 rounded-lg bg-[#D4A853]/20 px-2.5 py-1.5 text-xs font-bold text-[#F5DFAC] ring-1 ring-[#D4A853]/40 hover:bg-[#D4A853]/30 disabled:opacity-40"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Đẩy nhóm ({filteredScreens.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkRestart()}
                    title="Khởi động lại bộ phát TV trên tất cả màn hình trong nhóm này"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#090B0F] px-2.5 py-1.5 text-xs font-semibold text-zinc-300 hover:border-amber-400/50 hover:text-amber-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restart nhóm
                  </button>
                </div>
              </div>
            )}

            {filteredScreens.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-[#11151C] p-10 text-center">
                <Tv className="mx-auto mb-3 h-10 w-10 text-[#D4A853]" />
                <h2 className="text-base font-bold text-white">Chưa có màn hình TV nào được kết nối</h2>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                  Mở ứng dụng <strong>TYM Screen</strong> trên TV ngoài quán để lấy mã 6 ký tự, sau đó bấm nút bên dưới để ghép đôi trong 30 giây.
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setRepairTargetScreen(null);
                      setShowPairingModal(true);
                    }}
                    className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2.5 text-xs font-bold text-black"
                  >
                    <Plus className="h-4 w-4" />
                    Ghép TV Mới Ngay
                  </button>
                )}
              </div>
            ) : (
              <div
                className={
                  filteredScreens.length === 1 ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 gap-4 lg:grid-cols-2'
                }
              >
                {filteredScreens.map((screen) => {
                  const isSingleSpotlight = filteredScreens.length === 1;
                  const venue = state.venues.find((v) => v.id === screen.venueId);
                  const online = isScreenOnline(screen.lastSeenAt);
                  const screenSchedules = state.schedules.filter((sc) => sc.screenId === screen.id);
                  const activeResolved = resolveActivePlaylist({
                    schedules: screenSchedules,
                    defaultPlaylistId: screen.defaultPlaylistId ?? null,
                    timezone: venue?.timezone ?? 'America/Toronto',
                  });
                  const activePlaylistObj = state.playlists.find(
                    (p) => p.id === activeResolved.playlistId
                  );
                  const activePlName = activePlaylistObj?.name ?? 'Chưa chọn danh sách phát';
                  const firstClipId = activePlaylistObj?.items
                    .slice()
                    .sort((a, b) => a.sortOrder - b.sortOrder)[0]?.mediaId;
                  const activeClipMedia = firstClipId
                    ? state.mediaAssets.find((m) => m.id === firstClipId) ?? null
                    : null;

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
                      className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#11151C] p-4 shadow-xl transition hover:border-[#D4A853]/30 sm:p-6"
                    >
                      <div
                        className={
                          isSingleSpotlight
                            ? 'grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start'
                            : 'space-y-4'
                        }
                      >
                        {/* VISUAL LIVE TV PREVIEW COLUMN (No more empty black right side!) */}
                        <div className={isSingleSpotlight ? 'min-w-0 space-y-2.5 lg:col-span-4' : 'min-w-0 space-y-2.5'}>
                          <div className="relative overflow-hidden rounded-2xl border-2 border-white/12 bg-black aspect-video shadow-inner">
                            {screen.lastScreenshotUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={screen.lastScreenshotUrl}
                                alt={`Ảnh thật ${screen.name}`}
                                onClick={() =>
                                  setScreenshotPreview({
                                    screenName: screen.name,
                                    url: screen.lastScreenshotUrl!,
                                    capturedAt: screen.lastScreenshotAt,
                                  })
                                }
                                className="h-full w-full cursor-pointer object-cover"
                              />
                            ) : activeClipMedia ? (
                              activeClipMedia.mediaType === 'video' ? (
                                <video
                                  src={`${activeClipMedia.publicUrl}#t=2.5`}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="h-full w-full object-contain bg-black opacity-95"
                                />
                              ) : (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={activeClipMedia.publicUrl}
                                  alt={activeClipMedia.title}
                                  className="h-full w-full object-contain bg-black opacity-95"
                                />
                              )
                            ) : (
                              <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-zinc-500">
                                <Tv className="h-8 w-8 text-[#D4A853]/50" />
                                <p className="mt-1.5 text-xs">Chưa có video nào</p>
                              </div>
                            )}

                            {/* Top status pill over visual frame */}
                            <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold backdrop-blur-md ${
                                  !awakeNow && screen.activeHours?.enabled
                                    ? 'bg-indigo-950/85 text-indigo-200 ring-1 ring-indigo-400/40'
                                    : online
                                      ? 'bg-emerald-950/85 text-emerald-300 ring-1 ring-emerald-400/40'
                                      : 'bg-zinc-900/85 text-zinc-300 ring-1 ring-white/15'
                                }`}
                              >
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    !awakeNow && screen.activeHours?.enabled
                                      ? 'bg-indigo-400'
                                      : online
                                        ? 'bg-emerald-400'
                                        : 'bg-zinc-400'
                                  }`}
                                />
                                {venue?.billingStatus === 'suspended'
                                  ? t.tvSuspendedBadge
                                  : !awakeNow && screen.activeHours?.enabled
                                    ? t.tvSleepBadge
                                    : online
                                      ? t.tvLiveBadge
                                      : t.tvOfflineBadge}
                              </span>
                            </div>

                            {/* Bottom label over visual frame */}
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-3 pb-2.5 pt-6">
                              <p className="truncate text-xs font-bold text-white">
                                {screen.lastScreenshotUrl
                                  ? `Ảnh chụp thật · ${formatRelativeTime(screen.lastScreenshotAt)}`
                                  : activeClipMedia?.title || activePlName}
                              </p>
                            </div>
                          </div>

                          {/* 2 crisp visual inspection buttons right beneath the TV screen */}
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void patchScreen(
                                  screen.id,
                                  { requestScreenshot: true },
                                  `Đã gửi lệnh chụp ảnh thật trên ${screen.name} (chờ 10–60 giây)...`
                                )
                              }
                              data-tip={tips.tvSnap}
                              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#090B0F] px-2.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-[#D4A853]/50 hover:text-[#F5DFAC]"
                            >
                              <Camera className="h-3.5 w-3.5 shrink-0 text-[#D4A853]" />
                              <span className="truncate">
                                {screen.screenshotRequestedAt ? '...' : t.tvSnapBtn}
                              </span>
                            </button>

                            <Link
                              href={`/tv-preview?screenId=${screen.id}`}
                              data-tip={tips.tvPreview}
                              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#D4A853]/40 bg-[#D4A853]/12 px-2.5 py-2 text-xs font-semibold text-[#F5DFAC] transition hover:bg-[#D4A853]/25"
                            >
                              <Play className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{t.tvPreviewBtn}</span>
                            </Link>
                          </div>

                          {/* Optional AI Vision QA bar when screenshot exists */}
                          {screen.lastScreenshotUrl && (
                            <div className="rounded-xl border border-white/10 bg-[#090B0F] p-2.5 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-zinc-300">
                                  Kiểm tra lỗi bằng AI
                                </span>
                                <button
                                  type="button"
                                  data-tip={tips.tvAiVision}
                                  onClick={() => void handleRunVisionAudit(screen)}
                                  disabled={auditingVisionScreenId === screen.id}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#D4A853]/40 bg-[#D4A853]/15 px-2.5 py-1 text-[11px] font-bold text-[#F5DFAC] hover:bg-[#D4A853]/25 disabled:opacity-50"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  {auditingVisionScreenId === screen.id ? 'Đang soi...' : 'AI Soi Lỗi'}
                                </button>
                              </div>
                              {screen.lastVisionAudit && (
                                <p
                                  className={`rounded-lg px-2 py-1.5 text-[11px] leading-snug ${
                                    screen.lastVisionAudit.status === 'healthy'
                                      ? 'bg-emerald-500/12 text-emerald-200'
                                      : screen.lastVisionAudit.status === 'critical'
                                        ? 'bg-red-500/12 text-red-200'
                                        : 'bg-amber-500/12 text-amber-200'
                                  }`}
                                >
                                  {screen.lastVisionAudit.summary}
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {/* RIGHT COLUMN: PLAIN-LANGUAGE CONTROLS */}
                        <div className={isSingleSpotlight ? 'min-w-0 space-y-4 lg:col-span-8' : 'min-w-0 space-y-4'}>
                          {/* Title & Plain Status */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="break-words text-base font-extrabold text-white sm:text-lg">
                                {screen.name}
                              </h3>
                              <p className="mt-0.5 text-xs text-zinc-400">
                                {venue?.name ?? 'Chưa gắn quán'} · Cập nhật {formatRelativeTime(screen.lastSeenAt)}
                              </p>
                            </div>
                            <button
                              type="button"
                              data-tip={tips.tvChangeVideo}
                              onClick={() => {
                                setQuickPublishScreenId(screen.id);
                                setShowQuickPublish(true);
                              }}
                              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-3 py-1.5 text-xs font-bold text-black shadow-md shadow-[#D4A853]/15 hover:brightness-110"
                            >
                              <UploadCloud className="h-3.5 w-3.5" />
                              {t.tvChangeVideo}
                            </button>
                          </div>

                          {/* Playlist Selector (100% bounded width — never overflows Mobile) */}
                          <div className="min-w-0 space-y-1.5">
                            <label className="block text-xs font-semibold text-zinc-300">
                              {t.tvNowPlayingLabel}
                            </label>
                            <select
                              value={screen.defaultPlaylistId ?? ''}
                              data-tip={tips.tvPlaylistSelect}
                              onChange={(e) =>
                                void patchScreen(
                                  screen.id,
                                  { defaultPlaylistId: e.target.value || null },
                                  `Đã đổi bộ nội dung cho ${screen.name}`
                                )
                              }
                              aria-label={t.tvNowPlayingLabel}
                              className="min-h-[44px] w-full max-w-full truncate rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2 text-xs font-semibold text-white outline-none focus:border-[#D4A853]"
                            >
                              <option value="">{t.tvNoPlaylist}</option>
                              {state.playlists.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.items.length} clip)
                                </option>
                              ))}
                            </select>
                            {activeResolved.matchedScheduleName && (
                              <p className="text-[11px] text-[#E8C77B]">
                                ⏱ {activeResolved.matchedScheduleName}
                              </p>
                            )}
                          </div>

                          {/* 3 Simple Everyday Action Buttons */}
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <button
                              type="button"
                              data-tip={tips.tvPromoQr}
                              onClick={() => setMarketingScreen(screen)}
                              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                                screen.flashNotice?.enabled ||
                                screen.overlayConfig?.qrEnabled ||
                                screen.overlayConfig?.tickerEnabled
                                  ? 'border-[#D4A853]/60 bg-[#D4A853]/20 text-[#F5DFAC] hover:bg-[#D4A853]/30'
                                  : 'border-[#D4A853]/35 bg-[#D4A853]/10 text-[#F5DFAC] hover:bg-[#D4A853]/20'
                              }`}
                            >
                              <Megaphone className="h-4 w-4 shrink-0" />
                              {t.tvPromoQrBtn}
                            </button>

                            <button
                              type="button"
                              data-tip={tips.tvActiveHours}
                              onClick={() => setActiveHoursScreen(screen)}
                              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                                screen.activeHours?.enabled
                                  ? 'border-indigo-400/45 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
                                  : 'border-white/12 bg-[#090B0F] text-zinc-200 hover:border-indigo-400/40'
                              }`}
                            >
                              <Moon className="h-4 w-4 shrink-0" />
                              {screen.activeHours?.enabled ? t.tvSleepOn : t.tvSleepOff}
                            </button>

                            <button
                              type="button"
                              data-tip={tips.tvMuteToggle}
                              onClick={() =>
                                void patchScreen(
                                  screen.id,
                                  { muted: !screen.muted },
                                  screen.muted
                                    ? `Đã bật tiếng cho ${screen.name}`
                                    : `Đã tắt tiếng cho ${screen.name}`
                                )
                              }
                              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                                screen.muted
                                  ? 'border-white/12 bg-[#090B0F] text-zinc-300 hover:border-white/25'
                                  : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
                              }`}
                            >
                              {screen.muted ? (
                                <>
                                  <VolumeX className="h-4 w-4 shrink-0" /> {t.tvMuted}
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-4 w-4 shrink-0" /> {t.tvSoundOn} ({screen.volumePct ?? 100}%)
                                </>
                              )}
                            </button>
                          </div>

                          {/* Offline Re-pair Shortcut Banner for Admin (1-tap after reinstalling app or swapping Fire Stick) */}
                          {isAdmin && !online && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4A853]/35 bg-[#D4A853]/10 px-3.5 py-2.5 text-xs">
                              <span className="text-zinc-200">
                                {locale === 'fr'
                                  ? 'TV hors ligne — app réinstallée ou boîtier remplacé ?'
                                  : locale === 'en'
                                    ? 'TV offline — reinstalled the app or swapped hardware?'
                                    : 'TV đang mất kết nối — vừa cài lại app hoặc đổi TV Box?'}
                              </span>
                              <button
                                type="button"
                                data-tip={tips.tvRepair}
                                onClick={() => {
                                  setRepairTargetScreen(screen);
                                  setShowPairingModal(true);
                                }}
                                className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#D4A853] px-3 py-1.5 text-xs font-bold text-black shadow transition hover:bg-[#E8C77B]"
                              >
                                <Link2 className="h-3.5 w-3.5" />
                                {t.tvRepairBtn}
                              </button>
                            </div>
                          )}

                          {/* Friendly Help Bar for Venue Owners; Full Technical Drawer for Admin */}
                          {!isAdmin ? (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#090B0F] px-3.5 py-2.5 text-xs">
                              <button
                                type="button"
                                data-tip={tips.tvRestartFriendly}
                                onClick={() =>
                                  void patchScreen(
                                    screen.id,
                                    { requestRestart: true },
                                    `Đã gửi lệnh khởi động lại TV ${screen.name}`
                                  )
                                }
                                className="inline-flex items-center gap-1.5 font-semibold text-zinc-300 hover:text-amber-200"
                              >
                                <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                                TV bị đứng hình? Bấm khởi động lại
                              </button>
                              <a
                                href="/#demo"
                                data-tip={tips.tvSupportCta}
                                className="inline-flex items-center gap-1 font-semibold text-[#E8C77B] hover:underline"
                              >
                                Cần hỗ trợ? Nhắn TYM →
                              </a>
                            </div>
                          ) : (
                          <div className="min-w-0 rounded-xl border border-white/8 bg-[#090B0F]">
                            <button
                              type="button"
                              data-tip={tips.tvAdvancedToggle}
                              onClick={() =>
                                setExpandedAdvanced((prev) => ({
                                  ...prev,
                                  [screen.id]: !prev[screen.id],
                                }))
                              }
                              className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 py-2 text-xs font-semibold text-zinc-300 transition hover:text-[#F5DFAC]"
                            >
                              <span className="inline-flex min-w-0 items-center gap-2 truncate">
                                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#D4A853]" />
                                <span className="truncate">
                                  {expandedAdvanced[screen.id] ? t.hideAdvanced : t.advancedSettings}
                                </span>
                              </span>
                              <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-normal text-zinc-400">
                                <span>{screen.orientationDeg}° · {screen.scaleMode === 'fill' ? 'Fill' : 'Fit'}</span>
                                {expandedAdvanced[screen.id] ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </span>
                            </button>

                            {expandedAdvanced[screen.id] && (
                              <div className="space-y-3 border-t border-white/8 p-3.5 text-xs">
                                {/* Technical Telemetry (safely tucked out of sight for beginners) */}
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg bg-[#11151C] px-3 py-2 text-[11px] text-zinc-400">
                                  <span>
                                    App TV: <strong className="font-mono text-zinc-200">v{screen.appVersion || '?'}</strong>
                                  </span>
                                  <span>
                                    Đồng bộ: <strong className="font-mono text-zinc-200">v{screen.manifestVersion}</strong>
                                  </span>
                                  <span>
                                    Bộ nhớ trống: <strong className="text-zinc-200">{screen.freeStorageMb ? `${screen.freeStorageMb} MB` : 'N/A'}</strong>
                                  </span>
                                  <span>
                                    Đã lưu offline: <strong className="text-zinc-200">{screen.cacheFilesCount ?? 0} file</strong>
                                  </span>
                                </div>

                                {/* Orientation (Admin) + Scale Mode */}
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-400">
                                    <RotateCw className="h-3.5 w-3.5 text-[#D4A853]" />
                                    {isAdmin ? 'Góc xoay & Tỷ lệ:' : 'Tỷ lệ khung:'}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {isAdmin &&
                                      ([0, 90, 180, 270] as OrientationDeg[]).map((deg) => (
                                        <button
                                          key={deg}
                                          type="button"
                                          data-tip={tips.tvOrientation}
                                          onClick={() =>
                                            void patchScreen(
                                              screen.id,
                                              { orientationDeg: deg },
                                              `Đã đổi góc xoay ${screen.name} sang ${deg}°`
                                            )
                                          }
                                          className={`min-h-[34px] rounded-lg border px-2.5 py-1 font-semibold transition ${
                                            screen.orientationDeg === deg
                                              ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                                              : 'border-white/10 bg-[#11151C] text-zinc-300 hover:border-white/25'
                                          }`}
                                        >
                                          {deg}°
                                        </button>
                                      ))}
                                    <button
                                      type="button"
                                      data-tip={screen.scaleMode === 'fill' ? tips.tvScaleFit : tips.tvScaleFill}
                                      onClick={() =>
                                        void patchScreen(
                                          screen.id,
                                          { scaleMode: screen.scaleMode === 'fill' ? 'fit' : 'fill' },
                                          screen.scaleMode === 'fill'
                                            ? `Đã chuyển ${screen.name} sang Vừa khung (Fit)`
                                            : `Đã chuyển ${screen.name} sang Phủ tràn (Fill)`
                                        )
                                      }
                                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold transition ${
                                        screen.scaleMode === 'fill'
                                          ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                                          : 'border-white/10 bg-[#11151C] text-zinc-300 hover:border-white/25'
                                      }`}
                                    >
                                      {screen.scaleMode === 'fill' ? (
                                        <>
                                          <Maximize2 className="h-3.5 w-3.5" /> Fill
                                        </>
                                      ) : (
                                        <>
                                          <Minimize2 className="h-3.5 w-3.5" /> Fit
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {/* Granular Volume */}
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-medium text-zinc-400">Mức âm lượng:</span>
                                  <div className="flex items-center gap-1.5">
                                    {[25, 50, 75, 100].map((pct) => (
                                      <button
                                        key={pct}
                                        type="button"
                                        data-tip={tips.tvVolumePct}
                                        onClick={() =>
                                          void patchScreen(
                                            screen.id,
                                            { muted: false, volumePct: pct },
                                            `Đã chỉnh âm lượng ${screen.name} về ${pct}%`
                                          )
                                        }
                                        className={`min-h-[34px] rounded-lg border px-2.5 py-1 font-mono font-semibold transition ${
                                          !screen.muted && (screen.volumePct ?? 100) === pct
                                            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                                            : 'border-white/10 bg-[#11151C] text-zinc-300 hover:border-white/25'
                                        }`}
                                      >
                                        {pct}%
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {/* Admin Maintenance & Screen Management Buttons */}
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      data-tip={tips.tvPixelShift}
                                      onClick={() =>
                                        void patchScreen(
                                          screen.id,
                                          { pixelShiftEnabled: !screen.pixelShiftEnabled },
                                          screen.pixelShiftEnabled
                                            ? `Đã tắt chống lưu ảnh trên ${screen.name}`
                                            : `Đã bật chống lưu ảnh bảo vệ tấm nền ${screen.name}`
                                        )
                                      }
                                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition ${
                                        screen.pixelShiftEnabled
                                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                                          : 'border-white/12 bg-[#11151C] text-zinc-300 hover:border-emerald-500/40'
                                      }`}
                                    >
                                      <Sparkles className="h-3.5 w-3.5" />
                                      {screen.pixelShiftEnabled ? 'Chống lưu ảnh: BẬT' : 'Chống lưu ảnh'}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    data-tip={tips.tvRestartFriendly}
                                    onClick={() =>
                                      void patchScreen(
                                        screen.id,
                                        { requestRestart: true },
                                        `Đã gửi lệnh khởi động lại bộ phát tới ${screen.name}`
                                      )
                                    }
                                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#11151C] px-3 py-1.5 font-semibold text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-200"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Restart TV
                                  </button>

                                  <button
                                    type="button"
                                    data-tip={tips.refreshBtn}
                                    onClick={() =>
                                      void patchScreen(
                                        screen.id,
                                        { forceBump: true },
                                        `Đã gửi lệnh đồng bộ ngay xuống ${screen.name}`
                                      )
                                    }
                                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#11151C] px-3 py-1.5 font-semibold text-zinc-200 transition hover:border-[#D4A853]/50 hover:text-[#F5DFAC]"
                                  >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    Đồng bộ lại
                                  </button>

                                  {isAdmin && (
                                    <>
                                      <button
                                        type="button"
                                        data-tip={tips.tvTags}
                                        onClick={() =>
                                          setEditingTagsScreen({
                                            id: screen.id,
                                            name: screen.name,
                                            raw: (screen.tags ?? []).join(', '),
                                          })
                                        }
                                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#11151C] px-3 py-1.5 font-semibold text-zinc-300 hover:border-[#D4A853]/50"
                                      >
                                        <Tag className="h-3.5 w-3.5" />
                                        Tag {(screen.tags?.length ?? 0) > 0 ? `(${screen.tags.length})` : ''}
                                      </button>
                                      <button
                                        type="button"
                                        data-tip={tips.tvRename}
                                        onClick={() => setRenamingScreen({ id: screen.id, name: screen.name })}
                                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#11151C] px-3 py-1.5 font-semibold text-zinc-300 hover:text-white"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                        Đổi tên
                                      </button>
                                      <button
                                        type="button"
                                        data-tip={tips.tvRepair}
                                        onClick={() => {
                                          setRepairTargetScreen(screen);
                                          setShowPairingModal(true);
                                        }}
                                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D4A853]/40 bg-[#D4A853]/12 px-3 py-1.5 font-semibold text-[#F5DFAC] transition hover:bg-[#D4A853]/25"
                                      >
                                        <Link2 className="h-3.5 w-3.5" />
                                        {t.tvRepairBtn}
                                      </button>
                                      <button
                                        type="button"
                                        data-tip={tips.tvUnpair}
                                        onClick={() => void handleDeleteScreen(screen)}
                                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-1.5 font-semibold text-red-300 hover:bg-red-500/20"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        Ngắt ghép TV
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                          )}

                          {/* OTA App Update Banner (strict min-w-0 & line-clamp-2 — ZERO Mobile overflow!) */}
                          {isAdmin && outdated && latestRelease && (
                            <div className="flex flex-col gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-amber-200">
                                  {otaReady
                                    ? `Đã tải sẵn bản v${latestRelease.versionName} trong TV`
                                    : canOta
                                      ? `Có bản mới v${latestRelease.versionName} · TV đang tự tải ngầm`
                                      : `App TV đang là v${screen.appVersion} · Nên cập nhật lên v${latestRelease.versionName}`}
                                </p>
                                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-amber-200/75">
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
                                      `Đã gửi lệnh cập nhật v${latestRelease.versionName} xuống ${screen.name}`
                                    )
                                  }
                                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#D4A853] px-3.5 py-1.5 text-xs font-bold text-[#090B0F] transition hover:bg-[#E8C77B]"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Cập nhật v{latestRelease.versionName}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setOtaGuideScreen(screen)}
                                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#D4A853] px-3.5 py-1.5 text-xs font-extrabold text-[#090B0F] shadow-sm transition hover:bg-[#E8C77B]"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Cài lên v{latestRelease.versionName}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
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

            {/* Media Search & Type Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#11151C] px-4 py-3">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={mediaSearch}
                  onChange={(e) => setMediaSearch(e.target.value)}
                  placeholder="Tìm video hoặc ảnh theo tên..."
                  className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090B0F] pl-9 pr-3 text-xs text-white placeholder-zinc-400 outline-none focus:border-[#D4A853]"
                />
              </div>
              <div className="inline-flex rounded-xl border border-white/10 bg-[#090B0F] p-1 text-xs font-semibold">
                {(
                  [
                    { k: 'all', label: 'Tất cả' },
                    { k: 'video', label: 'Video MP4' },
                    { k: 'image', label: 'Poster Ảnh' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.k}
                    type="button"
                    onClick={() => setMediaTypeFilter(opt.k)}
                    className={`rounded-lg px-3 py-1.5 transition ${
                      mediaTypeFilter === opt.k
                        ? 'bg-[#D4A853]/20 text-[#F5DFAC]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredMedia.map((asset) => (
                <div
                  key={asset.id}
                  className="group overflow-hidden rounded-2xl border border-white/10 bg-[#11151C] transition hover:border-[#D4A853]/45"
                >
                  <div
                    onClick={() => setPreviewAsset(asset)}
                    data-tip={tips.mediaPreview}
                    className="relative aspect-[4/3] cursor-pointer overflow-hidden bg-zinc-950"
                  >
                    {asset.mediaType === 'video' ? (
                      <video
                        src={`${asset.publicUrl}#t=2.5`}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={asset.publicUrl}
                        alt={asset.title}
                        className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.03]"
                      />
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
                    <span className="absolute left-2.5 top-2.5 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-bold uppercase text-[#E8C77B] backdrop-blur">
                      {asset.mediaType === 'video' ? `MP4 · ${asset.durationSec}s` : 'ẢNH'}
                    </span>
                    <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-medium text-zinc-200">
                      <span>
                        {asset.width && asset.height
                          ? asset.height > asset.width
                            ? `Dọc 9:16`
                            : `Ngang 16:9`
                          : 'HD'}
                      </span>
                      <span>{formatBytes(asset.fileSizeBytes)}</span>
                    </div>
                  </div>

                  <div className="space-y-2.5 p-3.5">
                    <h4 className="line-clamp-2 min-h-[2rem] text-xs font-bold leading-snug text-white">
                      {asset.title}
                    </h4>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        data-tip={tips.mediaPushTv}
                        onClick={() => {
                          setQuickPublishScreenId(filteredScreens[0]?.id ?? state.screens[0]?.id);
                          setQuickPublishMediaId(asset.id);
                          setShowQuickPublish(true);
                        }}
                        className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D4A853]/40 bg-[#D4A853]/12 px-2.5 py-1.5 text-[11px] font-bold text-[#F5DFAC] transition hover:bg-[#D4A853]/25"
                      >
                        <Tv className="h-3.5 w-3.5" />
                        Đưa lên TV
                      </button>
                      <button
                        type="button"
                        data-tip={tips.mediaDelete}
                        aria-label={tips.mediaDelete}
                        onClick={() => void handleDeleteMedia(asset.id)}
                        className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400 transition hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-400"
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
                  Danh Sách Bộ Nội Dung ({state.playlists.length})
                </h3>
                <div className="space-y-2">
                  {state.playlists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => selectPlaylistSafely(pl.id)}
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
                  + Tạo Bộ Nội Dung Mới
                </h4>
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="VD: Bảng Giá Dịch Vụ / Bộ Khuyến Mãi Cuối Tuần"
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
                  data-tip={tips.playlistCreate}
                  className="w-full rounded-xl bg-[#D4A853]/20 py-2 text-xs font-bold text-[#F5DFAC] ring-1 ring-[#D4A853]/40 transition hover:bg-[#D4A853]/30"
                >
                  Tạo Bộ Nội Dung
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
                          data-tip={tips.playlistDelete}
                          className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs font-semibold text-zinc-400 transition hover:border-red-500/40 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSavePlaylist()}
                          disabled={savingPlaylist}
                          data-tip={tips.playlistSavePush}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-4 py-2 text-xs font-bold text-black shadow-lg shadow-[#D4A853]/15 transition hover:brightness-110 disabled:opacity-50"
                        >
                          <Save className="h-4 w-4" />
                          {savingPlaylist ? 'Đang lưu...' : 'Lưu & Đẩy Lên TV'}
                        </button>
                      </div>
                    </div>

                    {isPlaylistDirty && (
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-200">
                        <span className="font-semibold">
                          Bạn có thay đổi chưa lưu trong Bộ Nội Dung này — bấm &ldquo;Lưu &amp; Đẩy Lên TV&rdquo; để đồng bộ xuống màn hình.
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleSavePlaylist()}
                          disabled={savingPlaylist}
                          data-tip={tips.playlistSavePush}
                          className="rounded-lg bg-[#D4A853] px-3 py-1 text-xs font-bold text-black hover:bg-[#E8C77B]"
                        >
                          Lưu ngay
                        </button>
                      </div>
                    )}

                    {draftItems.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-white/12 py-8 text-center text-xs text-zinc-400">
                        Bộ Nội Dung đang trống — bấm &ldquo;+ Thêm&rdquo; ở Kho Video phía dưới.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {draftItems.map((item, idx) => {
                          const media = state.mediaAssets.find((m) => m.id === item.mediaId);
                          return (
                            <div
                              key={`${item.mediaId}-${idx}`}
                              draggable
                              onDragStart={() => setDragIdx(idx)}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={() => {
                                if (dragIdx !== null) reorderDraftItem(dragIdx, idx);
                                setDragIdx(null);
                              }}
                              onDragEnd={() => setDragIdx(null)}
                              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                                dragIdx === idx
                                  ? 'border-[#D4A853] bg-[#D4A853]/10 opacity-75'
                                  : 'border-white/10 bg-[#090B0F] hover:border-white/20'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span
                                  data-tip={tips.playlistDragHandle}
                                  className="cursor-grab text-zinc-500 hover:text-[#D4A853] active:cursor-grabbing"
                                >
                                  <GripVertical className="h-4 w-4" />
                                </span>
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#D4A853]/15 font-mono text-xs font-bold text-[#E8C77B]">
                                  {idx + 1}
                                </span>
                                {media && (
                                  <div className="h-11 w-8 shrink-0 overflow-hidden rounded-md border border-white/10 bg-black">
                                    {media.mediaType === 'video' ? (
                                      <video
                                        src={`${media.publicUrl}#t=2.5`}
                                        muted
                                        preload="metadata"
                                        className="h-full w-full object-contain bg-black"
                                      />
                                    ) : (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={media.publicUrl}
                                        alt={media.title}
                                        className="h-full w-full object-cover"
                                      />
                                    )}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-white">
                                    {media?.title ?? 'Media không tồn tại'}
                                  </p>
                                  <p className="text-[11px] text-zinc-400">
                                    {media?.mediaType === 'video' ? 'Video MP4' : 'Poster Ảnh'} ·{' '}
                                    {media ? formatBytes(media.fileSizeBytes) : ''}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <label
                                  data-tip={tips.playlistDuration}
                                  className="flex items-center gap-1 text-[11px] text-zinc-400"
                                >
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
                                  data-tip={tips.playlistMoveUp}
                                  aria-label={tips.playlistMoveUp}
                                  onClick={() => moveDraftItem(idx, -1)}
                                  disabled={idx === 0}
                                  className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white disabled:opacity-30"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  data-tip={tips.playlistMoveDown}
                                  aria-label={tips.playlistMoveDown}
                                  onClick={() => moveDraftItem(idx, 1)}
                                  disabled={idx === draftItems.length - 1}
                                  className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white disabled:opacity-30"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  data-tip={tips.playlistRemoveClip}
                                  aria-label={tips.playlistRemoveClip}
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
                      Thêm Video / Ảnh Từ Kho Vào Bộ Nội Dung Này
                    </h4>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {state.mediaAssets.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          data-tip={tips.playlistAddClip}
                          onClick={() =>
                            setDraftItems((prev) => [
                              ...prev,
                              { mediaId: m.id, durationSec: m.durationSec },
                            ])
                          }
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-white/8 bg-[#090B0F] p-2 text-left transition hover:border-[#D4A853]/50"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="h-11 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black">
                              {m.mediaType === 'video' ? (
                                <video
                                  src={`${m.publicUrl}#t=2.5`}
                                  muted
                                  preload="metadata"
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={m.publicUrl}
                                  alt={m.title}
                                  className="h-full w-full object-contain"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-zinc-100">
                                {m.title}
                              </p>
                              <p className="text-[10px] text-zinc-400">
                                {m.mediaType === 'video' ? 'Video MP4' : 'Ảnh Poster'} · {m.durationSec}s
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-lg bg-[#D4A853]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#E8C77B]">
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
          <section className="space-y-5">
            <ScheduleTimeline24h
              screens={filteredScreens}
              schedules={state.schedules}
              playlists={state.playlists}
            />
            <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <form
                onSubmit={handleCreateSchedule}
                className="rounded-2xl border border-white/10 bg-[#11151C] p-5 space-y-4"
              >
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Hẹn Giờ Đổi Menu Tự Động
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Ví dụ: sáng tự chiếu Menu Sáng, chiều tự đổi sang Món Tiệc — TV chạy đúng giờ kể cả khi rớt Wi-Fi.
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
                          data-tip={tips.scheduleDay}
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

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Từ giờ</label>
                    <input
                      type="time"
                      value={schedStart}
                      onChange={(e) => setSchedStart(e.target.value)}
                      className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Đến giờ</label>
                    <input
                      type="time"
                      value={schedEnd}
                      onChange={(e) => setSchedEnd(e.target.value)}
                      className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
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

              {/* Universal Power-Saving Tip */}
              <div className="space-y-1.5 rounded-2xl border border-[#D4A853]/25 bg-[#D4A853]/8 p-4 text-xs text-zinc-300">
                <p className="flex items-center gap-1.5 font-bold text-[#E8C77B]">
                  <Sparkles className="h-4 w-4" />
                  Mẹo Tự Bật / Tắt Nguồn TV Tiết Kiệm Điện
                </p>
                <p className="leading-relaxed text-zinc-400">
                  Kết hợp mục <strong>Giờ mở / ngủ đen</strong> trên thẻ TV cùng <strong>Alexa Routine</strong> (trên Fire TV) hoặc <strong>Google Home Routine</strong> để TV tự tắt hẳn vào cuối ngày và tự bật mở lại trước giờ mở cửa 5 phút.
                </p>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-7">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Các Khung Giờ Đang Kích Hoạt ({state.schedules.length})
              </h3>
              {state.schedules.length === 0 ? (
                <div className="space-y-4 rounded-2xl border border-white/10 bg-[#11151C] p-6">
                  <div className="text-center">
                    <p className="text-sm font-bold text-white">
                      TV hiện đang phát Menu chính cả ngày
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      Muốn tự đổi thực đơn theo buổi? Bấm chọn nhanh 1 mẫu bên dưới để điền sẵn vào khung tạo lịch:
                    </p>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {[
                      {
                        label: 'Menu Sáng · Cà Phê',
                        days: [1, 2, 3, 4, 5, 6, 7],
                        start: '07:00',
                        end: '11:30',
                        sub: 'Cả tuần · 07:00–11:30',
                      },
                      {
                        label: 'Combo Trưa Giờ Vàng',
                        days: [1, 2, 3, 4, 5],
                        start: '11:30',
                        end: '14:30',
                        sub: 'T2–T6 · 11:30–14:30',
                      },
                      {
                        label: 'Món Tiệc Cuối Tuần',
                        days: [5, 6, 7],
                        start: '15:30',
                        end: '20:00',
                        sub: 'T6–CN · 15:30–20:00',
                      },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        data-tip={tips.schedulePreset}
                        onClick={() => {
                          setSchedName(preset.label);
                          setSchedDays(preset.days);
                          setSchedStart(preset.start);
                          setSchedEnd(preset.end);
                          showToast(`Đã điền sẵn mẫu "${preset.label}" — chọn Playlist rồi bấm Lưu!`);
                        }}
                        className="rounded-xl border border-white/10 bg-[#090B0F] p-3.5 text-left transition hover:border-[#D4A853]/60 hover:bg-[#D4A853]/10"
                      >
                        <p className="text-xs font-bold text-[#F5DFAC]">{preset.label}</p>
                        <p className="mt-1 font-mono text-[11px] text-zinc-400">{preset.sub}</p>
                        <p className="mt-2 text-[11px] font-semibold text-emerald-300">
                          Dùng mẫu này →
                        </p>
                      </button>
                    ))}
                  </div>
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
                        data-tip={tips.scheduleDelete}
                        aria-label={tips.scheduleDelete}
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
            </div>
          </section>
        )}

        {/* ===================== TAB 5: VENUES / MULTI-TENANT & SAAS BILLING ===================== */}
        {tab === 'venues' && isAdmin && (
          <section className="space-y-5">
            {/* MRR & Subscription Health Strip */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#D4A853]/30 bg-gradient-to-br from-[#D4A853]/12 to-[#11151C] p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F5DFAC]">
                  Doanh Thu Định Kỳ (MRR)
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-white">
                  $
                  {state.venues
                    .filter((v) => (v.billingStatus ?? 'active') === 'active')
                    .reduce((sum, v) => sum + (v.monthlyPriceCad ?? 89), 0)}{' '}
                  <span className="font-sans text-xs font-normal text-zinc-400">CAD/tháng</span>
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#11151C] p-4">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Quán Đang Trả Phí</p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-300">
                  {state.venues.filter((v) => (v.billingStatus ?? 'active') === 'active').length}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#11151C] p-4">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Đang Dùng Thử (Trial)</p>
                <p className="mt-1 font-mono text-2xl font-bold text-sky-300">
                  {state.venues.filter((v) => v.billingStatus === 'trial').length}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#11151C] p-4">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Quá Hạn / Tạm Ngưng</p>
                <p className="mt-1 font-mono text-2xl font-bold text-amber-300">
                  {
                    state.venues.filter(
                      (v) => v.billingStatus === 'past_due' || v.billingStatus === 'suspended'
                    ).length
                  }
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                {state.venues.map((venue) => {
                  const tvCount = state.screens.filter((s) => s.venueId === venue.id).length;
                  const status = venue.billingStatus ?? 'active';
                  const plan = venue.planTier ?? 'pro';
                  const price = venue.monthlyPriceCad ?? 89;
                  const maxTv = venue.maxScreens ?? 3;
                  const badgeStyle =
                    status === 'active'
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30'
                      : status === 'trial'
                        ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/30'
                        : status === 'past_due'
                          ? 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/35'
                          : 'bg-red-500/15 text-red-300 ring-1 ring-red-400/35';

                  return (
                    <div
                      key={venue.id}
                      className="space-y-3 rounded-2xl border border-white/10 bg-[#11151C] p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <label
                            data-tip={tips.venueLogo}
                            className="group relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-[#D4A853]/35 bg-gradient-to-br from-[#1C1810] to-[#0D1017] transition hover:border-[#D4A853]"
                          >
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="sr-only"
                              disabled={uploadingLogoVenueId === venue.id}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleQuickVenueLogoUpload(venue, f);
                                e.target.value = '';
                              }}
                            />
                            {venue.logoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={venue.logoUrl}
                                alt={venue.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="font-mono text-sm font-extrabold text-[#F5DFAC]">
                                {getVenueInitials(venue.name)}
                              </span>
                            )}
                            <span className="absolute inset-0 flex items-center justify-center bg-black/65 opacity-0 transition group-hover:opacity-100">
                              <Camera className="h-4 w-4 text-[#F5DFAC]" />
                            </span>
                          </label>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-white">{venue.name}</h3>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${badgeStyle}`}
                              >
                                {status === 'active'
                                  ? 'Active'
                                  : status === 'trial'
                                    ? 'Trial'
                                    : status === 'past_due'
                                      ? 'Past Due'
                                      : 'Suspended'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-zinc-400">
                              {venue.address || 'Chưa cập nhật địa chỉ'}
                            </p>
                            <p className="mt-0.5 text-xs text-zinc-500">
                              Múi giờ: <code>{venue.timezone}</code>
                              {venue.phone ? ` · SĐT: ${venue.phone}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="rounded-xl bg-[#D4A853]/15 px-3 py-1.5 font-mono text-xs font-bold text-[#E8C77B]">
                            {tvCount}/{maxTv} TV · ${price}/mo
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
                                logoUrl: venue.logoUrl ?? '',
                              })
                            }
                            data-tip={tips.venueEdit}
                            aria-label={tips.venueEdit}
                            className="rounded-xl border border-white/10 bg-[#090B0F] p-2 text-zinc-400 hover:border-white/25 hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteVenue(venue)}
                            data-tip={tips.venueDelete}
                            aria-label={tips.venueDelete}
                            className="rounded-xl border border-white/10 bg-[#090B0F] p-2 text-zinc-500 hover:border-red-500/40 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label="Hạng gói cước"
                            data-tip={tips.venuePlan}
                            value={plan}
                            onChange={(e) => {
                              const nextPlan = e.target.value as VenuePlanTier;
                              const defaults =
                                nextPlan === 'starter'
                                  ? { monthlyPriceCad: 39, maxScreens: 1 }
                                  : nextPlan === 'agency'
                                    ? { monthlyPriceCad: 149, maxScreens: 10 }
                                    : { monthlyPriceCad: 89, maxScreens: 3 };
                              void handleUpdateVenueBilling(
                                venue,
                                { planTier: nextPlan, ...defaults },
                                `Đã đổi gói ${venue.name} sang ${nextPlan.toUpperCase()} ($${defaults.monthlyPriceCad} CAD/tháng)`
                              );
                            }}
                            className="rounded-lg border border-white/12 bg-[#090B0F] px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:border-[#D4A853]"
                          >
                            <option value="starter">Starter · $39 CAD (1 TV)</option>
                            <option value="pro">Pro + AI · $89 CAD (3 TV)</option>
                            <option value="agency">Multi-Loc · $149 CAD (10 TV)</option>
                          </select>

                          <button
                            type="button"
                            data-tip={tips.venueStripe}
                            onClick={() => void handleStartStripeCheckout(venue)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4A853]/35 bg-[#D4A853]/12 px-2.5 py-1.5 text-xs font-semibold text-[#F5DFAC] hover:bg-[#D4A853]/25"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Link Stripe
                          </button>
                        </div>

                        {status === 'suspended' ? (
                          <button
                            type="button"
                            data-tip={tips.venueReactivate}
                            onClick={() =>
                              void handleUpdateVenueBilling(
                                venue,
                                { billingStatus: 'active', suspendedReason: null },
                                `Đã mở khóa lại gói cước & TV cho ${venue.name}!`
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-200 ring-1 ring-emerald-400/35 hover:bg-emerald-500/30"
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                            Kích hoạt lại TV
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-tip={tips.venueSuspend}
                            onClick={() =>
                              setConfirmDialog({
                                title: `Tạm ngưng dịch vụ quán "${venue.name}"?`,
                                message:
                                  'Toàn bộ TV của quán sẽ hiển thị màn hình thông báo gia hạn dịch vụ và khóa quyền đổi video cho đến khi bạn kích hoạt lại.',
                                confirmLabel: 'Tạm ngưng ngay',
                                destructive: true,
                                onConfirm: async () => {
                                  await handleUpdateVenueBilling(
                                    venue,
                                    {
                                      billingStatus: 'suspended',
                                      suspendedReason:
                                        'Gói dịch vụ TYM Screen tạm ngưng chờ thanh toán gia hạn.',
                                    },
                                    `Đã tạm ngưng dịch vụ cho ${venue.name} (TV sẽ chuyển màn hình thông báo trong 60s).`
                                  );
                                },
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/20"
                          >
                            <PauseCircle className="h-3.5 w-3.5" />
                            Tạm ngưng gói
                          </button>
                        )}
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
                <h3 className="text-sm font-bold text-white">Thêm Cửa Hàng / Khách Hàng Mới</h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Mở rộng TYM Screen cho cửa hàng, tiệm nail, spa, shop bán lẻ, café &amp; nhà hàng của TYM Production.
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
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={venuePlanTier}
                  onChange={(e) => setVenuePlanTier(e.target.value as VenuePlanTier)}
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#D4A853]"
                >
                  <option value="starter">Gói Starter ($39 · 1 TV)</option>
                  <option value="pro">Gói Pro + AI ($89 · 3 TV)</option>
                  <option value="agency">Gói Chuỗi ($149 · 10 TV)</option>
                </select>
                <select
                  value={venueBillingStatus}
                  onChange={(e) => setVenueBillingStatus(e.target.value as VenueBillingStatus)}
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#D4A853]"
                >
                  <option value="trial">Dùng thử (Trial)</option>
                  <option value="active">Đã thanh toán (Active)</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] py-2.5 text-xs font-bold text-black transition hover:brightness-110"
              >
                + Thêm Khách Hàng
              </button>
            </form>
            </div>
          </section>
        )}
        {/* ===================== TAB 6: PROOF OF PLAY & AGENCY PORTAL ===================== */}
        {tab === 'analytics' && (
          <AnalyticsAndAgencyTab
            isAdmin={isAdmin}
            locale={locale}
            venues={state.venues}
            selectedVenueFilter={selectedVenueFilter}
            studioUsers={state.studioUsers ?? []}
            initialCustomDomain={state.customDomain ?? null}
            onRefreshState={fetchState}
            onToast={showToast}
          />
        )}
      </main>

      {/* Pairing & Re-pair Modal (Admin-only) */}
      {showPairingModal && isAdmin && (
        <PairingModal
          venues={state.venues}
          playlists={state.playlists}
          screens={state.screens}
          initialRepairScreen={repairTargetScreen}
          locale={locale}
          onClose={() => {
            setShowPairingModal(false);
            setRepairTargetScreen(null);
          }}
          onSuccess={async (mode, screenName) => {
            await fetchState();
            if (mode === 'repair') {
              showToast(
                locale === 'fr'
                  ? `Rejumelage réussi pour ${screenName || 'la TV'} ! Tous les réglages sont conservés.`
                  : locale === 'en'
                    ? `Re-paired ${screenName || 'TV'} successfully! All settings & schedules preserved.`
                    : `Ghép lại mã thành công cho ${screenName || 'TV'}! Giữ nguyên toàn bộ nội dung & lịch phát.`
              );
            } else {
              showToast(
                locale === 'fr'
                  ? 'TV jumelée avec succès ! Téléchargement hors ligne en cours.'
                  : locale === 'en'
                    ? 'New TV paired! Videos will sync offline automatically.'
                    : 'Ghép TV mới thành công! TV sẽ tự tải video về bộ nhớ offline.'
              );
            }
          }}
        />
      )}

      {/* Active Hours / Blackout Sleep Modal */}
      {activeHoursScreen && (
        <ActiveHoursModal
          screen={activeHoursScreen}
          locale={locale}
          timezone={
            state.venues.find((v) => v.id === activeHoursScreen.venueId)?.timezone ??
            'America/Toronto'
          }
          onClose={() => setActiveHoursScreen(null)}
          onSave={async (cfg) => {
            await patchScreen(
              activeHoursScreen.id,
              { activeHours: cfg },
              locale === 'fr'
                ? cfg.enabled
                  ? `Heures d’ouverture activées pour ${activeHoursScreen.name}`
                  : `Mode 24/7 activé pour ${activeHoursScreen.name}`
                : locale === 'en'
                  ? cfg.enabled
                    ? `Saved opening & sleep hours for ${activeHoursScreen.name}`
                    : `Switched ${activeHoursScreen.name} to 24/7 playback`
                  : cfg.enabled
                    ? `Đã lưu giờ mở & tự tắt TV cho ${activeHoursScreen.name}`
                    : `Đã tắt hẹn giờ — ${activeHoursScreen.name} chạy 24/7`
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

      {/* Flash Notice + QR Code + Scrolling Ticker Overlay Modal (with real live Menu backdrop!) */}
      {marketingScreen && (() => {
        const pl = state.playlists.find((p) => p.id === marketingScreen.defaultPlaylistId);
        const firstId = pl?.items.slice().sort((a, b) => a.sortOrder - b.sortOrder)[0]?.mediaId;
        const clip = firstId ? state.mediaAssets.find((m) => m.id === firstId) ?? null : null;
        const screenVenue = state.venues.find((v) => v.id === marketingScreen.venueId) ?? null;
        return (
          <MarketingOverlayModal
            screen={marketingScreen}
            locale={locale}
            venueName={screenVenue?.name ?? null}
            venueLogoUrl={screenVenue?.logoUrl ?? null}
            backdropUrl={marketingScreen.lastScreenshotUrl || clip?.publicUrl || null}
            backdropMediaType={marketingScreen.lastScreenshotUrl ? 'image' : (clip?.mediaType ?? 'image')}
            onClose={() => setMarketingScreen(null)}
            onSave={async ({ flashNotice, overlayConfig }) => {
              await patchScreen(
                marketingScreen.id,
                { flashNotice, overlayConfig },
                locale === 'fr'
                  ? `Promotions & code QR mis à jour sur ${marketingScreen.name} !`
                  : locale === 'en'
                    ? `Updated promos & QR overlay on ${marketingScreen.name}!`
                    : `Đã cập nhật Khuyến mãi / QR / Chữ chạy cho ${marketingScreen.name} (đang đồng bộ TV!)`
              );
            }}
          />
        );
      })()}

      {/* Offline Alert Settings Modal (Admin-only) */}
      {showAlertModal && isAdmin && (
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
            <h3 className="text-sm font-bold text-white">Chỉnh Sửa Thông Tin &amp; Logo Quán</h3>
            {/* Brand Logo Picker */}
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#090B0F] p-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#D4A853]/40 bg-black">
                {editingVenue.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={editingVenue.logoUrl}
                    alt={editingVenue.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-mono text-sm font-extrabold text-[#F5DFAC]">
                    {getVenueInitials(editingVenue.name)}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-xs font-bold text-white">Logo thương hiệu quán</p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D4A853]/40 bg-[#D4A853]/15 px-2.5 py-1 text-[11px] font-bold text-[#F5DFAC] hover:bg-[#D4A853]/25">
                    <UploadCloud className="h-3.5 w-3.5" />
                    {uploadingLogoVenueId === editingVenue.id ? 'Đang tải...' : 'Tải ảnh logo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      disabled={uploadingLogoVenueId === editingVenue.id}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        setUploadingLogoVenueId(editingVenue.id);
                        try {
                          const url = await uploadVenueLogoFile(f);
                          if (url) setEditingVenue((prev) => (prev ? { ...prev, logoUrl: url } : null));
                        } finally {
                          setUploadingLogoVenueId(null);
                        }
                      }}
                    />
                  </label>
                  {editingVenue.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setEditingVenue({ ...editingVenue, logoUrl: '' })}
                      className="rounded-lg border border-white/10 px-2 py-1 text-[11px] text-zinc-400 hover:text-red-300"
                    >
                      Gỡ logo
                    </button>
                  )}
                </div>
              </div>
            </div>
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

      {/* 1-Flow Quick Publish Video/Poster to TV Wizard */}
      {showQuickPublish && (
        <QuickPublishModal
          screens={filteredScreens.length > 0 ? filteredScreens : state.screens}
          venues={state.venues}
          mediaAssets={state.mediaAssets}
          playlists={state.playlists}
          initialScreenId={quickPublishScreenId}
          initialMediaId={quickPublishMediaId}
          locale={locale}
          onClose={() => {
            setShowQuickPublish(false);
            setQuickPublishMediaId(undefined);
          }}
          onPublished={async (msg) => {
            await fetchState();
            showToast(msg);
          }}
        />
      )}

      {/* Always-available Role-Based Quick-Start Guide */}
      {showQuickGuide && (
        <QuickGuideModal
          isAdmin={isAdmin}
          locale={locale}
          onClose={() => setShowQuickGuide(false)}
          onAction={(action) => {
            if (action === 'publish') {
              setQuickPublishScreenId(filteredScreens[0]?.id);
              setShowQuickPublish(true);
            } else if (action === 'notice') {
              const target = filteredScreens[0];
              if (target) setMarketingScreen(target);
              else showToast('Hãy ghép 1 màn hình TV trước nhé!');
            } else if (action === 'hours') {
              const target = filteredScreens[0];
              if (target) setActiveHoursScreen(target);
              else setTab('schedules');
            } else if (action === 'pair') {
              setShowPairingModal(true);
            } else if (action === 'venues') {
              setTab('venues');
            } else if (action === 'alerts') {
              setShowAlertModal(true);
            } else if (action === 'analytics') {
              setTab('analytics');
            }
          }}
        />
      )}

      {/* Venue Owner Self-Service Password Change Modal */}
      {showPasswordModal && (
        <ChangePasswordModal
          locale={locale}
          onClose={() => setShowPasswordModal(false)}
          onSuccess={(msg) => showToast(msg)}
        />
      )}

      {/* Luxury Custom Confirmation Modal (replaces native window.confirm) */}
      {confirmDialog && (
        <ConfirmModal
          dialog={confirmDialog}
          busy={confirmBusy}
          onCancel={() => setConfirmDialog(null)}
          onConfirm={async () => {
            setConfirmBusy(true);
            try {
              await confirmDialog.onConfirm();
              setConfirmDialog(null);
            } finally {
              setConfirmBusy(false);
            }
          }}
        />
      )}

      {/* Mobile Ergonomic Bottom Thumb Navigation Bar */}
      <nav
        aria-label="Điều hướng di động"
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0B0E14]/95 backdrop-blur-lg md:hidden"
      >
        <div
          className={`grid gap-0.5 px-1 pt-1.5 ${
            navItems.length >= 6 ? 'grid-cols-6' : 'grid-cols-5'
          }`}
        >
          {navItems.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] font-semibold transition ${
                  active ? 'bg-[#D4A853]/15 text-[#F5DFAC]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {item.icon}
                <span className="max-w-full truncate">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
