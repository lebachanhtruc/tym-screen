import crypto from 'crypto';
import type { AlertSettings } from './types';

export const ALLOWED_MEDIA_MIME_TYPES = new Set<string>([
  'video/mp4',
  'video/quicktime',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_MEDIA_EXTENSIONS = new Set<string>([
  'mp4',
  'mov',
  'jpg',
  'jpeg',
  'png',
  'webp',
]);

export function isAllowedMediaMimeType(mimeType: string | undefined | null): boolean {
  if (!mimeType) return false;
  const normalized = mimeType.split(';')[0].trim().toLowerCase();
  return ALLOWED_MEDIA_MIME_TYPES.has(normalized);
}

export function isAllowedMediaExtension(filenameOrKey: string | undefined | null): boolean {
  if (!filenameOrKey) return false;
  const cleaned = filenameOrKey.split('?')[0].split('#')[0].trim().toLowerCase();
  const dotIdx = cleaned.lastIndexOf('.');
  if (dotIdx === -1 || dotIdx === cleaned.length - 1) return false;
  const ext = cleaned.slice(dotIdx + 1).replace(/[^a-z0-9]/g, '');
  return ALLOWED_MEDIA_EXTENSIONS.has(ext);
}

/**
 * Validates actual file header magic bytes to prevent spoofed Content-Type payloads.
 */
export function detectImageMagicType(buf: Buffer): 'image/jpeg' | 'image/png' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  return null;
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return true;
  const octets = parts.map((p) => {
    if (!/^\d{1,3}$/.test(p)) return -1;
    // Reject leading zeros (octal ambiguity)
    if (p.length > 1 && p.startsWith('0')) return -1;
    return Number(p);
  });
  if (octets.some((n) => n < 0 || n > 255)) return true;

  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 192 && b === 0) return true; // 192.0.0.0/16 IETF/TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isBlockedHostname(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (!host) return true;

  // Reject local / cloud metadata hostnames
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain') ||
    host === 'metadata' ||
    host === 'metadata.google.internal' ||
    host === 'host.docker.internal'
  ) {
    return true;
  }

  // Reject IPv6 literals (loopback ::1, ULA fc00::/7, link-local fe80::/10, mapped ::ffff:...)
  if (host.includes(':')) {
    return true;
  }

  // Reject pure integer / hex / octal IPv4 obfuscation (e.g. 2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

  // Dotted IPv4 check (including partial numeric segments)
  if (/^[0-9.]+$/.test(host)) {
    return isPrivateOrReservedIpv4(host);
  }

  // Public domain must contain at least one dot and valid labels
  if (!host.includes('.')) return true;
  const labels = host.split('.');
  if (labels.some((l) => !l || l.length > 63 || !/^[a-z0-9-]+$/.test(l))) {
    return true;
  }
  return false;
}

/**
 * Strict SSRF guard for user-supplied Webhook URLs (Discord, Slack, Zapier, Make, n8n).
 * Enforces HTTPS-only, forbids credentials, and blocks private/loopback/metadata IPs & hosts.
 */
export function validateSafeWebhookUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Webhook URL không được để trống.' };
  }
  if (trimmed.length > 2048) {
    return { ok: false, error: 'Webhook URL quá dài (tối đa 2048 ký tự).' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Webhook URL không đúng định dạng.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Webhook URL bắt buộc phải dùng HTTPS (https://).' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Webhook URL không được chứa username/password nhúng trực tiếp.' };
  }

  if (isBlockedHostname(parsed.hostname)) {
    return {
      ok: false,
      error: 'Webhook URL không được trỏ về địa chỉ nội bộ, localhost hoặc private IP.',
    };
  }

  return { ok: true, url: parsed.toString() };
}

/**
 * Ensures Vision AI screenshot fetching only fetches from our own configured Cloudflare R2
 * public bucket (under /screenshots/) or the local pilot origin when R2 is unconfigured.
 */
export function isTrustedScreenshotUrl(rawUrl: string, requestOrigin?: string): boolean {
  if (!rawUrl) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  const r2PublicUrl = process.env.R2_PUBLIC_URL?.trim();
  if (r2PublicUrl) {
    try {
      const r2Origin = new URL(r2PublicUrl).origin;
      return (
        parsed.protocol === 'https:' &&
        parsed.origin === r2Origin &&
        parsed.pathname.startsWith('/screenshots/')
      );
    } catch {
      return false;
    }
  }

  // Local Pilot fallback (only when R2 is not configured)
  if (requestOrigin) {
    try {
      const localOrigin = new URL(requestOrigin).origin;
      return (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        parsed.origin === localOrigin &&
        parsed.pathname === '/api/media/local-file'
      );
    } catch {
      return false;
    }
  }

  return false;
}

export function extractR2KeyFromPublicUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const r2PublicUrl = process.env.R2_PUBLIC_URL?.trim();
  if (!r2PublicUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    const r2Parsed = new URL(r2PublicUrl);
    if (parsed.origin !== r2Parsed.origin) return null;
    const key = parsed.pathname.replace(/^\/+/, '');
    return key || null;
  } catch {
    return null;
  }
}

const SECRET_MASK_PREFIX = '••••';

export function maskSecret(secret?: string | null): string | null {
  const clean = secret?.trim();
  if (!clean) return null;
  if (clean.length <= 4) return `${SECRET_MASK_PREFIX}`;
  return `${SECRET_MASK_PREFIX}${clean.slice(-4)}`;
}

export function isMaskedSecret(val?: string | null): boolean {
  if (!val) return false;
  return val.trim().startsWith(SECRET_MASK_PREFIX);
}

export function sanitizeAlertSettingsForClient(settings: AlertSettings): AlertSettings {
  return {
    offlineThresholdMin: settings.offlineThresholdMin,
    hasTelegramBotToken: Boolean(settings.telegramBotToken?.trim()),
    telegramBotToken: maskSecret(settings.telegramBotToken),
    telegramChatId: settings.telegramChatId ?? null,
    webhookUrl: settings.webhookUrl ?? null,
  };
}

/**
 * Admin-only screen properties that a Client Portal (`venue_owner`) user MUST NOT modify.
 */
export const ADMIN_ONLY_SCREEN_FIELDS = [
  'venueId',
  'orientationDeg',
  'tags',
  'pixelShiftEnabled',
  'dailyRestartHour',
  'triggerOtaPrompt',
  'name',
] as const;

export function findForbiddenVenueOwnerScreenFields(body: Record<string, unknown>): string[] {
  const found: string[] = [];
  for (const field of ADMIN_ONLY_SCREEN_FIELDS) {
    if (body[field] !== undefined) {
      found.push(field);
    }
  }
  return found;
}

/**
 * Validates public customer-facing URLs (e.g. QR code target links) to prevent
 * javascript:, data:, or internal-network open-redirect abuse.
 */
export function isSafeExternalUrl(rawUrl: string | undefined | null): boolean {
  const trimmed = rawUrl?.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password) return false;
  if (isBlockedHostname(parsed.hostname)) return false;
  return true;
}

/**
 * Zero-dependency Stripe-Signature HMAC-SHA256 verifier with replay window protection.
 */
export function verifyStripeWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  webhookSecret: string;
  toleranceSec?: number;
  nowSec?: number;
}): boolean {
  const { rawBody, signatureHeader, webhookSecret } = params;
  if (!signatureHeader || !webhookSecret.trim()) return false;
  const toleranceSec = params.toleranceSec ?? 300;
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);

  let timestamp = 0;
  const v1Sigs: string[] = [];
  for (const part of signatureHeader.split(',')) {
    const [k, v] = part.trim().split('=');
    if (k === 't') timestamp = Number(v);
    if (k === 'v1' && v) v1Sigs.push(v);
  }
  if (!timestamp || !Number.isFinite(timestamp) || v1Sigs.length === 0) return false;
  if (Math.abs(nowSec - timestamp) > toleranceSec) return false;

  const expected = crypto
    .createHmac('sha256', webhookSecret.trim())
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');

  return v1Sigs.some((sig) => {
    const sigBuf = Buffer.from(sig, 'utf8');
    if (sigBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expectedBuf);
  });
}
