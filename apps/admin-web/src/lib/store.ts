import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  ActiveHoursConfig,
  AlertSettings,
  AuditLogEntry,
  CommercialLead,
  DeviceSyncManifest,
  FlashNoticeConfig,
  HeartbeatPayload,
  LocalStoreData,
  MediaAsset,
  OfflineAlertItem,
  OrientationDeg,
  OverlayConfig,
  Playlist,
  PlaylistItem,
  ProofOfPlayClipSummary,
  ProofOfPlayReport,
  ProofOfPlayScreenSummary,
  QrScanDailyPoint,
  QrScanScreenSummary,
  ScaleMode,
  Screen,
  ScreenSchedule,
  StudioSession,
  StudioUser,
  StudioUserRole,
  Venue,
  VenueBillingStatus,
  VenuePlanTier,
  VisionAuditResult,
} from './types';
import { getLocalMediaDir, resolveSafeLocalMediaPath } from './r2';
import { compareSemver, getLatestAppRelease } from './app-release';
import { isWithinActiveHours } from './schedule-evaluator';
import { hashPassword, verifyPassword } from './auth';
import { isSafeExternalUrl } from './security';

const DEFAULT_ORG_ID = '11111111-1111-4111-8111-111111111111';
const DEFAULT_VENUE_ID = '22222222-2222-4222-8222-222222222222';
const DEFAULT_PLAYLIST_ALL_DAY_ID = '33333333-3333-4333-8333-333333333331';
const DEFAULT_PLAYLIST_EVENING_ID = '33333333-3333-4333-8333-333333333332';

// Unambiguous alphabet for TV pairing codes (excludes 0/O/1/I/L)
const PAIRING_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generatePairingCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += PAIRING_ALPHABET[bytes[i] % PAIRING_ALPHABET.length];
  }
  return `${out.slice(0, 3)}-${out.slice(3)}`;
}

export function normalizePairingCode(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length === 6) return `${clean.slice(0, 3)}-${clean.slice(3)}`;
  return raw.trim().toUpperCase();
}

export function generateDeviceToken(): string {
  return `tym_dev_${crypto.randomBytes(24).toString('hex')}`;
}

export function hashToken(plainToken: string): string {
  return crypto.createHash('sha256').update(plainToken).digest('hex');
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}

// ============================================================================
// LOCAL PILOT PERSISTENCE (Zero-Config JSON + Pre-seeded Pâtisserie Dzung Videos)
// ============================================================================
function getStorePath(): string {
  const dir = process.env.TYM_LOCAL_DATA_DIR || path.join(process.cwd(), '.tym-local-data');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'store.json');
}

function sha256File(filePath: string): string {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function seedLocalStoreIfMissing(): LocalStoreData {
  const storePath = getStorePath();
  if (fs.existsSync(storePath)) {
    return JSON.parse(fs.readFileSync(storePath, 'utf8')) as LocalStoreData;
  }

  const now = new Date().toISOString();
  const seededMedia: MediaAsset[] = [];

  // Auto-import Pâtisserie Dzung's 4 real vertical storefront videos if present on this Mac!
  const candidateVideos = [
    {
      id: '44444444-4444-4444-8444-444444444401',
      title: 'Lẩu Thái Tom-Yum · 20s Cửa Kính (9:16)',
      src: '/Users/lebachanhtruc/Desktop/thiết kế/Comercial Ai Agent Videos/Patisserie Dzung/Patisserie_Dzung_Lau_Thai_Tom_Yum_9x16_20s.mp4',
      r2Key: 'patisserie-dzung/lau-thai-tom-yum-20s.mp4',
      durationSec: 20,
    },
    {
      id: '44444444-4444-4444-8444-444444444402',
      title: 'Xôi Gà Mắm Nhỉ · 20s Cửa Kính (9:16)',
      src: '/Users/lebachanhtruc/Desktop/thiết kế/Comercial Ai Agent Videos/Patisserie Dzung/Patisserie_Dzung_Xoi_Ga_TV_Cua_Kinh_9x16_20s.mp4',
      r2Key: 'patisserie-dzung/xoi-ga-cua-kinh-20s.mp4',
      durationSec: 20,
    },
    {
      id: '44444444-4444-4444-8444-444444444403',
      title: 'Bắp Xào Bơ Tép Khô · 20s Cửa Kính (9:16)',
      src: '/Users/lebachanhtruc/Desktop/thiết kế/Comercial Ai Agent Videos/Patisserie Dzung/Patisserie_Dzung_Bap_Xao_TV_Cua_Kinh_9x16_20s.mp4',
      r2Key: 'patisserie-dzung/bap-xao-cua-kinh-20s.mp4',
      durationSec: 20,
    },
    {
      id: '44444444-4444-4444-8444-444444444404',
      title: 'Bánh Bông Lan Trứng Muối · 20s Cửa Kính (9:16)',
      src: '/Users/lebachanhtruc/Desktop/thiết kế/Comercial Ai Agent Videos/Patisserie Dzung/Patisserie_Dzung_Banh_Bong_Lan_TV_Cua_Kinh_9x16_20s.mp4',
      r2Key: 'patisserie-dzung/banh-bong-lan-cua-kinh-20s.mp4',
      durationSec: 20,
    },
  ];

  getLocalMediaDir();
  for (const v of candidateVideos) {
    if (fs.existsSync(v.src)) {
      const dst = resolveSafeLocalMediaPath(v.r2Key);
      if (!fs.existsSync(dst)) {
        fs.copyFileSync(v.src, dst);
      }
      const stat = fs.statSync(dst);
      seededMedia.push({
        id: v.id,
        orgId: DEFAULT_ORG_ID,
        venueId: DEFAULT_VENUE_ID,
        title: v.title,
        mediaType: 'video',
        mimeType: 'video/mp4',
        r2Key: v.r2Key,
        publicUrl: `/api/media/local-file?key=${encodeURIComponent(v.r2Key)}`,
        sha256: sha256File(dst),
        fileSizeBytes: stat.size,
        durationSec: v.durationSec,
        width: 1080,
        height: 1920,
        createdAt: now,
      });
    }
  }

  const allDayItems: PlaylistItem[] = seededMedia.map((m, idx) => ({
    id: `55555555-5555-4555-8555-55555555550${idx + 1}`,
    playlistId: DEFAULT_PLAYLIST_ALL_DAY_ID,
    mediaId: m.id,
    sortOrder: idx,
    durationSec: m.durationSec,
  }));

  const eveningItems: PlaylistItem[] = seededMedia
    .slice(0, 2)
    .map((m, idx) => ({
      id: `55555555-5555-4555-8555-55555555560${idx + 1}`,
      playlistId: DEFAULT_PLAYLIST_EVENING_ID,
      mediaId: m.id,
      sortOrder: idx,
      durationSec: m.durationSec,
    }));

  const demoToken = 'tym_dev_pilot_patisserie_dzung_demo_token';

  const initial: LocalStoreData = {
    organizations: [
      {
        id: DEFAULT_ORG_ID,
        name: 'TYM Production',
        slug: 'tym-production',
        primaryColor: '#D4A853',
        createdAt: now,
      },
    ],
    venues: [
      {
        id: DEFAULT_VENUE_ID,
        orgId: DEFAULT_ORG_ID,
        name: 'Pâtisserie Dzung — Brossard',
        timezone: 'America/Toronto',
        address: '5918 Av. Auteuil, Brossard, QC J4Z 1N2',
        phone: '514-880-8388',
        createdAt: now,
      },
    ],
    mediaAssets: seededMedia,
    playlists: [
      {
        id: DEFAULT_PLAYLIST_ALL_DAY_ID,
        orgId: DEFAULT_ORG_ID,
        venueId: DEFAULT_VENUE_ID,
        name: 'TV Cửa Kính — Vòng Lặp Cả Ngày (9:16)',
        description: '4 video dọc 20s: Lẩu Thái Tom-Yum, Xôi Gà Mắm Nhỉ, Bắp Xào, Bánh Bông Lan Trứng Muối',
        items: allDayItems,
        updatedAt: now,
      },
      {
        id: DEFAULT_PLAYLIST_EVENING_ID,
        orgId: DEFAULT_ORG_ID,
        venueId: DEFAULT_VENUE_ID,
        name: 'Menu Chiều & Cuối Tuần — Món Tiệc Nóng',
        description: 'Ưu tiên Lẩu Thái Tom-Yum & Xôi Gà Mắm Nhỉ khung 15:30–20:00 (Thứ 6–CN)',
        items: eveningItems,
        updatedAt: now,
      },
    ],
    screens: [
      {
        id: '66666666-6666-4666-8666-666666666601',
        orgId: DEFAULT_ORG_ID,
        venueId: DEFAULT_VENUE_ID,
        name: 'TV Cửa Kính Dọc (TCL Fire TV)',
        deviceUuid: 'tcl-firetv-dzung-window-01',
        pairingCode: null,
        pairingExpiresAt: null,
        deviceTokenHash: hashToken(demoToken),
        status: 'paired',
        orientationDeg: 90,
        scaleMode: 'fit',
        muted: true,
        volumePct: 100,
        defaultPlaylistId: DEFAULT_PLAYLIST_ALL_DAY_ID,
        tags: ['cua-kinh', 'brossard'],
        pixelShiftEnabled: true,
        dailyRestartHour: 4,
        manifestVersion: 1,
        appVersion: '1.0.0',
        lastSeenAt: now,
        lastPlayingTitle: seededMedia[0]?.title ?? null,
        freeStorageMb: 3840,
        cacheFilesCount: seededMedia.length,
        updatedAt: now,
      },
    ],
    schedules: [
      {
        id: '77777777-7777-4777-8777-777777777701',
        screenId: '66666666-6666-4666-8666-666666666601',
        playlistId: DEFAULT_PLAYLIST_EVENING_ID,
        name: 'Cuối Tuần Món Tiệc Chiều (T6–CN 15:30–20:00)',
        daysOfWeek: [5, 6, 7],
        startTime: '15:30',
        endTime: '20:00',
        priority: 20,
        enabled: true,
      },
    ],
  };

  saveLocalStore(initial);
  return initial;
}

function readLocalStore(): LocalStoreData {
  return seedLocalStoreIfMissing();
}

function saveLocalStore(data: LocalStoreData): void {
  const storePath = getStorePath();
  const tmpPath = `${storePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, storePath);
}

// ============================================================================
// PUBLIC REPOSITORY OPERATIONS (Auto-routes Supabase vs Local Pilot Mode)
// ============================================================================
export async function getDashboardState(): Promise<{
  mode: 'supabase' | 'local';
  venues: Venue[];
  mediaAssets: MediaAsset[];
  playlists: Playlist[];
  screens: Screen[];
  schedules: ScreenSchedule[];
}> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const [venuesRes, mediaRes, playlistsRes, itemsRes, screensRes, schedRes] =
      await Promise.all([
        sb.from('venues').select('*').order('created_at', { ascending: true }),
        sb.from('media_assets').select('*').order('created_at', { ascending: false }),
        sb.from('playlists').select('*').order('updated_at', { ascending: false }),
        sb.from('playlist_items').select('*').order('sort_order', { ascending: true }),
        sb.from('screens').select('*').eq('status', 'paired').order('created_at', { ascending: true }),
        sb.from('screen_schedules').select('*').order('priority', { ascending: false }),
      ]);

    const itemsByPl = new Map<string, PlaylistItem[]>();
    for (const row of itemsRes.data ?? []) {
      const list = itemsByPl.get(row.playlist_id) ?? [];
      list.push({
        id: row.id,
        playlistId: row.playlist_id,
        mediaId: row.media_id,
        sortOrder: row.sort_order,
        durationSec: row.duration_sec,
      });
      itemsByPl.set(row.playlist_id, list);
    }

    return {
      mode: 'supabase',
      venues: (venuesRes.data ?? []).map((v) => ({
        id: v.id,
        orgId: v.org_id,
        name: v.name,
        timezone: v.timezone,
        address: v.address,
        phone: v.phone,
        logoUrl: v.logo_url ?? null,
        billingStatus: (v.billing_status as VenueBillingStatus | undefined) ?? 'active',
        planTier: (v.plan_tier as VenuePlanTier | undefined) ?? 'pro',
        monthlyPriceCad: typeof v.monthly_price_cad === 'number' ? v.monthly_price_cad : 89,
        maxScreens: typeof v.max_screens === 'number' ? v.max_screens : 3,
        billingPeriodEnd: v.billing_period_end ?? null,
        stripeCustomerId: v.stripe_customer_id ?? null,
        stripeSubscriptionId: v.stripe_subscription_id ?? null,
        suspendedReason: v.suspended_reason ?? null,
        createdAt: v.created_at,
      })),
      mediaAssets: (mediaRes.data ?? []).map((m) => ({
        id: m.id,
        orgId: m.org_id,
        venueId: m.venue_id,
        title: m.title,
        mediaType: m.media_type,
        mimeType: m.mime_type,
        r2Key: m.r2_key,
        publicUrl: m.public_url,
        sha256: m.sha256,
        fileSizeBytes: Number(m.file_size_bytes),
        durationSec: m.duration_sec,
        width: m.width,
        height: m.height,
        createdAt: m.created_at,
      })),
      playlists: (playlistsRes.data ?? []).map((p) => ({
        id: p.id,
        orgId: p.org_id,
        venueId: p.venue_id,
        name: p.name,
        description: p.description,
        items: itemsByPl.get(p.id) ?? [],
        updatedAt: p.updated_at,
      })),
      screens: (screensRes.data ?? []).map((s) => ({
        id: s.id,
        orgId: s.org_id,
        venueId: s.venue_id,
        name: s.name,
        deviceUuid: s.device_uuid,
        pairingCode: s.pairing_code,
        pairingExpiresAt: s.pairing_expires_at,
        status: s.status,
        orientationDeg: s.orientation_deg as OrientationDeg,
        scaleMode: (s.scale_mode === 'fill' ? 'fill' : 'fit') as ScaleMode,
        muted: s.muted,
        volumePct: typeof s.volume_pct === 'number' ? s.volume_pct : 100,
        defaultPlaylistId: s.default_playlist_id,
        activeHours: (s.active_hours as ActiveHoursConfig | null) ?? null,
        flashNotice: (s.flash_notice as FlashNoticeConfig | null) ?? null,
        overlayConfig: (s.overlay_config as OverlayConfig | null) ?? null,
        tags: Array.isArray(s.tags) ? (s.tags as string[]) : [],
        pixelShiftEnabled: Boolean(s.pixel_shift_enabled),
        dailyRestartHour: typeof s.daily_restart_hour === 'number' ? s.daily_restart_hour : 4,
        restartRequestedAt: s.restart_requested_at ?? null,
        manifestVersion: s.manifest_version,
        appVersion: s.app_version,
        otaPromptAt: s.ota_prompt_at ?? null,
        otaReadyVersion: s.ota_ready_version ?? null,
        screenshotRequestedAt: s.screenshot_requested_at ?? null,
        lastScreenshotUrl: s.last_screenshot_url ?? null,
        lastScreenshotAt: s.last_screenshot_at ?? null,
        offlineAlertSentAt: s.offline_alert_sent_at ?? null,
        lastVisionAudit: (s.last_vision_audit as VisionAuditResult | null) ?? null,
        lastSeenAt: s.last_seen_at,
        lastPlayingTitle: s.last_playing_title,
        freeStorageMb: s.free_storage_mb,
        cacheFilesCount: s.cache_files_count ?? null,
        updatedAt: s.updated_at,
      })),
      schedules: (schedRes.data ?? []).map((sc) => ({
        id: sc.id,
        screenId: sc.screen_id,
        playlistId: sc.playlist_id,
        name: sc.name,
        daysOfWeek: sc.days_of_week,
        startTime: String(sc.start_time).slice(0, 5),
        endTime: String(sc.end_time).slice(0, 5),
        startDate: sc.start_date ? String(sc.start_date).slice(0, 10) : null,
        endDate: sc.end_date ? String(sc.end_date).slice(0, 10) : null,
        priority: sc.priority,
        enabled: sc.enabled,
      })),
    };
  }

  const data = readLocalStore();
  return {
    mode: 'local',
    venues: data.venues.map((v) => ({
      ...v,
      billingStatus: v.billingStatus ?? 'active',
      planTier: v.planTier ?? 'pro',
      monthlyPriceCad: typeof v.monthlyPriceCad === 'number' ? v.monthlyPriceCad : 89,
      maxScreens: typeof v.maxScreens === 'number' ? v.maxScreens : 3,
    })),
    mediaAssets: data.mediaAssets,
    playlists: data.playlists,
    screens: data.screens
      .filter((s) => s.status !== 'pending')
      .map((s) => ({
        ...s,
        scaleMode: s.scaleMode === 'fill' ? 'fill' : 'fit',
        volumePct: typeof s.volumePct === 'number' ? s.volumePct : 100,
        tags: Array.isArray(s.tags) ? s.tags : [],
        pixelShiftEnabled: Boolean(s.pixelShiftEnabled),
        dailyRestartHour: s.dailyRestartHour !== undefined ? s.dailyRestartHour : 4,
      })),
    schedules: data.schedules,
  };
}

export async function createVenue(input: {
  name: string;
  timezone: string;
  address?: string;
  phone?: string;
  logoUrl?: string | null;
  billingStatus?: VenueBillingStatus;
  planTier?: VenuePlanTier;
  monthlyPriceCad?: number;
  maxScreens?: number;
}): Promise<Venue> {
  const billingStatus: VenueBillingStatus = input.billingStatus ?? 'trial';
  const planTier: VenuePlanTier = input.planTier ?? 'pro';
  const monthlyPriceCad = typeof input.monthlyPriceCad === 'number' ? input.monthlyPriceCad : planTier === 'starter' ? 39 : planTier === 'agency' ? 149 : 89;
  const maxScreens = typeof input.maxScreens === 'number' ? input.maxScreens : planTier === 'starter' ? 1 : planTier === 'agency' ? 10 : 3;

  const sb = getSupabaseAdmin();
  if (sb) {
    const extendedPayload = {
      org_id: DEFAULT_ORG_ID,
      name: input.name,
      timezone: input.timezone || 'America/Toronto',
      address: input.address || null,
      phone: input.phone || null,
      logo_url: input.logoUrl || null,
      billing_status: billingStatus,
      plan_tier: planTier,
      monthly_price_cad: monthlyPriceCad,
      max_screens: maxScreens,
    };
    let { data, error } = await sb.from('venues').insert(extendedPayload).select().single();
    if (error && /column .* does not exist/i.test(error.message)) {
      const fallback = await sb
        .from('venues')
        .insert({
          org_id: DEFAULT_ORG_ID,
          name: input.name,
          timezone: input.timezone || 'America/Toronto',
          address: input.address || null,
          phone: input.phone || null,
        })
        .select()
        .single();
      data = fallback.data;
      error = fallback.error;
    }
    if (error) throw error;
    return {
      id: data.id,
      orgId: data.org_id,
      name: data.name,
      timezone: data.timezone,
      address: data.address,
      phone: data.phone,
      logoUrl: data.logo_url ?? null,
      billingStatus: (data.billing_status as VenueBillingStatus | undefined) ?? billingStatus,
      planTier: (data.plan_tier as VenuePlanTier | undefined) ?? planTier,
      monthlyPriceCad: typeof data.monthly_price_cad === 'number' ? data.monthly_price_cad : monthlyPriceCad,
      maxScreens: typeof data.max_screens === 'number' ? data.max_screens : maxScreens,
      billingPeriodEnd: data.billing_period_end ?? null,
      stripeCustomerId: data.stripe_customer_id ?? null,
      stripeSubscriptionId: data.stripe_subscription_id ?? null,
      suspendedReason: data.suspended_reason ?? null,
      createdAt: data.created_at,
    };
  }

  const store = readLocalStore();
  const venue: Venue = {
    id: crypto.randomUUID(),
    orgId: DEFAULT_ORG_ID,
    name: input.name.trim(),
    timezone: input.timezone || 'America/Toronto',
    address: input.address?.trim() || null,
    phone: input.phone?.trim() || null,
    logoUrl: input.logoUrl?.trim() || null,
    billingStatus,
    planTier,
    monthlyPriceCad,
    maxScreens,
    billingPeriodEnd: null,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    suspendedReason: null,
    createdAt: new Date().toISOString(),
  };
  store.venues.push(venue);
  saveLocalStore(store);
  return venue;
}

export async function registerMediaAsset(
  input: Omit<MediaAsset, 'id' | 'orgId' | 'createdAt'>
): Promise<MediaAsset> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('media_assets')
      .insert({
        org_id: DEFAULT_ORG_ID,
        venue_id: input.venueId ?? null,
        title: input.title,
        media_type: input.mediaType,
        mime_type: input.mimeType,
        r2_key: input.r2Key,
        public_url: input.publicUrl,
        sha256: input.sha256,
        file_size_bytes: input.fileSizeBytes,
        duration_sec: input.durationSec,
        width: input.width ?? null,
        height: input.height ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return {
      id: data.id,
      orgId: data.org_id,
      venueId: data.venue_id,
      title: data.title,
      mediaType: data.media_type,
      mimeType: data.mime_type,
      r2Key: data.r2_key,
      publicUrl: data.public_url,
      sha256: data.sha256,
      fileSizeBytes: Number(data.file_size_bytes),
      durationSec: data.duration_sec,
      width: data.width,
      height: data.height,
      createdAt: data.created_at,
    };
  }

  const store = readLocalStore();
  const asset: MediaAsset = {
    ...input,
    id: crypto.randomUUID(),
    orgId: DEFAULT_ORG_ID,
    createdAt: new Date().toISOString(),
  };
  store.mediaAssets.unshift(asset);
  saveLocalStore(store);
  return asset;
}

export async function deleteMediaAsset(mediaId: string): Promise<{ r2Key: string } | null> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: existing } = await sb
      .from('media_assets')
      .select('r2_key')
      .eq('id', mediaId)
      .single();
    if (!existing) return null;
    const { error } = await sb.from('media_assets').delete().eq('id', mediaId);
    if (error) throw error;
    return { r2Key: existing.r2_key };
  }

  const store = readLocalStore();
  const inUse = store.playlists.some((p) => p.items.some((i) => i.mediaId === mediaId));
  if (inUse) {
    throw new Error('MEDIA_IN_USE: Video/ảnh đang nằm trong Playlist, vui lòng gỡ khỏi Playlist trước khi xóa.');
  }
  const idx = store.mediaAssets.findIndex((m) => m.id === mediaId);
  if (idx === -1) return null;
  const [removed] = store.mediaAssets.splice(idx, 1);
  saveLocalStore(store);
  return { r2Key: removed.r2Key };
}

export async function createPlaylist(input: {
  name: string;
  description?: string;
  venueId?: string | null;
}): Promise<Playlist> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('playlists')
      .insert({
        org_id: DEFAULT_ORG_ID,
        venue_id: input.venueId ?? null,
        name: input.name,
        description: input.description ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return {
      id: data.id,
      orgId: data.org_id,
      venueId: data.venue_id,
      name: data.name,
      description: data.description,
      items: [],
      updatedAt: data.updated_at,
    };
  }

  const store = readLocalStore();
  const pl: Playlist = {
    id: crypto.randomUUID(),
    orgId: DEFAULT_ORG_ID,
    venueId: input.venueId ?? null,
    name: input.name.trim(),
    description: input.description?.trim() || null,
    items: [],
    updatedAt: new Date().toISOString(),
  };
  store.playlists.unshift(pl);
  saveLocalStore(store);
  return pl;
}

export async function updatePlaylistItems(
  playlistId: string,
  items: { mediaId: string; durationSec?: number | null }[]
): Promise<Playlist> {
  const sb = getSupabaseAdmin();
  if (sb) {
    await sb.from('playlist_items').delete().eq('playlist_id', playlistId);
    if (items.length > 0) {
      const { error } = await sb.from('playlist_items').insert(
        items.map((it, idx) => ({
          playlist_id: playlistId,
          media_id: it.mediaId,
          sort_order: idx,
          duration_sec: it.durationSec ?? null,
        }))
      );
      if (error) throw error;
    }
    const { data: pl } = await sb
      .from('playlists')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', playlistId)
      .select()
      .single();
    const { data: rows } = await sb
      .from('playlist_items')
      .select('*')
      .eq('playlist_id', playlistId)
      .order('sort_order', { ascending: true });
    return {
      id: pl.id,
      orgId: pl.org_id,
      venueId: pl.venue_id,
      name: pl.name,
      description: pl.description,
      items: (rows ?? []).map((r) => ({
        id: r.id,
        playlistId: r.playlist_id,
        mediaId: r.media_id,
        sortOrder: r.sort_order,
        durationSec: r.duration_sec,
      })),
      updatedAt: pl.updated_at,
    };
  }

  const store = readLocalStore();
  const pl = store.playlists.find((p) => p.id === playlistId);
  if (!pl) throw new Error('Playlist not found');
  pl.items = items.map((it, idx) => ({
    id: crypto.randomUUID(),
    playlistId,
    mediaId: it.mediaId,
    sortOrder: idx,
    durationSec: it.durationSec ?? null,
  }));
  pl.updatedAt = new Date().toISOString();

  // Bump manifestVersion on every screen referencing this playlist
  const affectedIds = new Set(
    store.schedules.filter((sc) => sc.playlistId === playlistId).map((sc) => sc.screenId)
  );
  for (const s of store.screens) {
    if (s.defaultPlaylistId === playlistId || affectedIds.has(s.id)) {
      s.manifestVersion += 1;
      s.updatedAt = pl.updatedAt;
    }
  }
  saveLocalStore(store);
  return pl;
}

// ============================================================================
// DEVICE PAIRING, SYNC & HEARTBEAT
// ============================================================================
export async function registerPendingDevice(params: {
  deviceUuid: string;
  appVersion?: string;
}): Promise<{ pairingCode: string; expiresAt: string; status: 'pending' | 'paired' }> {
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const pairingCode = generatePairingCode();

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: existing } = await sb
      .from('screens')
      .select('*')
      .eq('device_uuid', params.deviceUuid)
      .maybeSingle();

    if (existing && existing.status === 'paired') {
      return { pairingCode: '', expiresAt, status: 'paired' };
    }
    if (existing) {
      await sb
        .from('screens')
        .update({
          pairing_code: pairingCode,
          pairing_expires_at: expiresAt,
          app_version: params.appVersion ?? null,
        })
        .eq('id', existing.id);
      return { pairingCode, expiresAt, status: 'pending' };
    }
    await sb.from('screens').insert({
      device_uuid: params.deviceUuid,
      pairing_code: pairingCode,
      pairing_expires_at: expiresAt,
      status: 'pending',
      app_version: params.appVersion ?? null,
    });
    return { pairingCode, expiresAt, status: 'pending' };
  }

  const store = readLocalStore();
  const existing = store.screens.find((s) => s.deviceUuid === params.deviceUuid);
  const now = new Date().toISOString();
  if (existing && existing.status === 'paired') {
    return { pairingCode: '', expiresAt, status: 'paired' };
  }
  if (existing) {
    existing.pairingCode = pairingCode;
    existing.pairingExpiresAt = expiresAt;
    existing.appVersion = params.appVersion ?? existing.appVersion;
    existing.updatedAt = now;
  } else {
    store.screens.push({
      id: crypto.randomUUID(),
      orgId: null,
      venueId: null,
      name: 'Unclaimed TV',
      deviceUuid: params.deviceUuid,
      pairingCode,
      pairingExpiresAt: expiresAt,
      deviceTokenHash: null,
      pendingPlainToken: null,
      status: 'pending',
      orientationDeg: 0,
      scaleMode: 'fit',
      muted: false,
      volumePct: 100,
      defaultPlaylistId: null,
      tags: [],
      pixelShiftEnabled: false,
      dailyRestartHour: 4,
      manifestVersion: 1,
      appVersion: params.appVersion ?? '1.0.0',
      lastSeenAt: now,
      updatedAt: now,
    });
  }
  saveLocalStore(store);
  return { pairingCode, expiresAt, status: 'pending' };
}

export async function claimScreenByCode(params: {
  pairingCode: string;
  venueId: string;
  name: string;
  orientationDeg: OrientationDeg;
  defaultPlaylistId?: string | null;
  muted?: boolean;
}): Promise<{ screen: Screen; deviceToken: string }> {
  const code = normalizePairingCode(params.pairingCode);
  const plainToken = generateDeviceToken();
  const tokenHash = hashToken(plainToken);
  const now = new Date().toISOString();

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: scr, error } = await sb
      .from('screens')
      .select('*')
      .eq('pairing_code', code)
      .eq('status', 'pending')
      .single();
    if (error || !scr) {
      throw new Error('Mã ghép không tồn tại hoặc đã hết hạn (15 phút).');
    }
    if (scr.pairing_expires_at && new Date(scr.pairing_expires_at).getTime() < Date.now()) {
      throw new Error('Mã ghép đã hết hạn. Vui lòng bấm làm mới mã trên TV.');
    }
    const { data: updated, error: upErr } = await sb
      .from('screens')
      .update({
        org_id: DEFAULT_ORG_ID,
        venue_id: params.venueId,
        name: params.name.trim(),
        orientation_deg: params.orientationDeg,
        muted: params.muted ?? false,
        default_playlist_id: params.defaultPlaylistId ?? null,
        status: 'paired',
        device_token_hash: tokenHash,
        pending_plain_token: plainToken,
        pairing_code: null,
        pairing_expires_at: null,
        manifest_version: (scr.manifest_version ?? 1) + 1,
        updated_at: now,
      })
      .eq('id', scr.id)
      .select()
      .single();
    if (upErr) throw upErr;
    return {
      deviceToken: plainToken,
      screen: {
        id: updated.id,
        orgId: updated.org_id,
        venueId: updated.venue_id,
        name: updated.name,
        deviceUuid: updated.device_uuid,
        status: updated.status,
        orientationDeg: updated.orientation_deg,
        scaleMode: (updated.scale_mode === 'fill' ? 'fill' : 'fit') as ScaleMode,
        muted: updated.muted,
        volumePct: typeof updated.volume_pct === 'number' ? updated.volume_pct : 100,
        defaultPlaylistId: updated.default_playlist_id,
        tags: Array.isArray(updated.tags) ? (updated.tags as string[]) : [],
        pixelShiftEnabled: Boolean(updated.pixel_shift_enabled),
        dailyRestartHour: typeof updated.daily_restart_hour === 'number' ? updated.daily_restart_hour : 4,
        manifestVersion: updated.manifest_version,
        updatedAt: updated.updated_at,
      },
    };
  }

  const store = readLocalStore();
  const scr = store.screens.find((s) => s.pairingCode === code && s.status === 'pending');
  if (!scr) {
    throw new Error('Mã ghép không tồn tại hoặc đã hết hạn.');
  }
  if (scr.pairingExpiresAt && new Date(scr.pairingExpiresAt).getTime() < Date.now()) {
    throw new Error('Mã ghép đã hết hạn. Vui lòng bấm làm mới mã trên TV.');
  }
  scr.orgId = DEFAULT_ORG_ID;
  scr.venueId = params.venueId;
  scr.name = params.name.trim();
  scr.orientationDeg = params.orientationDeg;
  scr.muted = params.muted ?? false;
  scr.defaultPlaylistId = params.defaultPlaylistId ?? null;
  scr.status = 'paired';
  scr.deviceTokenHash = tokenHash;
  scr.pendingPlainToken = plainToken;
  scr.pairingCode = null;
  scr.pairingExpiresAt = null;
  scr.manifestVersion += 1;
  scr.updatedAt = now;
  saveLocalStore(store);
  return { screen: scr, deviceToken: plainToken };
}

/**
 * Re-pair an existing TV screen slot with a newly registered 6-char pairing code
 * (e.g., after reinstalling the Android TV app or swapping to a new Fire TV Stick).
 * Preserves 100% of screen settings, schedules, active hours, overlays, QR & analytics history.
 */
export async function repairScreenByCode(params: {
  screenId: string;
  pairingCode: string;
}): Promise<{ screen: Screen; deviceToken: string; previousDeviceUuid: string }> {
  const code = normalizePairingCode(params.pairingCode);
  const plainToken = generateDeviceToken();
  const tokenHash = hashToken(plainToken);
  const now = new Date().toISOString();

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: pendingScr, error: pErr } = await sb
      .from('screens')
      .select('*')
      .eq('pairing_code', code)
      .eq('status', 'pending')
      .single();
    if (pErr || !pendingScr) {
      throw new Error('Mã ghép không tồn tại hoặc đã hết hạn (15 phút).');
    }
    if (
      pendingScr.pairing_expires_at &&
      new Date(pendingScr.pairing_expires_at).getTime() < Date.now()
    ) {
      throw new Error('Mã ghép đã hết hạn. Vui lòng bấm làm mới mã trên TV.');
    }

    const { data: targetScr, error: tErr } = await sb
      .from('screens')
      .select('*')
      .eq('id', params.screenId)
      .single();
    if (tErr || !targetScr) {
      throw new Error('Không tìm thấy màn hình TV cũ để ghép lại.');
    }
    if (targetScr.id === pendingScr.id) {
      throw new Error('Không thể ghép lại mã lên chính thiết bị đang chờ ghép.');
    }

    const previousDeviceUuid = String(targetScr.device_uuid);
    const newDeviceUuid = String(pendingScr.device_uuid);
    const newAppVersion = (pendingScr.app_version as string | null) ?? (targetScr.app_version as string | null) ?? null;

    // Delete temporary unclaimed pending row first so UNIQUE(device_uuid) is freed cleanly.
    // The TV polls /api/devices/claim-status every 4s and safely ignores transient non-paired states.
    const { error: delErr } = await sb.from('screens').delete().eq('id', pendingScr.id);
    if (delErr) throw delErr;

    const { data: updated, error: upErr } = await sb
      .from('screens')
      .update({
        device_uuid: newDeviceUuid,
        device_token_hash: tokenHash,
        pending_plain_token: plainToken,
        pairing_code: null,
        pairing_expires_at: null,
        status: 'paired',
        app_version: newAppVersion,
        ota_prompt_at: null,
        ota_ready_version: null,
        offline_alert_sent_at: null,
        manifest_version: (targetScr.manifest_version ?? 1) + 1,
        updated_at: now,
      })
      .eq('id', targetScr.id)
      .select()
      .single();
    if (upErr) throw upErr;

    return {
      deviceToken: plainToken,
      previousDeviceUuid,
      screen: {
        id: updated.id,
        orgId: updated.org_id,
        venueId: updated.venue_id,
        name: updated.name,
        deviceUuid: updated.device_uuid,
        status: updated.status,
        orientationDeg: updated.orientation_deg,
        scaleMode: (updated.scale_mode === 'fill' ? 'fill' : 'fit') as ScaleMode,
        muted: updated.muted,
        volumePct: typeof updated.volume_pct === 'number' ? updated.volume_pct : 100,
        defaultPlaylistId: updated.default_playlist_id,
        activeHours: (updated.active_hours as ActiveHoursConfig | null) ?? null,
        flashNotice: (updated.flash_notice as FlashNoticeConfig | null) ?? null,
        overlayConfig: (updated.overlay_config as OverlayConfig | null) ?? null,
        tags: Array.isArray(updated.tags) ? (updated.tags as string[]) : [],
        pixelShiftEnabled: Boolean(updated.pixel_shift_enabled),
        dailyRestartHour: typeof updated.daily_restart_hour === 'number' ? updated.daily_restart_hour : 4,
        restartRequestedAt: updated.restart_requested_at ?? null,
        manifestVersion: updated.manifest_version,
        appVersion: updated.app_version ?? null,
        otaPromptAt: updated.ota_prompt_at ?? null,
        otaReadyVersion: updated.ota_ready_version ?? null,
        screenshotRequestedAt: updated.screenshot_requested_at ?? null,
        lastScreenshotUrl: updated.last_screenshot_url ?? null,
        lastScreenshotAt: updated.last_screenshot_at ?? null,
        lastSeenAt: updated.last_seen_at,
        lastPlayingTitle: updated.last_playing_title,
        freeStorageMb: updated.free_storage_mb,
        cacheFilesCount: updated.cache_files_count ?? null,
        updatedAt: updated.updated_at,
      },
    };
  }

  const store = readLocalStore();
  const pendingScr = store.screens.find((s) => s.pairingCode === code && s.status === 'pending');
  if (!pendingScr) {
    throw new Error('Mã ghép không tồn tại hoặc đã hết hạn (15 phút).');
  }
  if (pendingScr.pairingExpiresAt && new Date(pendingScr.pairingExpiresAt).getTime() < Date.now()) {
    throw new Error('Mã ghép đã hết hạn. Vui lòng bấm làm mới mã trên TV.');
  }
  const targetScr = store.screens.find((s) => s.id === params.screenId);
  if (!targetScr) {
    throw new Error('Không tìm thấy màn hình TV cũ để ghép lại.');
  }
  if (targetScr.id === pendingScr.id) {
    throw new Error('Không thể ghép lại mã lên chính thiết bị đang chờ ghép.');
  }

  const previousDeviceUuid = targetScr.deviceUuid;
  store.screens = store.screens.filter((s) => s.id !== pendingScr.id);

  targetScr.deviceUuid = pendingScr.deviceUuid;
  targetScr.deviceTokenHash = tokenHash;
  targetScr.pendingPlainToken = plainToken;
  targetScr.pairingCode = null;
  targetScr.pairingExpiresAt = null;
  targetScr.status = 'paired';
  targetScr.appVersion = pendingScr.appVersion ?? targetScr.appVersion ?? null;
  targetScr.otaPromptAt = null;
  targetScr.otaReadyVersion = null;
  targetScr.offlineAlertSentAt = null;
  targetScr.manifestVersion += 1;
  targetScr.updatedAt = now;
  saveLocalStore(store);

  return { screen: targetScr, deviceToken: plainToken, previousDeviceUuid };
}

export async function pollDeviceClaimStatus(deviceUuid: string): Promise<{
  status: 'pending' | 'paired' | 'unknown';
  screenId?: string;
  deviceToken?: string;
}> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: scr } = await sb
      .from('screens')
      .select('id, status, pending_plain_token')
      .eq('device_uuid', deviceUuid)
      .maybeSingle();
    if (!scr) return { status: 'unknown' };
    if (scr.status === 'paired' && scr.pending_plain_token) {
      const tok = scr.pending_plain_token as string;
      await sb
        .from('screens')
        .update({ pending_plain_token: null })
        .eq('id', scr.id);
      return { status: 'paired', screenId: scr.id, deviceToken: tok };
    }
    return { status: scr.status === 'paired' ? 'paired' : 'pending', screenId: scr.id };
  }

  const store = readLocalStore();
  const scr = store.screens.find((s) => s.deviceUuid === deviceUuid);
  if (!scr) return { status: 'unknown' };
  if (scr.status === 'paired' && scr.pendingPlainToken) {
    const tok = scr.pendingPlainToken;
    scr.pendingPlainToken = null; // Consume one-time delivery securely
    saveLocalStore(store);
    return { status: 'paired', screenId: scr.id, deviceToken: tok };
  }
  return { status: scr.status === 'paired' ? 'paired' : 'pending', screenId: scr.id };
}

export async function updateScreenSettings(
  screenId: string,
  patch: {
    name?: string;
    venueId?: string;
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
  }
): Promise<Screen> {
  const now = new Date().toISOString();
  const clampedVol =
    patch.volumePct !== undefined
      ? Math.max(0, Math.min(100, Math.round(patch.volumePct)))
      : undefined;
  const cleanTags =
    patch.tags !== undefined
      ? Array.from(
          new Set(
            patch.tags
              .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
              .filter(Boolean)
          )
        )
      : undefined;
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: cur } = await sb.from('screens').select('*').eq('id', screenId).single();
    if (!cur) throw new Error('Screen not found');
    const { data, error } = await sb
      .from('screens')
      .update({
        name: patch.name !== undefined ? patch.name.trim() : cur.name,
        venue_id: patch.venueId ?? cur.venue_id,
        orientation_deg: patch.orientationDeg ?? cur.orientation_deg,
        scale_mode: patch.scaleMode ?? cur.scale_mode ?? 'fit',
        muted: patch.muted ?? cur.muted,
        volume_pct: clampedVol ?? cur.volume_pct ?? 100,
        default_playlist_id:
          patch.defaultPlaylistId !== undefined ? patch.defaultPlaylistId : cur.default_playlist_id,
        active_hours:
          patch.activeHours !== undefined ? patch.activeHours : (cur.active_hours ?? null),
        flash_notice:
          patch.flashNotice !== undefined ? patch.flashNotice : (cur.flash_notice ?? null),
        overlay_config:
          patch.overlayConfig !== undefined ? patch.overlayConfig : (cur.overlay_config ?? null),
        tags: cleanTags !== undefined ? cleanTags : (cur.tags ?? []),
        pixel_shift_enabled:
          patch.pixelShiftEnabled !== undefined
            ? patch.pixelShiftEnabled
            : Boolean(cur.pixel_shift_enabled),
        daily_restart_hour:
          patch.dailyRestartHour !== undefined
            ? patch.dailyRestartHour
            : (cur.daily_restart_hour ?? 4),
        restart_requested_at: patch.requestRestart ? now : (cur.restart_requested_at ?? null),
        ota_prompt_at: patch.triggerOtaPrompt ? now : (cur.ota_prompt_at ?? null),
        screenshot_requested_at: patch.requestScreenshot
          ? now
          : (cur.screenshot_requested_at ?? null),
        manifest_version: cur.manifest_version + 1,
        updated_at: now,
      })
      .eq('id', screenId)
      .select()
      .single();
    if (error) throw error;
    return {
      id: data.id,
      orgId: data.org_id,
      venueId: data.venue_id,
      name: data.name,
      deviceUuid: data.device_uuid,
      status: data.status,
      orientationDeg: data.orientation_deg,
      scaleMode: (data.scale_mode === 'fill' ? 'fill' : 'fit') as ScaleMode,
      muted: data.muted,
      volumePct: typeof data.volume_pct === 'number' ? data.volume_pct : 100,
      defaultPlaylistId: data.default_playlist_id,
      activeHours: (data.active_hours as ActiveHoursConfig | null) ?? null,
      flashNotice: (data.flash_notice as FlashNoticeConfig | null) ?? null,
      overlayConfig: (data.overlay_config as OverlayConfig | null) ?? null,
      tags: Array.isArray(data.tags) ? (data.tags as string[]) : [],
      pixelShiftEnabled: Boolean(data.pixel_shift_enabled),
      dailyRestartHour: typeof data.daily_restart_hour === 'number' ? data.daily_restart_hour : 4,
      restartRequestedAt: data.restart_requested_at ?? null,
      manifestVersion: data.manifest_version,
      appVersion: data.app_version ?? null,
      otaPromptAt: data.ota_prompt_at ?? null,
      otaReadyVersion: data.ota_ready_version ?? null,
      screenshotRequestedAt: data.screenshot_requested_at ?? null,
      lastScreenshotUrl: data.last_screenshot_url ?? null,
      lastScreenshotAt: data.last_screenshot_at ?? null,
      lastSeenAt: data.last_seen_at,
      lastPlayingTitle: data.last_playing_title,
      freeStorageMb: data.free_storage_mb,
      cacheFilesCount: data.cache_files_count ?? null,
      updatedAt: data.updated_at,
    };
  }

  const store = readLocalStore();
  const scr = store.screens.find((s) => s.id === screenId);
  if (!scr) throw new Error('Screen not found');
  if (patch.name !== undefined) scr.name = patch.name.trim();
  if (patch.venueId !== undefined) scr.venueId = patch.venueId;
  if (patch.orientationDeg !== undefined) scr.orientationDeg = patch.orientationDeg;
  if (patch.scaleMode !== undefined) scr.scaleMode = patch.scaleMode;
  if (patch.muted !== undefined) scr.muted = patch.muted;
  if (clampedVol !== undefined) scr.volumePct = clampedVol;
  if (patch.defaultPlaylistId !== undefined) scr.defaultPlaylistId = patch.defaultPlaylistId;
  if (patch.activeHours !== undefined) scr.activeHours = patch.activeHours;
  if (patch.flashNotice !== undefined) scr.flashNotice = patch.flashNotice;
  if (patch.overlayConfig !== undefined) scr.overlayConfig = patch.overlayConfig;
  if (cleanTags !== undefined) scr.tags = cleanTags;
  if (patch.pixelShiftEnabled !== undefined) scr.pixelShiftEnabled = patch.pixelShiftEnabled;
  if (patch.dailyRestartHour !== undefined) scr.dailyRestartHour = patch.dailyRestartHour;
  if (patch.requestRestart) scr.restartRequestedAt = now;
  if (patch.triggerOtaPrompt) scr.otaPromptAt = now;
  if (patch.requestScreenshot) scr.screenshotRequestedAt = now;
  scr.manifestVersion += 1;
  scr.updatedAt = now;
  saveLocalStore(store);
  return scr;
}

export async function createScreenSchedule(
  input: Omit<ScreenSchedule, 'id'>
): Promise<ScreenSchedule> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('screen_schedules')
      .insert({
        screen_id: input.screenId,
        playlist_id: input.playlistId,
        name: input.name,
        days_of_week: input.daysOfWeek,
        start_time: input.startTime,
        end_time: input.endTime,
        start_date: input.startDate || null,
        end_date: input.endDate || null,
        priority: input.priority,
        enabled: input.enabled,
      })
      .select()
      .single();
    if (error) throw error;
    return {
      id: data.id,
      screenId: data.screen_id,
      playlistId: data.playlist_id,
      name: data.name,
      daysOfWeek: data.days_of_week,
      startTime: String(data.start_time).slice(0, 5),
      endTime: String(data.end_time).slice(0, 5),
      startDate: data.start_date ? String(data.start_date).slice(0, 10) : null,
      endDate: data.end_date ? String(data.end_date).slice(0, 10) : null,
      priority: data.priority,
      enabled: data.enabled,
    };
  }

  const store = readLocalStore();
  const sc: ScreenSchedule = { ...input, id: crypto.randomUUID() };
  store.schedules.push(sc);
  const scr = store.screens.find((s) => s.id === input.screenId);
  if (scr) {
    scr.manifestVersion += 1;
    scr.updatedAt = new Date().toISOString();
  }
  saveLocalStore(store);
  return sc;
}

export async function deleteScreenSchedule(scheduleId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (sb) {
    await sb.from('screen_schedules').delete().eq('id', scheduleId);
    return;
  }
  const store = readLocalStore();
  const idx = store.schedules.findIndex((s) => s.id === scheduleId);
  if (idx >= 0) {
    const [removed] = store.schedules.splice(idx, 1);
    const scr = store.screens.find((s) => s.id === removed.screenId);
    if (scr) {
      scr.manifestVersion += 1;
      scr.updatedAt = new Date().toISOString();
    }
    saveLocalStore(store);
  }
}

export async function buildDeviceSyncManifest(
  plainDeviceToken: string,
  origin: string
): Promise<{ manifest: DeviceSyncManifest; etag: string } | null> {
  const tokenHash = hashToken(plainDeviceToken);

  const state = await getDashboardState();
  const store = isSupabaseConfigured() ? null : readLocalStore();
  let screen: Screen | undefined;

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: s } = await sb
      .from('screens')
      .select('*')
      .eq('device_token_hash', tokenHash)
      .eq('status', 'paired')
      .maybeSingle();
    if (!s) return null;
    screen = {
      id: s.id,
      orgId: s.org_id,
      venueId: s.venue_id,
      name: s.name,
      deviceUuid: s.device_uuid,
      status: s.status,
      orientationDeg: s.orientation_deg as OrientationDeg,
      scaleMode: (s.scale_mode === 'fill' ? 'fill' : 'fit') as ScaleMode,
      muted: s.muted,
      volumePct: typeof s.volume_pct === 'number' ? s.volume_pct : 100,
      defaultPlaylistId: s.default_playlist_id,
      activeHours: (s.active_hours as ActiveHoursConfig | null) ?? null,
      flashNotice: (s.flash_notice as FlashNoticeConfig | null) ?? null,
      overlayConfig: (s.overlay_config as OverlayConfig | null) ?? null,
      tags: Array.isArray(s.tags) ? (s.tags as string[]) : [],
      pixelShiftEnabled: Boolean(s.pixel_shift_enabled),
      dailyRestartHour: typeof s.daily_restart_hour === 'number' ? s.daily_restart_hour : 4,
      restartRequestedAt: s.restart_requested_at ?? null,
      manifestVersion: s.manifest_version,
      otaPromptAt: s.ota_prompt_at ?? null,
      otaReadyVersion: s.ota_ready_version ?? null,
      screenshotRequestedAt: s.screenshot_requested_at ?? null,
      lastScreenshotUrl: s.last_screenshot_url ?? null,
      lastScreenshotAt: s.last_screenshot_at ?? null,
      updatedAt: s.updated_at,
    };
  } else if (store) {
    screen = store.screens.find((s) => s.deviceTokenHash === tokenHash && s.status === 'paired');
  }

  if (!screen) return null;

  const venue = state.venues.find((v) => v.id === screen!.venueId);
  const screenSchedules = state.schedules.filter((sc) => sc.screenId === screen!.id);

  // Collect all referenced playlists (default + scheduled)
  const playlistIds = new Set<string>();
  if (screen.defaultPlaylistId) playlistIds.add(screen.defaultPlaylistId);
  for (const sc of screenSchedules) {
    if (sc.enabled) playlistIds.add(sc.playlistId);
  }

  const playlists = state.playlists
    .filter((p) => playlistIds.has(p.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      items: p.items
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((it) => {
          const media = state.mediaAssets.find((m) => m.id === it.mediaId);
          return {
            mediaId: it.mediaId,
            durationSec: it.durationSec ?? media?.durationSec ?? 10,
            sortOrder: it.sortOrder,
          };
        }),
    }));

  const mediaIds = new Set<string>();
  for (const p of playlists) {
    for (const it of p.items) mediaIds.add(it.mediaId);
  }

  const media = state.mediaAssets
    .filter((m) => mediaIds.has(m.id))
    .map((m) => ({
      id: m.id,
      title: m.title,
      mediaType: m.mediaType,
      mimeType: m.mimeType,
      url: m.publicUrl.startsWith('http') ? m.publicUrl : `${origin}${m.publicUrl}`,
      sha256: m.sha256,
      fileSizeBytes: m.fileSizeBytes,
      durationSec: m.durationSec,
    }));

  const latestRelease = getLatestAppRelease();
  const isSuspended = venue?.billingStatus === 'suspended';

  // Wrap QR code URL through tracked /q/<screenId> endpoint so every customer scan is counted for ROI
  const rawOverlay = screen.overlayConfig ?? null;
  const trackedOverlay: OverlayConfig | null =
    rawOverlay && rawOverlay.qrEnabled && rawOverlay.qrUrl && isSafeExternalUrl(rawOverlay.qrUrl)
      ? {
          ...rawOverlay,
          qrUrl: `${origin}/q/${screen.id}`,
        }
      : rawOverlay;

  // Enforce subscription suspension cleanly on physical TVs
  const effectiveFlashNotice: FlashNoticeConfig | null = isSuspended
    ? {
        enabled: true,
        title: 'Service suspendu · Tạm ngưng dịch vụ',
        message:
          venue?.suspendedReason?.trim() ||
          'Gói dịch vụ TYM Screen của quán cần được gia hạn. Vui lòng liên hệ TYM Production để mở lại màn hình trong 5 giây.',
        theme: 'gold',
        mode: 'fullscreen',
        expiresAt: null,
      }
    : screen.flashNotice ?? null;

  const manifest: DeviceSyncManifest = {
    screenId: screen.id,
    screenName: screen.name,
    venueName: venue?.name ?? 'TYM Screen',
    timezone: venue?.timezone ?? 'America/Toronto',
    manifestVersion: screen.manifestVersion,
    orientationDeg: screen.orientationDeg,
    scaleMode: screen.scaleMode === 'fill' ? 'fill' : 'fit',
    muted: screen.muted,
    volumePct: typeof screen.volumePct === 'number' ? screen.volumePct : 100,
    defaultPlaylistId: screen.defaultPlaylistId ?? null,
    activeHours: screen.activeHours ?? null,
    flashNotice: effectiveFlashNotice,
    overlayConfig: isSuspended ? null : trackedOverlay,
    pixelShiftEnabled: Boolean(screen.pixelShiftEnabled),
    dailyRestartHour: screen.dailyRestartHour !== undefined ? screen.dailyRestartHour : 4,
    restartRequestedAt: screen.restartRequestedAt ?? null,
    screenshotRequestedAt: screen.screenshotRequestedAt ?? null,
    appUpdate: {
      versionName: latestRelease.versionName,
      versionCode: latestRelease.versionCode,
      apkUrl: latestRelease.apkUrl,
      sha256: latestRelease.sha256 || null,
      fileSizeBytes: latestRelease.fileSizeBytes,
      releaseNotes: latestRelease.releaseNotes,
      promptRequestedAt: screen.otaPromptAt ?? null,
    },
    playlists,
    schedules: screenSchedules.map((sc) => ({
      id: sc.id,
      name: sc.name,
      playlistId: sc.playlistId,
      daysOfWeek: sc.daysOfWeek,
      startTime: sc.startTime,
      endTime: sc.endTime,
      startDate: sc.startDate ?? null,
      endDate: sc.endDate ?? null,
      priority: sc.priority,
      enabled: sc.enabled,
    })),
    media,
    serverTimeIso: new Date().toISOString(),
  };

  // Include latest app versionCode & billing status in ETag so OTA or suspension updates apply within 60s
  const etag = `W/"${screen.id}-v${screen.manifestVersion}-app${latestRelease.versionCode}-${venue?.billingStatus ?? 'active'}"`;
  return { manifest, etag };
}

export async function recordDeviceHeartbeat(
  plainDeviceToken: string,
  payload: HeartbeatPayload
): Promise<boolean> {
  const tokenHash = hashToken(plainDeviceToken);
  const now = new Date().toISOString();
  const latestRelease = getLatestAppRelease();
  const caughtUp =
    payload.appVersion &&
    compareSemver(payload.appVersion, latestRelease.versionName) >= 0;
  const normalizedOtaReady = caughtUp ? null : (payload.otaReadyVersion ?? null);

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: scr } = await sb
      .from('screens')
      .select('id')
      .eq('device_token_hash', tokenHash)
      .maybeSingle();
    if (!scr) return false;
    await sb
      .from('screens')
      .update({
        last_seen_at: now,
        last_playing_title: payload.playingTitle ?? null,
        free_storage_mb: payload.freeStorageMb ?? null,
        cache_files_count: payload.cacheFilesCount ?? null,
        app_version: payload.appVersion ?? null,
        ota_ready_version: normalizedOtaReady,
      })
      .eq('id', scr.id);
    await sb.from('device_heartbeats').insert({
      screen_id: scr.id,
      playing_media_id: payload.playingMediaId ?? null,
      playing_title: payload.playingTitle ?? null,
      manifest_version: payload.manifestVersion ?? null,
      cache_files_count: payload.cacheFilesCount ?? null,
      free_storage_mb: payload.freeStorageMb ?? null,
      is_offline_cache_ready: payload.isOfflineCacheReady ?? true,
      app_version: payload.appVersion ?? null,
    });
    return true;
  }

  const store = readLocalStore();
  const scr = store.screens.find((s) => s.deviceTokenHash === tokenHash);
  if (!scr) return false;
  scr.lastSeenAt = now;
  if (payload.playingTitle !== undefined) scr.lastPlayingTitle = payload.playingTitle;
  if (payload.freeStorageMb !== undefined) scr.freeStorageMb = payload.freeStorageMb;
  if (payload.cacheFilesCount !== undefined) scr.cacheFilesCount = payload.cacheFilesCount;
  if (payload.appVersion !== undefined) scr.appVersion = payload.appVersion;
  if (payload.otaReadyVersion !== undefined || caughtUp) {
    scr.otaReadyVersion = normalizedOtaReady;
  }
  store.heartbeats = store.heartbeats ?? [];
  store.heartbeats.push({
    screenId: scr.id,
    playingTitle: payload.playingTitle ?? null,
    createdAt: now,
  });
  if (store.heartbeats.length > 5000) {
    store.heartbeats = store.heartbeats.slice(-5000);
  }
  saveLocalStore(store);
  return true;
}

// ============================================================================
// SPRINT 1: FULL LIFECYCLE CRUD (DELETE/RENAME), LIVE SCREENSHOTS & ALERTS
// ============================================================================
export async function deleteScreen(screenId: string): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from('screens').delete().eq('id', screenId);
    if (error) throw error;
    return true;
  }

  const store = readLocalStore();
  const idx = store.screens.findIndex((s) => s.id === screenId);
  if (idx === -1) return false;
  store.screens.splice(idx, 1);
  store.schedules = store.schedules.filter((sc) => sc.screenId !== screenId);
  saveLocalStore(store);
  return true;
}

export async function renamePlaylist(
  playlistId: string,
  name: string,
  description?: string | null
): Promise<Playlist> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error('Tên Playlist không được để trống.');
  const now = new Date().toISOString();
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('playlists')
      .update({
        name: cleanName,
        description: description ?? null,
        updated_at: now,
      })
      .eq('id', playlistId)
      .select()
      .single();
    if (error) throw error;
    const { data: rows } = await sb
      .from('playlist_items')
      .select('*')
      .eq('playlist_id', playlistId)
      .order('sort_order', { ascending: true });
    return {
      id: data.id,
      orgId: data.org_id,
      venueId: data.venue_id,
      name: data.name,
      description: data.description,
      items: (rows ?? []).map((r) => ({
        id: r.id,
        playlistId: r.playlist_id,
        mediaId: r.media_id,
        sortOrder: r.sort_order,
        durationSec: r.duration_sec,
      })),
      updatedAt: data.updated_at,
    };
  }

  const store = readLocalStore();
  const pl = store.playlists.find((p) => p.id === playlistId);
  if (!pl) throw new Error('Playlist not found');
  pl.name = cleanName;
  if (description !== undefined) pl.description = description;
  pl.updatedAt = now;
  saveLocalStore(store);
  return pl;
}

export async function deletePlaylist(playlistId: string): Promise<boolean> {
  const now = new Date().toISOString();
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: affected } = await sb
      .from('screens')
      .select('id, manifest_version')
      .eq('default_playlist_id', playlistId);
    for (const s of affected ?? []) {
      await sb
        .from('screens')
        .update({
          default_playlist_id: null,
          manifest_version: (s.manifest_version ?? 1) + 1,
          updated_at: now,
        })
        .eq('id', s.id);
    }
    await sb.from('screen_schedules').delete().eq('playlist_id', playlistId);
    const { error } = await sb.from('playlists').delete().eq('id', playlistId);
    if (error) throw error;
    return true;
  }

  const store = readLocalStore();
  const idx = store.playlists.findIndex((p) => p.id === playlistId);
  if (idx === -1) return false;
  store.playlists.splice(idx, 1);
  store.schedules = store.schedules.filter((sc) => sc.playlistId !== playlistId);
  for (const scr of store.screens) {
    if (scr.defaultPlaylistId === playlistId) {
      scr.defaultPlaylistId = null;
      scr.manifestVersion += 1;
      scr.updatedAt = now;
    }
  }
  saveLocalStore(store);
  return true;
}

export async function updateVenue(
  venueId: string,
  patch: {
    name?: string;
    timezone?: string;
    address?: string | null;
    phone?: string | null;
    logoUrl?: string | null;
    billingStatus?: VenueBillingStatus;
    planTier?: VenuePlanTier;
    monthlyPriceCad?: number;
    maxScreens?: number;
    billingPeriodEnd?: string | null;
    stripeCustomerId?: string | null;
    stripeSubscriptionId?: string | null;
    suspendedReason?: string | null;
  }
): Promise<Venue> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: cur } = await sb.from('venues').select('*').eq('id', venueId).single();
    if (!cur) throw new Error('Venue not found');
    const extendedUpdate: Record<string, unknown> = {
      name: patch.name !== undefined ? patch.name.trim() : cur.name,
      timezone: patch.timezone ?? cur.timezone,
      address: patch.address !== undefined ? patch.address : cur.address,
      phone: patch.phone !== undefined ? patch.phone : cur.phone,
    };
    if (patch.logoUrl !== undefined) extendedUpdate.logo_url = patch.logoUrl;
    if (patch.billingStatus !== undefined) extendedUpdate.billing_status = patch.billingStatus;
    if (patch.planTier !== undefined) extendedUpdate.plan_tier = patch.planTier;
    if (patch.monthlyPriceCad !== undefined) extendedUpdate.monthly_price_cad = patch.monthlyPriceCad;
    if (patch.maxScreens !== undefined) extendedUpdate.max_screens = patch.maxScreens;
    if (patch.billingPeriodEnd !== undefined) extendedUpdate.billing_period_end = patch.billingPeriodEnd;
    if (patch.stripeCustomerId !== undefined) extendedUpdate.stripe_customer_id = patch.stripeCustomerId;
    if (patch.stripeSubscriptionId !== undefined) {
      extendedUpdate.stripe_subscription_id = patch.stripeSubscriptionId;
    }
    if (patch.suspendedReason !== undefined) extendedUpdate.suspended_reason = patch.suspendedReason;

    const { data, error } = await sb
      .from('venues')
      .update(extendedUpdate)
      .eq('id', venueId)
      .select()
      .single();
    if (error) throw error;
    return {
      id: data.id,
      orgId: data.org_id,
      name: data.name,
      timezone: data.timezone,
      address: data.address,
      phone: data.phone,
      logoUrl: data.logo_url ?? null,
      billingStatus: (data.billing_status as VenueBillingStatus | undefined) ?? 'active',
      planTier: (data.plan_tier as VenuePlanTier | undefined) ?? 'pro',
      monthlyPriceCad: typeof data.monthly_price_cad === 'number' ? data.monthly_price_cad : 89,
      maxScreens: typeof data.max_screens === 'number' ? data.max_screens : 3,
      billingPeriodEnd: data.billing_period_end ?? null,
      stripeCustomerId: data.stripe_customer_id ?? null,
      stripeSubscriptionId: data.stripe_subscription_id ?? null,
      suspendedReason: data.suspended_reason ?? null,
      createdAt: data.created_at,
    };
  }

  const store = readLocalStore();
  const v = store.venues.find((x) => x.id === venueId);
  if (!v) throw new Error('Venue not found');
  if (patch.name !== undefined) v.name = patch.name.trim();
  if (patch.timezone !== undefined) v.timezone = patch.timezone;
  if (patch.address !== undefined) v.address = patch.address;
  if (patch.phone !== undefined) v.phone = patch.phone;
  if (patch.logoUrl !== undefined) v.logoUrl = patch.logoUrl;
  if (patch.billingStatus !== undefined) v.billingStatus = patch.billingStatus;
  if (patch.planTier !== undefined) v.planTier = patch.planTier;
  if (patch.monthlyPriceCad !== undefined) v.monthlyPriceCad = patch.monthlyPriceCad;
  if (patch.maxScreens !== undefined) v.maxScreens = patch.maxScreens;
  if (patch.billingPeriodEnd !== undefined) v.billingPeriodEnd = patch.billingPeriodEnd;
  if (patch.stripeCustomerId !== undefined) v.stripeCustomerId = patch.stripeCustomerId;
  if (patch.stripeSubscriptionId !== undefined) v.stripeSubscriptionId = patch.stripeSubscriptionId;
  if (patch.suspendedReason !== undefined) v.suspendedReason = patch.suspendedReason;
  saveLocalStore(store);
  return v;
}

export async function deleteVenue(venueId: string): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { count } = await sb
      .from('screens')
      .select('id', { count: 'exact', head: true })
      .eq('venue_id', venueId)
      .eq('status', 'paired');
    if ((count ?? 0) > 0) {
      throw new Error('VENUE_HAS_SCREENS: Quán vẫn còn TV đang hoạt động. Vui lòng chuyển hoặc xóa TV trước.');
    }
    const { error } = await sb.from('venues').delete().eq('id', venueId);
    if (error) throw error;
    return true;
  }

  const store = readLocalStore();
  const hasScreens = store.screens.some((s) => s.venueId === venueId && s.status === 'paired');
  if (hasScreens) {
    throw new Error('VENUE_HAS_SCREENS: Quán vẫn còn TV đang hoạt động. Vui lòng chuyển hoặc xóa TV trước.');
  }
  const idx = store.venues.findIndex((v) => v.id === venueId);
  if (idx === -1) return false;
  store.venues.splice(idx, 1);
  saveLocalStore(store);
  return true;
}

export async function findScreenIdByDeviceToken(plainDeviceToken: string): Promise<string | null> {
  const ctx = await findScreenScreenshotContextByDeviceToken(plainDeviceToken);
  return ctx?.screenId ?? null;
}

export async function findScreenScreenshotContextByDeviceToken(
  plainDeviceToken: string
): Promise<{ screenId: string; previousScreenshotUrl: string | null } | null> {
  const tokenHash = hashToken(plainDeviceToken);
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data } = await sb
      .from('screens')
      .select('id, last_screenshot_url')
      .eq('device_token_hash', tokenHash)
      .eq('status', 'paired')
      .maybeSingle();
    if (!data) return null;
    return {
      screenId: data.id,
      previousScreenshotUrl: (data.last_screenshot_url as string | null) ?? null,
    };
  }
  const store = readLocalStore();
  const scr = store.screens.find((s) => s.deviceTokenHash === tokenHash && s.status === 'paired');
  if (!scr) return null;
  return {
    screenId: scr.id,
    previousScreenshotUrl: scr.lastScreenshotUrl ?? null,
  };
}

export async function recordDeviceScreenshot(
  plainDeviceToken: string,
  screenshotUrl: string
): Promise<boolean> {
  const tokenHash = hashToken(plainDeviceToken);
  const now = new Date().toISOString();
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: scr } = await sb
      .from('screens')
      .select('id')
      .eq('device_token_hash', tokenHash)
      .maybeSingle();
    if (!scr) return false;
    await sb
      .from('screens')
      .update({
        last_screenshot_url: screenshotUrl,
        last_screenshot_at: now,
        screenshot_requested_at: null,
        last_seen_at: now,
      })
      .eq('id', scr.id);
    return true;
  }

  const store = readLocalStore();
  const scr = store.screens.find((s) => s.deviceTokenHash === tokenHash);
  if (!scr) return false;
  scr.lastScreenshotUrl = screenshotUrl;
  scr.lastScreenshotAt = now;
  scr.screenshotRequestedAt = null;
  scr.lastSeenAt = now;
  saveLocalStore(store);
  return true;
}

export async function getAlertSettings(): Promise<AlertSettings> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data } = await sb
      .from('organizations')
      .select('offline_alert_threshold_min, alert_telegram_bot_token, alert_telegram_chat_id, alert_webhook_url')
      .eq('id', DEFAULT_ORG_ID)
      .maybeSingle();
    return {
      offlineThresholdMin: data?.offline_alert_threshold_min ?? 15,
      telegramBotToken: data?.alert_telegram_bot_token ?? null,
      telegramChatId: data?.alert_telegram_chat_id ?? null,
      webhookUrl: data?.alert_webhook_url ?? null,
    };
  }
  const store = readLocalStore();
  const org = store.organizations[0];
  return (
    org?.alertSettings ?? {
      offlineThresholdMin: 15,
      telegramBotToken: null,
      telegramChatId: null,
      webhookUrl: null,
    }
  );
}

export async function updateAlertSettings(patch: Partial<AlertSettings>): Promise<AlertSettings> {
  const current = await getAlertSettings();
  const next: AlertSettings = {
    offlineThresholdMin: Math.max(
      3,
      Math.min(240, Math.round(patch.offlineThresholdMin ?? current.offlineThresholdMin ?? 15))
    ),
    telegramBotToken:
      patch.telegramBotToken !== undefined
        ? patch.telegramBotToken?.trim() || null
        : current.telegramBotToken ?? null,
    telegramChatId:
      patch.telegramChatId !== undefined
        ? patch.telegramChatId?.trim() || null
        : current.telegramChatId ?? null,
    webhookUrl:
      patch.webhookUrl !== undefined
        ? patch.webhookUrl?.trim() || null
        : current.webhookUrl ?? null,
  };

  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb
      .from('organizations')
      .update({
        offline_alert_threshold_min: next.offlineThresholdMin,
        alert_telegram_bot_token: next.telegramBotToken,
        alert_telegram_chat_id: next.telegramChatId,
        alert_webhook_url: next.webhookUrl,
      })
      .eq('id', DEFAULT_ORG_ID);
    if (error) throw error;
    return next;
  }

  const store = readLocalStore();
  if (store.organizations[0]) {
    store.organizations[0].alertSettings = next;
    saveLocalStore(store);
  }
  return next;
}

/**
 * Evaluates which paired TVs are currently offline BEYOND the threshold
 * specifically during their configured Active Hours (ignores intentional Blackout Sleep).
 */
export async function evaluateOfflineAlerts(now: Date = new Date()): Promise<OfflineAlertItem[]> {
  const [state, settings] = await Promise.all([getDashboardState(), getAlertSettings()]);
  const thresholdMs = settings.offlineThresholdMin * 60 * 1000;
  const alerts: OfflineAlertItem[] = [];

  for (const scr of state.screens) {
    if (scr.status !== 'paired') continue;
    const venue = state.venues.find((v) => v.id === scr.venueId);
    const tz = venue?.timezone ?? 'America/Toronto';

    // Only alert when the TV SHOULD be awake & serving customers
    const shouldBeAwake = isWithinActiveHours({
      activeHours: scr.activeHours,
      timezone: tz,
      now,
    });
    if (!shouldBeAwake) continue;

    if (!scr.lastSeenAt) {
      alerts.push({
        screenId: scr.id,
        screenName: scr.name,
        venueName: venue?.name ?? 'TYM Screen',
        minutesOffline: settings.offlineThresholdMin,
        lastSeenAt: null,
      });
      continue;
    }

    const elapsedMs = now.getTime() - new Date(scr.lastSeenAt).getTime();
    if (elapsedMs >= thresholdMs) {
      alerts.push({
        screenId: scr.id,
        screenName: scr.name,
        venueName: venue?.name ?? 'TYM Screen',
        minutesOffline: Math.floor(elapsedMs / 60000),
        lastSeenAt: scr.lastSeenAt,
      });
    }
  }
  return alerts;
}

// ============================================================================
// SPRINT 3: BULK FLEET ACTIONS BY TAG
// ============================================================================
export async function bulkUpdateScreensByTag(params: {
  tag: string;
  defaultPlaylistId?: string | null;
  flashNotice?: FlashNoticeConfig | null;
  pixelShiftEnabled?: boolean;
  requestRestart?: boolean;
}): Promise<number> {
  const cleanTag = params.tag.trim().toLowerCase().replace(/^#/, '');
  const state = await getDashboardState();
  const targets = state.screens.filter((s) =>
    cleanTag === '__all__' ? true : (s.tags ?? []).includes(cleanTag)
  );
  for (const scr of targets) {
    await updateScreenSettings(scr.id, {
      defaultPlaylistId: params.defaultPlaylistId,
      flashNotice: params.flashNotice,
      pixelShiftEnabled: params.pixelShiftEnabled,
      requestRestart: params.requestRestart,
    });
  }
  return targets.length;
}

// ============================================================================
// SPRINT 4: MULTI-USER CLIENT PORTAL RBAC, PROOF OF PLAY & CUSTOM DOMAIN
// ============================================================================
export async function listStudioUsers(): Promise<StudioUser[]> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('studio_users')
      .select('id, org_id, venue_id, email, display_name, role, active, created_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map((u) => ({
      id: u.id,
      orgId: u.org_id,
      venueId: u.venue_id,
      email: u.email,
      displayName: u.display_name,
      role: u.role as StudioUserRole,
      active: u.active,
      createdAt: u.created_at,
    }));
  }

  const store = readLocalStore();
  return (store.studioUsers ?? []).map((u) => ({
    id: u.id,
    orgId: u.orgId,
    venueId: u.venueId ?? null,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
  }));
}

export async function createStudioUser(input: {
  email: string;
  displayName: string;
  password: string;
  role: StudioUserRole;
  venueId?: string | null;
}): Promise<StudioUser> {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();
  if (!email.includes('@')) throw new Error('Email không hợp lệ.');
  if (!displayName) throw new Error('Tên người dùng không được để trống.');
  if (input.password.length < 6) throw new Error('Mật khẩu phải có ít nhất 6 ký tự.');
  if (input.role === 'venue_owner' && !input.venueId) {
    throw new Error('Tài khoản Chủ quán phải được gắn với một Quán cụ thể.');
  }

  const passwordHash = hashPassword(input.password);
  const now = new Date().toISOString();
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('studio_users')
      .insert({
        org_id: DEFAULT_ORG_ID,
        venue_id: input.role === 'venue_owner' ? input.venueId : null,
        email,
        display_name: displayName,
        role: input.role,
        password_hash: passwordHash,
        active: true,
      })
      .select('id, org_id, venue_id, email, display_name, role, active, created_at')
      .single();
    if (error) throw new Error(error.message.includes('unique') ? 'Email này đã tồn tại.' : error.message);
    return {
      id: data.id,
      orgId: data.org_id,
      venueId: data.venue_id,
      email: data.email,
      displayName: data.display_name,
      role: data.role as StudioUserRole,
      active: data.active,
      createdAt: data.created_at,
    };
  }

  const store = readLocalStore();
  store.studioUsers = store.studioUsers ?? [];
  if (store.studioUsers.some((u) => u.email.toLowerCase() === email)) {
    throw new Error('Email này đã tồn tại.');
  }
  const user: StudioUser & { passwordHash: string } = {
    id: crypto.randomUUID(),
    orgId: DEFAULT_ORG_ID,
    venueId: input.role === 'venue_owner' ? (input.venueId ?? null) : null,
    email,
    displayName,
    role: input.role,
    active: true,
    passwordHash,
    createdAt: now,
  };
  store.studioUsers.unshift(user);
  saveLocalStore(store);
  return {
    id: user.id,
    orgId: user.orgId,
    venueId: user.venueId,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
  };
}

export async function authenticateStudioUser(
  emailInput: string,
  password: string
): Promise<StudioSession | null> {
  const email = emailInput.trim().toLowerCase();
  if (!email || !password) return null;

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data } = await sb
      .from('studio_users')
      .select('*')
      .eq('email', email)
      .eq('active', true)
      .maybeSingle();
    if (!data || !verifyPassword(password, data.password_hash)) return null;
    return {
      role: data.role as StudioUserRole,
      userId: data.id,
      email: data.email,
      displayName: data.display_name,
      venueId: data.venue_id ?? null,
    };
  }

  const store = readLocalStore();
  const u = (store.studioUsers ?? []).find(
    (x) => x.email.toLowerCase() === email && x.active
  );
  if (!u || !verifyPassword(password, u.passwordHash)) return null;
  return {
    role: u.role,
    userId: u.id,
    email: u.email,
    displayName: u.displayName,
    venueId: u.venueId ?? null,
  };
}

export async function deleteStudioUser(userId: string): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from('studio_users').delete().eq('id', userId);
    if (error) throw error;
    return true;
  }
  const store = readLocalStore();
  store.studioUsers = store.studioUsers ?? [];
  const idx = store.studioUsers.findIndex((u) => u.id === userId);
  if (idx === -1) return false;
  store.studioUsers.splice(idx, 1);
  saveLocalStore(store);
  return true;
}

export async function getCustomDomain(): Promise<string | null> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data } = await sb
      .from('organizations')
      .select('custom_domain')
      .eq('id', DEFAULT_ORG_ID)
      .maybeSingle();
    return data?.custom_domain ?? null;
  }
  const store = readLocalStore();
  return store.organizations[0]?.customDomain ?? null;
}

export async function updateCustomDomain(domain: string | null): Promise<string | null> {
  const clean = domain
    ? domain
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\/.*$/, '') || null
    : null;
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb
      .from('organizations')
      .update({ custom_domain: clean })
      .eq('id', DEFAULT_ORG_ID);
    if (error) throw error;
    return clean;
  }
  const store = readLocalStore();
  if (store.organizations[0]) {
    store.organizations[0].customDomain = clean;
    saveLocalStore(store);
  }
  return clean;
}

export async function getProofOfPlayReport(params: {
  days?: number;
  venueId?: string | null;
}): Promise<ProofOfPlayReport> {
  const days = Math.max(1, Math.min(90, Math.round(params.days ?? 30)));
  const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const state = await getDashboardState();
  const scopedScreens = params.venueId
    ? state.screens.filter((s) => s.venueId === params.venueId)
    : state.screens;
  const screenIdSet = new Set(scopedScreens.map((s) => s.id));

  let rows: { screen_id: string; playing_title: string | null; created_at: string }[] = [];
  const sb = getSupabaseAdmin();
  if (sb) {
    const screenIds = Array.from(screenIdSet);
    if (screenIds.length > 0) {
      const pageSize = 1000;
      for (let offset = 0; offset < 50000; offset += pageSize) {
        const { data } = await sb
          .from('device_heartbeats')
          .select('screen_id, playing_title, created_at')
          .in('screen_id', screenIds)
          .gte('created_at', sinceIso)
          .order('created_at', { ascending: false })
          .range(offset, offset + pageSize - 1);
        const batch = (data ?? []) as {
          screen_id: string;
          playing_title: string | null;
          created_at: string;
        }[];
        rows.push(...batch);
        if (batch.length < pageSize) break;
      }
    }
  } else {
    const store = readLocalStore();
    rows = (store.heartbeats ?? [])
      .filter((h) => screenIdSet.has(h.screenId) && h.createdAt >= sinceIso)
      .map((h) => ({
        screen_id: h.screenId,
        playing_title: h.playingTitle,
        created_at: h.createdAt,
      }));
  }

  const byScreen = new Map<string, { total: number; active: number; blackout: number }>();
  const byClip = new Map<string, number>();

  for (const r of rows) {
    const st = byScreen.get(r.screen_id) ?? { total: 0, active: 0, blackout: 0 };
    st.total += 1;
    const title = (r.playing_title ?? '').trim();
    const isBlackout = title.includes('Ngủ màn hình đen') || title.toLowerCase().includes('blackout');
    if (isBlackout) {
      st.blackout += 1;
    } else if (title) {
      st.active += 1;
      byClip.set(title, (byClip.get(title) ?? 0) + 1);
    }
    byScreen.set(r.screen_id, st);
  }

  const screens: ProofOfPlayScreenSummary[] = scopedScreens.map((s) => {
    const stats = byScreen.get(s.id) ?? { total: 0, active: 0, blackout: 0 };
    const venue = state.venues.find((v) => v.id === s.venueId);
    return {
      screenId: s.id,
      screenName: s.name,
      venueName: venue?.name ?? 'TYM Screen',
      totalHeartbeats: stats.total,
      activePlaybackHeartbeats: stats.active,
      blackoutHeartbeats: stats.blackout,
      estimatedOnlineHours: Number((stats.total / 60).toFixed(2)),
      estimatedPlaybackHours: Number((stats.active / 60).toFixed(2)),
      lastSeenAt: s.lastSeenAt ?? null,
    };
  });

  const totalActive = screens.reduce((acc, s) => acc + s.activePlaybackHeartbeats, 0);
  const totalOnline = screens.reduce((acc, s) => acc + s.totalHeartbeats, 0);
  const totalBlackout = screens.reduce((acc, s) => acc + s.blackoutHeartbeats, 0);

  const clips: ProofOfPlayClipSummary[] = Array.from(byClip.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([title, activeMinutes]) => ({
      title,
      activeMinutes,
      estimatedHours: Number((activeMinutes / 60).toFixed(2)),
      sharePct: totalActive > 0 ? Math.round((activeMinutes / totalActive) * 100) : 0,
    }));

  // Aggregate QR Scan ROI events (gracefully returns 0 if migration 009 not applied yet)
  let qrRows: { screen_id: string; scanned_at: string }[] = [];
  if (sb) {
    const screenIds = Array.from(screenIdSet);
    if (screenIds.length > 0) {
      const { data, error } = await sb
        .from('qr_scan_events')
        .select('screen_id, scanned_at')
        .in('screen_id', screenIds)
        .gte('scanned_at', sinceIso)
        .order('scanned_at', { ascending: false })
        .limit(10000);
      if (!error && data) {
        qrRows = data as { screen_id: string; scanned_at: string }[];
      }
    }
  } else {
    const store = readLocalStore();
    qrRows = (store.qrScans ?? [])
      .filter((q) => screenIdSet.has(q.screenId) && q.scannedAt >= sinceIso)
      .map((q) => ({ screen_id: q.screenId, scanned_at: q.scannedAt }));
  }

  const qrByScreenMap = new Map<string, { scans: number; lastScannedAt: string | null }>();
  const qrByDayMap = new Map<string, number>();
  for (const q of qrRows) {
    const cur = qrByScreenMap.get(q.screen_id) ?? { scans: 0, lastScannedAt: null };
    cur.scans += 1;
    if (!cur.lastScannedAt || q.scanned_at > cur.lastScannedAt) {
      cur.lastScannedAt = q.scanned_at;
    }
    qrByScreenMap.set(q.screen_id, cur);
    const dayKey = q.scanned_at.slice(0, 10);
    qrByDayMap.set(dayKey, (qrByDayMap.get(dayKey) ?? 0) + 1);
  }

  const qrScansByScreen: QrScanScreenSummary[] = scopedScreens.map((s) => {
    const info = qrByScreenMap.get(s.id) ?? { scans: 0, lastScannedAt: null };
    const venue = state.venues.find((v) => v.id === s.venueId);
    return {
      screenId: s.id,
      screenName: s.name,
      venueName: venue?.name ?? 'TYM Screen',
      scans: info.scans,
      lastScannedAt: info.lastScannedAt,
    };
  });

  const dailyQrScans: QrScanDailyPoint[] = Array.from(qrByDayMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, scans]) => ({ date, scans }));

  return {
    days,
    generatedAt: new Date().toISOString(),
    totalOnlineHours: Number((totalOnline / 60).toFixed(2)),
    totalPlaybackHours: Number((totalActive / 60).toFixed(2)),
    totalBlackoutHours: Number((totalBlackout / 60).toFixed(2)),
    totalQrScans: qrRows.length,
    screens,
    clips,
    qrScansByScreen,
    dailyQrScans,
  };
}

// ============================================================================
// SPRINT 5 & 6: ALERT DEDUP / RECOVERY SWEEP & AI VISION AUDIT PERSISTENCE
// ============================================================================
export async function runOfflineAlertSweep(now: Date = new Date()): Promise<{
  newlyOffline: OfflineAlertItem[];
  recovered: { screenId: string; screenName: string; venueName: string }[];
  allActiveOffline: OfflineAlertItem[];
}> {
  const [state, settings] = await Promise.all([getDashboardState(), getAlertSettings()]);
  const thresholdMs = settings.offlineThresholdMin * 60 * 1000;
  const nowIso = now.toISOString();

  const newlyOffline: OfflineAlertItem[] = [];
  const recovered: { screenId: string; screenName: string; venueName: string }[] = [];
  const allActiveOffline: OfflineAlertItem[] = [];

  const sb = getSupabaseAdmin();
  const localStore = sb ? null : readLocalStore();
  let localDirty = false;

  for (const scr of state.screens) {
    if (scr.status !== 'paired') continue;
    const venue = state.venues.find((v) => v.id === scr.venueId);
    const tz = venue?.timezone ?? 'America/Toronto';
    const venueName = venue?.name ?? 'TYM Screen';

    const shouldBeAwake = isWithinActiveHours({
      activeHours: scr.activeHours,
      timezone: tz,
      now,
    });

    const elapsedMs = scr.lastSeenAt
      ? now.getTime() - new Date(scr.lastSeenAt).getTime()
      : thresholdMs;
    const isOffline = shouldBeAwake && elapsedMs >= thresholdMs;

    if (isOffline) {
      const item: OfflineAlertItem = {
        screenId: scr.id,
        screenName: scr.name,
        venueName,
        minutesOffline: Math.floor(elapsedMs / 60000),
        lastSeenAt: scr.lastSeenAt ?? null,
      };
      allActiveOffline.push(item);

      // Deduplicate: alert only once per outage incident
      if (!scr.offlineAlertSentAt) {
        newlyOffline.push(item);
        if (sb) {
          await sb
            .from('screens')
            .update({ offline_alert_sent_at: nowIso })
            .eq('id', scr.id);
        } else if (localStore) {
          const target = localStore.screens.find((x) => x.id === scr.id);
          if (target) {
            target.offlineAlertSentAt = nowIso;
            localDirty = true;
          }
        }
      }
    } else if (scr.offlineAlertSentAt && scr.lastSeenAt && elapsedMs < thresholdMs) {
      // TV came back online -> send 1 recovery ping & clear lock
      recovered.push({ screenId: scr.id, screenName: scr.name, venueName });
      if (sb) {
        await sb
          .from('screens')
          .update({ offline_alert_sent_at: null })
          .eq('id', scr.id);
      } else if (localStore) {
        const target = localStore.screens.find((x) => x.id === scr.id);
        if (target) {
          target.offlineAlertSentAt = null;
          localDirty = true;
        }
      }
    }
  }

  if (localDirty && localStore) {
    saveLocalStore(localStore);
  }

  return { newlyOffline, recovered, allActiveOffline };
}

export async function saveScreenVisionAudit(
  screenId: string,
  audit: VisionAuditResult
): Promise<VisionAuditResult> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb
      .from('screens')
      .update({ last_vision_audit: audit })
      .eq('id', screenId);
    if (error) throw error;
    return audit;
  }

  const store = readLocalStore();
  const scr = store.screens.find((s) => s.id === screenId);
  if (scr) {
    scr.lastVisionAudit = audit;
    saveLocalStore(store);
  }
  return audit;
}

// ============================================================================
// FOUNDER PHASE 1 -> 2: PASSWORD SELF-SERVICE, QR TRACKING, AUDIT LOG, BILLING & LEADS
// ============================================================================

export async function changeStudioUserPassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  if (params.newPassword.length < 8) {
    throw new Error('Mật khẩu mới phải có ít nhất 8 ký tự.');
  }
  const newHash = hashPassword(params.newPassword);
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('studio_users')
      .select('id, password_hash')
      .eq('id', params.userId)
      .eq('active', true)
      .maybeSingle();
    if (error || !data) throw new Error('Không tìm thấy tài khoản.');
    if (!verifyPassword(params.currentPassword, data.password_hash)) {
      throw new Error('Mật khẩu hiện tại không đúng.');
    }
    const { error: upErr } = await sb
      .from('studio_users')
      .update({ password_hash: newHash })
      .eq('id', params.userId);
    if (upErr) throw upErr;
    return;
  }

  const store = readLocalStore();
  const u = (store.studioUsers ?? []).find((x) => x.id === params.userId && x.active);
  if (!u) throw new Error('Không tìm thấy tài khoản.');
  if (!verifyPassword(params.currentPassword, u.passwordHash)) {
    throw new Error('Mật khẩu hiện tại không đúng.');
  }
  u.passwordHash = newHash;
  saveLocalStore(store);
}

export async function isVenueSuspended(venueId: string | null | undefined): Promise<boolean> {
  if (!venueId) return false;
  const state = await getDashboardState();
  const v = state.venues.find((x) => x.id === venueId);
  return v?.billingStatus === 'suspended';
}

export async function resolveAndRecordQrScan(params: {
  screenId: string;
  userAgent?: string | null;
  country?: string | null;
}): Promise<{ targetUrl: string; screenName: string } | null> {
  const sb = getSupabaseAdmin();
  let screen: {
    id: string;
    orgId: string | null;
    venueId: string | null;
    name: string;
    overlayConfig: OverlayConfig | null;
  } | null = null;

  if (sb) {
    const { data } = await sb
      .from('screens')
      .select('id, org_id, venue_id, name, overlay_config')
      .eq('id', params.screenId)
      .maybeSingle();
    if (data) {
      screen = {
        id: data.id,
        orgId: data.org_id,
        venueId: data.venue_id,
        name: data.name,
        overlayConfig: (data.overlay_config as OverlayConfig | null) ?? null,
      };
    }
  } else {
    const store = readLocalStore();
    const s = store.screens.find((x) => x.id === params.screenId);
    if (s) {
      screen = {
        id: s.id,
        orgId: s.orgId ?? DEFAULT_ORG_ID,
        venueId: s.venueId ?? null,
        name: s.name,
        overlayConfig: s.overlayConfig ?? null,
      };
    }
  }

  if (!screen) return null;
  const rawTarget = screen.overlayConfig?.qrUrl?.trim();
  if (!rawTarget || !isSafeExternalUrl(rawTarget)) return null;

  // Record scan non-fatally so customer redirect is ALWAYS instant and reliable
  try {
    if (sb) {
      await sb.from('qr_scan_events').insert({
        org_id: screen.orgId ?? DEFAULT_ORG_ID,
        venue_id: screen.venueId,
        screen_id: screen.id,
        target_url: rawTarget,
        user_agent: params.userAgent?.slice(0, 240) ?? null,
        country: params.country?.slice(0, 8) ?? null,
      });
    } else {
      const store = readLocalStore();
      store.qrScans = store.qrScans ?? [];
      store.qrScans.unshift({
        id: crypto.randomUUID(),
        venueId: screen.venueId,
        screenId: screen.id,
        targetUrl: rawTarget,
        userAgent: params.userAgent?.slice(0, 240) ?? null,
        scannedAt: new Date().toISOString(),
      });
      if (store.qrScans.length > 5000) store.qrScans.length = 5000;
      saveLocalStore(store);
    }
  } catch {
    // Ignore logging errors (e.g. before migration 009 is applied)
  }

  return { targetUrl: rawTarget, screenName: screen.name };
}

export async function recordAuditLog(entry: {
  session: StudioSession;
  venueId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetName?: string | null;
  summary: string;
}): Promise<void> {
  const effectiveVenueId = entry.venueId ?? entry.session.venueId ?? null;
  const now = new Date().toISOString();
  try {
    const sb = getSupabaseAdmin();
    if (sb) {
      await sb.from('audit_logs').insert({
        org_id: DEFAULT_ORG_ID,
        venue_id: effectiveVenueId,
        actor_email: entry.session.email,
        actor_role: entry.session.role,
        action: entry.action,
        target_type: entry.targetType,
        target_id: entry.targetId ?? null,
        target_name: entry.targetName ?? null,
        summary: entry.summary.slice(0, 300),
      });
      return;
    }

    const store = readLocalStore();
    store.auditLogs = store.auditLogs ?? [];
    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      orgId: DEFAULT_ORG_ID,
      venueId: effectiveVenueId,
      actorEmail: entry.session.email,
      actorRole: entry.session.role,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      targetName: entry.targetName ?? null,
      summary: entry.summary.slice(0, 300),
      createdAt: now,
    });
    if (store.auditLogs.length > 500) store.auditLogs.length = 500;
    saveLocalStore(store);
  } catch {
    // Never block primary mutation if audit_logs migration isn't applied yet
  }
}

export async function listAuditLogs(params: {
  venueId?: string | null;
  limit?: number;
}): Promise<AuditLogEntry[]> {
  const limit = Math.max(1, Math.min(200, params.limit ?? 50));
  const sb = getSupabaseAdmin();
  if (sb) {
    let query = sb
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (params.venueId) {
      query = query.eq('venue_id', params.venueId);
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map((row) => ({
      id: row.id,
      orgId: row.org_id,
      venueId: row.venue_id,
      actorEmail: row.actor_email,
      actorRole: row.actor_role,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      targetName: row.target_name,
      summary: row.summary,
      createdAt: row.created_at,
    }));
  }

  const store = readLocalStore();
  const list = store.auditLogs ?? [];
  const filtered = params.venueId ? list.filter((x) => x.venueId === params.venueId) : list;
  return filtered.slice(0, limit);
}

export async function createCommercialLead(input: {
  businessName: string;
  contactName: string;
  phoneOrEmail: string;
  screenCount?: number;
  planInterest?: string;
  notes?: string | null;
}): Promise<CommercialLead> {
  const clean = {
    businessName: input.businessName.trim().slice(0, 120),
    contactName: input.contactName.trim().slice(0, 100),
    phoneOrEmail: input.phoneOrEmail.trim().slice(0, 140),
    screenCount: Math.max(1, Math.min(200, Math.round(input.screenCount ?? 1))),
    planInterest: (input.planInterest || 'pro').slice(0, 40),
    notes: input.notes?.trim().slice(0, 600) || null,
  };
  const now = new Date().toISOString();
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('commercial_leads')
      .insert({
        business_name: clean.businessName,
        contact_name: clean.contactName,
        phone_or_email: clean.phoneOrEmail,
        screen_count: clean.screenCount,
        plan_interest: clean.planInterest,
        notes: clean.notes,
        status: 'new',
      })
      .select()
      .single();
    if (!error && data) {
      return {
        id: data.id,
        businessName: data.business_name,
        contactName: data.contact_name,
        phoneOrEmail: data.phone_or_email,
        screenCount: data.screen_count,
        planInterest: data.plan_interest,
        notes: data.notes,
        status: data.status,
        createdAt: data.created_at,
      };
    }
  }

  // Fallback to local store (or transient lead object if Supabase table not yet migrated)
  const lead: CommercialLead = {
    id: crypto.randomUUID(),
    ...clean,
    status: 'new',
    createdAt: now,
  };
  if (!sb) {
    const store = readLocalStore();
    store.commercialLeads = store.commercialLeads ?? [];
    store.commercialLeads.unshift(lead);
    saveLocalStore(store);
  }
  return lead;
}

export async function listCommercialLeads(limit = 50): Promise<CommercialLead[]> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('commercial_leads')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data.map((row) => ({
      id: row.id,
      businessName: row.business_name,
      contactName: row.contact_name,
      phoneOrEmail: row.phone_or_email,
      screenCount: row.screen_count,
      planInterest: row.plan_interest,
      notes: row.notes,
      status: row.status,
      createdAt: row.created_at,
    }));
  }
  const store = readLocalStore();
  return (store.commercialLeads ?? []).slice(0, limit);
}

export async function updateVenueByStripeIdentifier(params: {
  venueId?: string | null;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  billingStatus: VenueBillingStatus;
  billingPeriodEnd?: string | null;
  suspendedReason?: string | null;
}): Promise<Venue | null> {
  const state = await getDashboardState();
  const match = state.venues.find(
    (v) =>
      (params.venueId && v.id === params.venueId) ||
      (params.stripeSubscriptionId && v.stripeSubscriptionId === params.stripeSubscriptionId) ||
      (params.stripeCustomerId && v.stripeCustomerId === params.stripeCustomerId)
  );
  if (!match) return null;
  return updateVenue(match.id, {
    billingStatus: params.billingStatus,
    billingPeriodEnd: params.billingPeriodEnd ?? match.billingPeriodEnd ?? null,
    stripeCustomerId: params.stripeCustomerId ?? match.stripeCustomerId ?? null,
    stripeSubscriptionId: params.stripeSubscriptionId ?? match.stripeSubscriptionId ?? null,
    suspendedReason:
      params.billingStatus === 'suspended'
        ? params.suspendedReason ?? 'Thanh toán gói dịch vụ quá hạn (Stripe).'
        : null,
  });
}
