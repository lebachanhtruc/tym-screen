import { GoogleGenAI } from '@google/genai';
import { detectImageMagicType } from './security';
import type {
  FlashNoticeConfig,
  OverlayConfig,
  ScaleMode,
  VisionAuditResult,
} from './types';

export const DEFAULT_GEMINI_MODEL =
  process.env.TYM_GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export interface CopilotPlan {
  summary: string;
  aiMode: 'gemini' | 'fallback';
  model: string;
  flashNotice?: FlashNoticeConfig | null;
  overlayConfig?: OverlayConfig | null;
  recommendedPlaylistId?: string | null;
  recommendedScaleMode?: ScaleMode | null;
}

function getGenAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function parseJsonLoose<T>(raw: string | null | undefined): T | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Deterministic bilingual fallback planner when GEMINI_API_KEY is not yet configured.
 * Allows immediate end-to-end testing of the 1-click AI Command Bar workflow.
 */
export function buildFallbackCopilotPlan(params: {
  prompt: string;
  currentOverlay?: OverlayConfig | null;
}): CopilotPlan {
  const text = params.prompt.trim();
  const lower = text.toLowerCase();

  // Detect optional expiration hours/minutes
  let expireMin = 0;
  const hourMatch = lower.match(/(\d+)\s*(giờ|tiếng|h\b|hour)/i);
  const minMatch = lower.match(/(\d+)\s*(phút|min)/i);
  if (hourMatch) expireMin = Number(hourMatch[1]) * 60;
  else if (minMatch) expireMin = Number(minMatch[1]);
  const expiresAt =
    expireMin > 0 ? new Date(Date.now() + expireMin * 60 * 1000).toISOString() : null;

  const isOff = /tắt thông báo|xóa thông báo|clear notice|hide notice/i.test(lower);
  const isSoldOut = /hết|cháy hàng|sold out|épuisé/i.test(lower);
  const isSale = /giảm|sale|khuyến mãi|promo|rabais|%/i.test(lower);
  const isCloseEarly = /đóng cửa|close|ferm/i.test(lower);
  const wantsQr = /qr|đánh giá|review|menu điện thoại/i.test(lower);
  const wantsTicker = /chữ chạy|ticker|wifi|wi-fi|đặt tiệc/i.test(lower);

  let flashNotice: FlashNoticeConfig | null = null;
  if (isOff) {
    flashNotice = {
      enabled: false,
      title: '',
      message: null,
      theme: 'gold',
      mode: 'banner',
      expiresAt: null,
    };
  } else if (isSoldOut) {
    flashNotice = {
      enabled: true,
      title: 'ÉPUISÉ · TẠM HẾT MÓN',
      message: `${text} · Merci de votre compréhension!`,
      theme: 'urgent',
      mode: 'banner',
      expiresAt: expiresAt ?? new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    };
  } else if (isCloseEarly) {
    flashNotice = {
      enabled: true,
      title: 'FERMETURE ANTICIPÉE · ĐÓNG CỬA SỚM',
      message: `${text} · À demain!`,
      theme: 'urgent',
      mode: 'fullscreen',
      expiresAt,
    };
  } else if (isSale || (!wantsQr && !wantsTicker)) {
    const pctMatch = text.match(/(\d+\s*%)/);
    const pct = pctMatch ? ` -${pctMatch[1].replace(/\s+/g, '')}` : '';
    flashNotice = {
      enabled: true,
      title: `OFFRE SPÉCIALE${pct} · KHUYẾN MÃI HÔM NAY`,
      message: text,
      theme: 'gold',
      mode: 'banner',
      expiresAt: expiresAt ?? new Date(Date.now() + 120 * 60 * 1000).toISOString(),
    };
  }

  let overlayConfig: OverlayConfig | null = null;
  if (wantsQr || wantsTicker) {
    const base = params.currentOverlay ?? {
      qrEnabled: false,
      qrUrl: 'https://www.patisseriedzung.ca/#menu',
      qrLabel: 'Scanner le Menu · Quét QR',
      qrPosition: 'bottom-right' as const,
      tickerEnabled: false,
      tickerText: '',
    };
    overlayConfig = {
      ...base,
      qrEnabled: wantsQr ? true : base.qrEnabled,
      qrUrl: base.qrUrl || 'https://www.patisseriedzung.ca/#menu',
      qrLabel: lower.includes('đánh giá') || lower.includes('review')
        ? 'Avis Google 5⭐ · Đánh giá'
        : base.qrLabel || 'Scanner le Menu · Quét QR',
      tickerEnabled: wantsTicker ? true : base.tickerEnabled,
      tickerText: wantsTicker ? text : base.tickerText,
    };
  }

  return {
    summary:
      'Đã tạo phương án song ngữ Pháp–Việt sẵn sàng đẩy lên TV (chế độ mẫu nhanh; gắn GEMINI_API_KEY để dùng Gemini 4 Hydrogen).',
    aiMode: 'fallback',
    model: 'rule-fallback',
    flashNotice,
    overlayConfig,
    recommendedPlaylistId: null,
    recommendedScaleMode: null,
  };
}

export async function generateTvCopilotPlan(params: {
  prompt: string;
  screenName: string;
  venueName: string;
  timezone: string;
  currentOverlay?: OverlayConfig | null;
  playlists: { id: string; name: string }[];
}): Promise<CopilotPlan> {
  const client = getGenAiClient();
  if (!client) {
    return buildFallbackCopilotPlan({
      prompt: params.prompt,
      currentOverlay: params.currentOverlay,
    });
  }

  const playlistContext = params.playlists
    .map((p) => `- id="${p.id}" name="${p.name}"`)
    .join('\n');

  const systemInstruction = `You are TYM Screen AI Copilot for restaurant/bakery digital signage in Quebec, Canada (Brossard / Montréal).
Convert the store owner's natural-language instruction into a clean JSON action plan for their TV display.
Rules:
- Keep TV headlines crisp, readable from 3 meters away, and bilingual French + Vietnamese (or French + English + Vietnamese if requested, respecting Quebec signage norms with French first).
- Use theme "urgent" for sold-out items or early closures, "gold" for flash sales/promotions, "emerald" for fresh arrivals/general notices.
- Use mode "fullscreen" ONLY for store closure / emergency; otherwise use "banner" so menu videos stay visible.
- Set expireMinutes (integer, 0 if no expiry) if user mentions a duration or closing time.
- Only set overlayConfig if the user asks to enable/change/disable QR code or scrolling ticker.
- Only set recommendedPlaylistId if the user explicitly asks to switch playlist, choosing an exact id from the provided list.
- Write "summary" in concise, natural Vietnamese explaining what will change on the TV.`;

  const userPrompt = `Venue: ${params.venueName} (Timezone: ${params.timezone})
Screen: ${params.screenName}
Available playlists:
${playlistContext || '(none)'}
Current overlay: ${JSON.stringify(params.currentOverlay ?? null)}
Owner request: "${params.prompt.trim()}"`;

  try {
    const interaction = await client.interactions.create({
      model: DEFAULT_GEMINI_MODEL,
      store: false,
      system_instruction: systemInstruction,
      input: userPrompt,
      response_mime_type: 'application/json',
      response_format: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          flashNotice: {
            type: 'object',
            nullable: true,
            properties: {
              enabled: { type: 'boolean' },
              title: { type: 'string' },
              message: { type: 'string', nullable: true },
              theme: { type: 'string', enum: ['gold', 'urgent', 'emerald'] },
              mode: { type: 'string', enum: ['banner', 'fullscreen'] },
              expireMinutes: { type: 'integer' },
            },
            required: ['enabled', 'title', 'theme', 'mode'],
          },
          overlayConfig: {
            type: 'object',
            nullable: true,
            properties: {
              qrEnabled: { type: 'boolean' },
              qrUrl: { type: 'string', nullable: true },
              qrLabel: { type: 'string', nullable: true },
              qrPosition: {
                type: 'string',
                enum: ['bottom-right', 'bottom-left', 'top-right'],
              },
              tickerEnabled: { type: 'boolean' },
              tickerText: { type: 'string', nullable: true },
            },
            required: ['qrEnabled', 'tickerEnabled'],
          },
          recommendedPlaylistId: { type: 'string', nullable: true },
          recommendedScaleMode: { type: 'string', enum: ['fit', 'fill'], nullable: true },
        },
        required: ['summary'],
      },
    });

    interface RawAiPlan {
      summary?: string;
      flashNotice?: {
        enabled: boolean;
        title: string;
        message?: string | null;
        theme: 'gold' | 'urgent' | 'emerald';
        mode: 'banner' | 'fullscreen';
        expireMinutes?: number;
      } | null;
      overlayConfig?: OverlayConfig | null;
      recommendedPlaylistId?: string | null;
      recommendedScaleMode?: ScaleMode | null;
    }

    const parsed = parseJsonLoose<RawAiPlan>(interaction.output_text);
    if (!parsed) {
      return buildFallbackCopilotPlan({
        prompt: params.prompt,
        currentOverlay: params.currentOverlay,
      });
    }

    const fn = parsed.flashNotice
      ? {
          enabled: Boolean(parsed.flashNotice.enabled),
          title: (parsed.flashNotice.title || '').trim(),
          message: parsed.flashNotice.message?.trim() || null,
          theme: parsed.flashNotice.theme || 'gold',
          mode: parsed.flashNotice.mode || 'banner',
          expiresAt:
            parsed.flashNotice.expireMinutes && parsed.flashNotice.expireMinutes > 0
              ? new Date(Date.now() + parsed.flashNotice.expireMinutes * 60 * 1000).toISOString()
              : null,
        }
      : null;

    const validPlaylist =
      parsed.recommendedPlaylistId &&
      params.playlists.some((p) => p.id === parsed.recommendedPlaylistId)
        ? parsed.recommendedPlaylistId
        : null;

    return {
      summary: parsed.summary || 'Gemini đã chuẩn bị xong lệnh cập nhật TV.',
      aiMode: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
      flashNotice: fn,
      overlayConfig: parsed.overlayConfig ?? null,
      recommendedPlaylistId: validPlaylist,
      recommendedScaleMode: parsed.recommendedScaleMode ?? null,
    };
  } catch {
    return buildFallbackCopilotPlan({
      prompt: params.prompt,
      currentOverlay: params.currentOverlay,
    });
  }
}

/**
 * Gemini Vision Automated TV Health QA Auditor.
 * Inspects a live screenshot captured from the physical TV to detect Fire TV Home hijack,
 * unexpected black screens, wrong orientation, or clipped signage text.
 */
export async function auditScreenScreenshotWithVision(params: {
  screenshotUrl: string;
  screenName: string;
  venueName: string;
  expectedOrientationDeg: number;
  expectedPlaylistName: string;
  expectedAwake: boolean;
}): Promise<VisionAuditResult> {
  const checkedAt = new Date().toISOString();
  const client = getGenAiClient();

  if (!client) {
    return {
      status: 'warning',
      summary:
        'Chưa cấu hình GEMINI_API_KEY trên server — thêm khóa miễn phí từ Google AI Studio vào Vercel Env để bật AI Vision tự soi lỗi màn hình.',
      detectedIssues: ['Thiếu biến môi trường GEMINI_API_KEY'],
      recommendedAction: 'Thêm GEMINI_API_KEY vào Vercel Project Settings → Environment Variables.',
      checkedAt,
      model: 'unconfigured',
      screenshotUrl: params.screenshotUrl,
    };
  }

  const imgResp = await fetch(params.screenshotUrl, {
    cache: 'no-store',
    redirect: 'error',
  });
  if (!imgResp.ok) {
    throw new Error(`Không tải được ảnh chụp TV để AI kiểm tra (HTTP ${imgResp.status}).`);
  }
  const bytes = Buffer.from(await imgResp.arrayBuffer());
  const detectedMime = detectImageMagicType(bytes);
  if (!detectedMime) {
    throw new Error('Ảnh chụp TV không đúng định dạng JPEG/PNG hợp lệ.');
  }
  const mimeType = detectedMime;
  const base64 = bytes.toString('base64');

  const promptText = `Audit this live digital signage TV screenshot for restaurant "${params.venueName}", screen "${params.screenName}".
Expected state right now:
- Should be awake playing content: ${params.expectedAwake ? 'YES (business hours)' : 'NO (expected Blackout Sleep Mode showing pure black or BLACKOUT SLEEP MODE label)'}
- Expected Playlist: ${params.expectedPlaylistName}
- Configured rotation: ${params.expectedOrientationDeg} degrees

Check carefully for:
1. Fire TV / Android Home screen, system popup, error dialog, or screensaver blocking signage.
2. Unexpected pure black screen during business hours (or bright video still playing during blackout sleep).
3. Sideways / upside-down rotated content.
4. Clipped menu prices, severe distortion, or unreadable overlay.

Respond in concise Vietnamese inside the required JSON schema.`;

  const interaction = await client.interactions.create({
    model: DEFAULT_GEMINI_MODEL,
    store: false,
    input: [
      { type: 'text', text: promptText },
      { type: 'image', data: base64, mime_type: mimeType },
    ],
    response_mime_type: 'application/json',
    response_format: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['healthy', 'warning', 'critical'] },
        summary: { type: 'string' },
        detectedIssues: {
          type: 'array',
          items: { type: 'string' },
        },
        recommendedAction: { type: 'string', nullable: true },
      },
      required: ['status', 'summary', 'detectedIssues'],
    },
  });

  const parsed = parseJsonLoose<{
    status: 'healthy' | 'warning' | 'critical';
    summary: string;
    detectedIssues: string[];
    recommendedAction?: string | null;
  }>(interaction.output_text);

  if (!parsed) {
    return {
      status: 'warning',
      summary: 'AI đã đọc ảnh nhưng phản hồi chưa đúng chuẩn JSON — vui lòng bấm kiểm tra lại.',
      detectedIssues: [],
      recommendedAction: null,
      checkedAt,
      model: DEFAULT_GEMINI_MODEL,
      screenshotUrl: params.screenshotUrl,
    };
  }

  return {
    status: parsed.status,
    summary: parsed.summary,
    detectedIssues: Array.isArray(parsed.detectedIssues) ? parsed.detectedIssues : [],
    recommendedAction: parsed.recommendedAction ?? null,
    checkedAt,
    model: DEFAULT_GEMINI_MODEL,
    screenshotUrl: params.screenshotUrl,
  };
}
