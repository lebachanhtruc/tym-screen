import { afterEach, describe, expect, it } from 'vitest';
import {
  detectImageMagicType,
  findForbiddenVenueOwnerScreenFields,
  isAllowedMediaExtension,
  isAllowedMediaMimeType,
  isMaskedSecret,
  isTrustedScreenshotUrl,
  maskSecret,
  sanitizeAlertSettingsForClient,
  validateSafeWebhookUrl,
} from '../security';
import { checkRateLimit, clearRateLimitKey, resetRateLimitStore } from '../rate-limit';

describe('Security Sprint S1 — SSRF, Upload Allowlist, Magic Bytes, Masking & Rate Limiting', () => {
  const origR2Url = process.env.R2_PUBLIC_URL;

  afterEach(() => {
    resetRateLimitStore();
    if (origR2Url === undefined) {
      delete process.env.R2_PUBLIC_URL;
    } else {
      process.env.R2_PUBLIC_URL = origR2Url;
    }
  });

  it('allows valid HTTPS public webhook URLs and blocks SSRF/internal targets', () => {
    expect(validateSafeWebhookUrl('https://hooks.slack.com/services/T00/B00/XXX').ok).toBe(true);
    expect(validateSafeWebhookUrl('https://discord.com/api/webhooks/123456/token').ok).toBe(true);

    const badUrls = [
      'http://hooks.slack.com/services/insecure',
      'https://localhost/admin',
      'https://127.0.0.1/internal',
      'https://169.254.169.254/latest/meta-data/',
      'https://10.0.0.1/hook',
      'https://172.16.10.20/hook',
      'https://192.168.1.5/hook',
      'https://[::1]/hook',
      'https://[fc00::1]/hook',
      'https://2130706433/hook',
      'https://0x7f000001/hook',
      'https://metadata.google.internal/computeMetadata/v1/',
      'https://user:pass@discord.com/api/webhooks/1/2',
      'file:///etc/passwd',
    ];

    for (const u of badUrls) {
      expect(validateSafeWebhookUrl(u).ok, `Should block ${u}`).toBe(false);
    }
  });

  it('only trusts Vision AI screenshots hosted on our R2 /screenshots/ path', () => {
    process.env.R2_PUBLIC_URL = 'https://pub-example.r2.dev';
    expect(
      isTrustedScreenshotUrl('https://pub-example.r2.dev/screenshots/screen-1/abc123.jpg')
    ).toBe(true);
    expect(
      isTrustedScreenshotUrl('https://pub-example.r2.dev/patisserie/video.mp4')
    ).toBe(false);
    expect(
      isTrustedScreenshotUrl('https://evil.example.com/screenshots/screen-1/abc.jpg')
    ).toBe(false);
    expect(
      isTrustedScreenshotUrl('http://169.254.169.254/latest/meta-data/')
    ).toBe(false);
  });

  it('validates true JPEG/PNG magic bytes and rejects spoofed HTML/SVG payloads', () => {
    const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const htmlBuf = Buffer.from('<!doctype html><html><script>alert(1)</script></html>');

    expect(detectImageMagicType(jpegBuf)).toBe('image/jpeg');
    expect(detectImageMagicType(pngBuf)).toBe('image/png');
    expect(detectImageMagicType(svgBuf)).toBeNull();
    expect(detectImageMagicType(htmlBuf)).toBeNull();
  });

  it('strictly allowlists media MIME types and extensions (blocking SVG/HTML XSS)', () => {
    expect(isAllowedMediaMimeType('video/mp4')).toBe(true);
    expect(isAllowedMediaMimeType('video/quicktime')).toBe(true);
    expect(isAllowedMediaMimeType('image/jpeg')).toBe(true);
    expect(isAllowedMediaMimeType('image/png')).toBe(true);
    expect(isAllowedMediaMimeType('image/webp')).toBe(true);

    expect(isAllowedMediaMimeType('image/svg+xml')).toBe(false);
    expect(isAllowedMediaMimeType('text/html')).toBe(false);
    expect(isAllowedMediaMimeType('application/javascript')).toBe(false);

    expect(isAllowedMediaExtension('menu-pho.mp4')).toBe(true);
    expect(isAllowedMediaExtension('poster.webp')).toBe(true);
    expect(isAllowedMediaExtension('xss.svg')).toBe(false);
    expect(isAllowedMediaExtension('payload.html')).toBe(false);
    expect(isAllowedMediaExtension('shell.php')).toBe(false);
  });

  it('masks Telegram Bot Token safely for browser payloads', () => {
    const raw = '123456789:AAH_secret_token_9876';
    const masked = maskSecret(raw);
    expect(masked).toBe('••••9876');
    expect(isMaskedSecret(masked)).toBe(true);
    expect(isMaskedSecret(raw)).toBe(false);

    const sanitized = sanitizeAlertSettingsForClient({
      offlineThresholdMin: 15,
      telegramBotToken: raw,
      telegramChatId: '555123',
      webhookUrl: 'https://hooks.slack.com/services/a/b/c',
    });
    expect(sanitized.hasTelegramBotToken).toBe(true);
    expect(sanitized.telegramBotToken).toBe('••••9876');
    expect(sanitized.telegramBotToken).not.toContain('AAH_secret');
  });

  it('flags admin-only screen fields when submitted by venue_owner', () => {
    expect(
      findForbiddenVenueOwnerScreenFields({
        muted: true,
        volumePct: 50,
        defaultPlaylistId: 'pl-1',
      })
    ).toEqual([]);

    expect(
      findForbiddenVenueOwnerScreenFields({
        venueId: 'other-venue',
        triggerOtaPrompt: true,
        orientationDeg: 90,
      })
    ).toEqual(['venueId', 'orientationDeg', 'triggerOtaPrompt']);
  });

  it('enforces sliding-window rate limits and clears bucket on successful login', () => {
    const t0 = 1_700_000_000_000;
    expect(checkRateLimit('auth:1.2.3.4', 3, 60_000, t0).allowed).toBe(true);
    expect(checkRateLimit('auth:1.2.3.4', 3, 60_000, t0 + 1000).allowed).toBe(true);
    expect(checkRateLimit('auth:1.2.3.4', 3, 60_000, t0 + 2000).allowed).toBe(true);

    const blocked = checkRateLimit('auth:1.2.3.4', 3, 60_000, t0 + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    // After window passes, allowed again
    expect(checkRateLimit('auth:1.2.3.4', 3, 60_000, t0 + 61_000).allowed).toBe(true);

    clearRateLimitKey('auth:1.2.3.4');
    expect(checkRateLimit('auth:1.2.3.4', 3, 60_000, t0 + 61_000).remaining).toBe(2);
  });
});
