export type OrientationDeg = 0 | 90 | 180 | 270;
export type ScaleMode = 'fit' | 'fill';
export type MediaType = 'video' | 'image';
export type ScreenStatus = 'pending' | 'paired' | 'disabled';
export type StudioUserRole = 'admin' | 'venue_owner';
export type VenueBillingStatus = 'trial' | 'active' | 'past_due' | 'suspended';
export type VenuePlanTier = 'starter' | 'pro' | 'agency';

export interface StudioUser {
  id: string;
  orgId: string;
  venueId?: string | null;
  email: string;
  displayName: string;
  role: StudioUserRole;
  active: boolean;
  createdAt: string;
}

export interface StudioSession {
  role: StudioUserRole;
  userId: string;
  email: string;
  displayName: string;
  venueId: string | null;
  /** Server-enforced expiry timestamp (epoch ms) */
  exp?: number;
}

export interface ProofOfPlayScreenSummary {
  screenId: string;
  screenName: string;
  venueName: string;
  totalHeartbeats: number;
  activePlaybackHeartbeats: number;
  blackoutHeartbeats: number;
  estimatedOnlineHours: number;
  estimatedPlaybackHours: number;
  lastSeenAt: string | null;
}

export interface ProofOfPlayClipSummary {
  title: string;
  activeMinutes: number;
  estimatedHours: number;
  sharePct: number;
}

export interface QrScanScreenSummary {
  screenId: string;
  screenName: string;
  venueName: string;
  scans: number;
  lastScannedAt: string | null;
}

export interface QrScanDailyPoint {
  date: string; // YYYY-MM-DD
  scans: number;
}

export interface ProofOfPlayReport {
  days: number;
  generatedAt: string;
  totalOnlineHours: number;
  totalPlaybackHours: number;
  totalBlackoutHours: number;
  totalQrScans: number;
  screens: ProofOfPlayScreenSummary[];
  clips: ProofOfPlayClipSummary[];
  qrScansByScreen: QrScanScreenSummary[];
  dailyQrScans: QrScanDailyPoint[];
}

export interface AuditLogEntry {
  id: string;
  orgId?: string | null;
  venueId?: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetName?: string | null;
  summary: string;
  createdAt: string;
}

export interface CommercialLead {
  id: string;
  businessName: string;
  contactName: string;
  phoneOrEmail: string;
  screenCount: number;
  planInterest: string;
  notes?: string | null;
  status: string;
  createdAt: string;
}

export interface AlertSettings {
  offlineThresholdMin: number;
  telegramBotToken?: string | null;
  hasTelegramBotToken?: boolean;
  telegramChatId?: string | null;
  webhookUrl?: string | null;
}

export interface OfflineAlertItem {
  screenId: string;
  screenName: string;
  venueName: string;
  minutesOffline: number;
  lastSeenAt: string | null;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  brandLogoUrl?: string | null;
  primaryColor: string;
  customDomain?: string | null;
  alertSettings?: AlertSettings | null;
  createdAt: string;
}

export interface Venue {
  id: string;
  orgId: string;
  name: string;
  timezone: string;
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
  createdAt: string;
}

export interface MediaAsset {
  id: string;
  orgId: string;
  venueId?: string | null;
  title: string;
  mediaType: MediaType;
  mimeType: string;
  r2Key: string;
  publicUrl: string;
  sha256: string;
  fileSizeBytes: number;
  durationSec: number;
  width?: number | null;
  height?: number | null;
  createdAt: string;
}

export interface PlaylistItem {
  id: string;
  playlistId: string;
  mediaId: string;
  sortOrder: number;
  durationSec?: number | null;
}

export interface Playlist {
  id: string;
  orgId: string;
  venueId?: string | null;
  name: string;
  description?: string | null;
  items: PlaylistItem[];
  updatedAt: string;
}

export interface ScreenSchedule {
  id: string;
  screenId: string;
  playlistId: string;
  name: string;
  /** ISO-8601 weekdays: 1=Monday .. 7=Sunday */
  daysOfWeek: number[];
  /** 24-hour HH:mm string, e.g. "10:30" */
  startTime: string;
  /** 24-hour HH:mm string, e.g. "20:00" */
  endTime: string;
  /** Optional campaign start date YYYY-MM-DD (inclusive) */
  startDate?: string | null;
  /** Optional campaign expiry date YYYY-MM-DD (inclusive) */
  endDate?: string | null;
  priority: number;
  enabled: boolean;
}

export interface FlashNoticeConfig {
  enabled: boolean;
  title: string;
  message?: string | null;
  theme: 'gold' | 'urgent' | 'emerald';
  mode: 'banner' | 'fullscreen';
  expiresAt?: string | null;
}

export interface OverlayConfig {
  qrEnabled: boolean;
  qrUrl?: string | null;
  qrLabel?: string | null;
  qrPosition?: 'bottom-right' | 'bottom-left' | 'top-right';
  tickerEnabled: boolean;
  tickerText?: string | null;
}

export interface ActiveHoursWindow {
  /** ISO-8601 weekdays: 1=Monday .. 7=Sunday */
  daysOfWeek: number[];
  /** 24-hour HH:mm string, e.g. "10:25" */
  startTime: string;
  /** 24-hour HH:mm string, e.g. "20:05" */
  endTime: string;
}

export interface ActiveHoursConfig {
  enabled: boolean;
  windows: ActiveHoursWindow[];
}

export interface VisionAuditResult {
  status: 'healthy' | 'warning' | 'critical';
  summary: string;
  detectedIssues: string[];
  recommendedAction?: string | null;
  checkedAt: string;
  model: string;
  screenshotUrl?: string | null;
}

export interface Screen {
  id: string;
  orgId?: string | null;
  venueId?: string | null;
  name: string;
  deviceUuid: string;
  pairingCode?: string | null;
  pairingExpiresAt?: string | null;
  deviceTokenHash?: string | null;
  /** Plain token held temporarily ONLY until TV polls claim-status once */
  pendingPlainToken?: string | null;
  status: ScreenStatus;
  orientationDeg: OrientationDeg;
  scaleMode: ScaleMode;
  muted: boolean;
  volumePct: number;
  defaultPlaylistId?: string | null;
  activeHours?: ActiveHoursConfig | null;
  flashNotice?: FlashNoticeConfig | null;
  overlayConfig?: OverlayConfig | null;
  tags: string[];
  pixelShiftEnabled: boolean;
  dailyRestartHour?: number | null;
  restartRequestedAt?: string | null;
  manifestVersion: number;
  appVersion?: string | null;
  otaPromptAt?: string | null;
  otaReadyVersion?: string | null;
  screenshotRequestedAt?: string | null;
  lastScreenshotUrl?: string | null;
  lastScreenshotAt?: string | null;
  offlineAlertSentAt?: string | null;
  lastVisionAudit?: VisionAuditResult | null;
  lastSeenAt?: string | null;
  lastPlayingTitle?: string | null;
  freeStorageMb?: number | null;
  cacheFilesCount?: number | null;
  updatedAt: string;
}

export interface SyncManifestMedia {
  id: string;
  title: string;
  mediaType: MediaType;
  mimeType: string;
  url: string;
  sha256: string;
  fileSizeBytes: number;
  durationSec: number;
}

export interface SyncManifestPlaylist {
  id: string;
  name: string;
  items: {
    mediaId: string;
    durationSec: number;
    sortOrder: number;
  }[];
}

export interface AppUpdateInfo {
  versionName: string;
  versionCode: number;
  apkUrl: string;
  sha256?: string | null;
  fileSizeBytes?: number | null;
  releaseNotes?: string | null;
  promptRequestedAt?: string | null;
}

export interface DeviceSyncManifest {
  screenId: string;
  screenName: string;
  venueName: string;
  timezone: string;
  manifestVersion: number;
  orientationDeg: OrientationDeg;
  scaleMode: ScaleMode;
  muted: boolean;
  volumePct: number;
  defaultPlaylistId: string | null;
  activeHours?: ActiveHoursConfig | null;
  flashNotice?: FlashNoticeConfig | null;
  overlayConfig?: OverlayConfig | null;
  pixelShiftEnabled: boolean;
  dailyRestartHour?: number | null;
  restartRequestedAt?: string | null;
  screenshotRequestedAt?: string | null;
  appUpdate?: AppUpdateInfo | null;
  playlists: SyncManifestPlaylist[];
  schedules: {
    id: string;
    name: string;
    playlistId: string;
    daysOfWeek: number[];
    startTime: string;
    endTime: string;
    startDate?: string | null;
    endDate?: string | null;
    priority: number;
    enabled: boolean;
  }[];
  media: SyncManifestMedia[];
  serverTimeIso: string;
}

export interface HeartbeatPayload {
  playingMediaId?: string | null;
  playingTitle?: string | null;
  manifestVersion?: number;
  cacheFilesCount?: number;
  freeStorageMb?: number;
  isOfflineCacheReady?: boolean;
  appVersion?: string;
  otaReadyVersion?: string | null;
}

export interface LocalStoreData {
  organizations: Organization[];
  venues: Venue[];
  mediaAssets: MediaAsset[];
  playlists: Playlist[];
  screens: Screen[];
  schedules: ScreenSchedule[];
  studioUsers?: (StudioUser & { passwordHash: string })[];
  heartbeats?: {
    screenId: string;
    playingTitle: string | null;
    createdAt: string;
  }[];
  qrScans?: {
    id: string;
    venueId: string | null;
    screenId: string;
    targetUrl: string;
    userAgent: string | null;
    scannedAt: string;
  }[];
  auditLogs?: AuditLogEntry[];
  commercialLeads?: CommercialLead[];
}
