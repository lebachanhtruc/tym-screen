import { NextResponse } from 'next/server';
import { isCronAuthorized, requireStudioSession } from '@/lib/auth';
import {
  isMaskedSecret,
  sanitizeAlertSettingsForClient,
  validateSafeWebhookUrl,
} from '@/lib/security';
import {
  evaluateOfflineAlerts,
  getAlertSettings,
  runOfflineAlertSweep,
  updateAlertSettings,
} from '@/lib/store';

export const dynamic = 'force-dynamic';

async function dispatchNotifications(params: {
  message: string;
  alertsCount: number;
  telegramBotToken?: string | null;
  telegramChatId?: string | null;
  webhookUrl?: string | null;
}): Promise<{ telegramSent: boolean; webhookSent: boolean; errors: string[] }> {
  const errors: string[] = [];
  let telegramSent = false;
  let webhookSent = false;

  if (params.telegramBotToken && params.telegramChatId) {
    try {
      const resp = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(params.telegramBotToken)}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          redirect: 'error',
          body: JSON.stringify({
            chat_id: params.telegramChatId,
            text: params.message,
          }),
        }
      );
      if (resp.ok) {
        telegramSent = true;
      } else {
        errors.push(`Telegram HTTP ${resp.status}`);
      }
    } catch (e) {
      errors.push(`Telegram error: ${e instanceof Error ? e.message : 'unknown'}`);
    }
  }

  if (params.webhookUrl) {
    const safeCheck = validateSafeWebhookUrl(params.webhookUrl);
    if (!safeCheck.ok) {
      errors.push(`Webhook bị chặn vì lý do bảo mật: ${safeCheck.error}`);
    } else {
      try {
        const resp = await fetch(safeCheck.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          redirect: 'error',
          body: JSON.stringify({
            source: 'TYM Screen',
            text: params.message,
            content: params.message,
            alertsCount: params.alertsCount,
            timestamp: new Date().toISOString(),
          }),
        });
        if (resp.ok) {
          webhookSent = true;
        } else {
          errors.push(`Webhook HTTP ${resp.status}`);
        }
      } catch (e) {
        errors.push(`Webhook error: ${e instanceof Error ? e.message : 'unknown'}`);
      }
    }
  }

  return { telegramSent, webhookSent, errors };
}

async function executeAlertSweep() {
  const [settings, sweep] = await Promise.all([
    getAlertSettings(),
    runOfflineAlertSweep(),
  ]);

  const dispatches: { kind: 'offline' | 'recovery'; result: unknown }[] = [];

  if (sweep.newlyOffline.length > 0) {
    const lines = sweep.newlyOffline.map(
      (a) => `• ${a.screenName} (${a.venueName}): mất tín hiệu ${a.minutesOffline} phút`
    );
    const msg = `⚠️ [TYM Screen] Cảnh báo ${sweep.newlyOffline.length} TV vừa rớt mạng trong giờ mở cửa:\n${lines.join('\n')}`;
    const result = await dispatchNotifications({
      message: msg,
      alertsCount: sweep.newlyOffline.length,
      telegramBotToken: settings.telegramBotToken,
      telegramChatId: settings.telegramChatId,
      webhookUrl: settings.webhookUrl,
    });
    dispatches.push({ kind: 'offline', result });
  }

  if (sweep.recovered.length > 0) {
    const lines = sweep.recovered.map((r) => `• ${r.screenName} (${r.venueName})`);
    const msg = `✅ [TYM Screen] ${sweep.recovered.length} TV đã online hoạt động trở lại:\n${lines.join('\n')}`;
    const result = await dispatchNotifications({
      message: msg,
      alertsCount: 0,
      telegramBotToken: settings.telegramBotToken,
      telegramChatId: settings.telegramChatId,
      webhookUrl: settings.webhookUrl,
    });
    dispatches.push({ kind: 'recovery', result });
  }

  return { ok: true, sweep, dispatches };
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    // Support Vercel Cron GET /api/alerts?cron=1 (secured via x-vercel-cron or CRON_SECRET)
    if (url.searchParams.get('cron') === '1') {
      if (!isCronAuthorized(req)) {
        const { errorResponse } = await requireStudioSession('admin');
        if (errorResponse) return errorResponse;
      }
      const res = await executeAlertSweep();
      return NextResponse.json(res);
    }

    const { errorResponse } = await requireStudioSession('admin');
    if (errorResponse) return errorResponse;
    const [settings, activeOfflineAlerts] = await Promise.all([
      getAlertSettings(),
      evaluateOfflineAlerts(),
    ]);
    return NextResponse.json({
      settings: sanitizeAlertSettingsForClient(settings),
      activeOfflineAlerts,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to check offline alerts' },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession('admin');
    if (errorResponse) return errorResponse;
    const body = (await req.json()) as {
      offlineThresholdMin?: number;
      telegramBotToken?: string | null;
      telegramChatId?: string | null;
      webhookUrl?: string | null;
    };

    let validatedWebhookUrl: string | null | undefined = undefined;
    if (body.webhookUrl !== undefined) {
      const trimmedWebhook = body.webhookUrl?.trim() || '';
      if (!trimmedWebhook) {
        validatedWebhookUrl = null;
      } else {
        const check = validateSafeWebhookUrl(trimmedWebhook);
        if (!check.ok) {
          return NextResponse.json({ error: check.error }, { status: 400 });
        }
        validatedWebhookUrl = check.url;
      }
    }

    // Preserve existing stored Telegram token if UI echoes back masked placeholder (••••XXXX)
    const tokenPatch =
      body.telegramBotToken !== undefined && isMaskedSecret(body.telegramBotToken)
        ? undefined
        : body.telegramBotToken;

    const settings = await updateAlertSettings({
      offlineThresholdMin: body.offlineThresholdMin,
      telegramBotToken: tokenPatch,
      telegramChatId: body.telegramChatId,
      webhookUrl: validatedWebhookUrl,
    });
    return NextResponse.json({ settings: sanitizeAlertSettingsForClient(settings) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save alert settings' },
      { status: 400 }
    );
  }
}

export async function POST(req: Request) {
  try {
    if (!isCronAuthorized(req)) {
      const { errorResponse } = await requireStudioSession('admin');
      if (errorResponse) return errorResponse;
    }

    let isTest = false;
    try {
      const body = (await req.json()) as { test?: boolean };
      isTest = Boolean(body?.test);
    } catch {
      // Empty body allowed for cron triggers
    }

    if (isTest) {
      const [settings, alerts] = await Promise.all([
        getAlertSettings(),
        evaluateOfflineAlerts(),
      ]);
      const msg =
        `[TYM Screen] Kiểm tra cảnh báo thành công!\n` +
        `Ngưỡng rớt mạng hiện tại: ${settings.offlineThresholdMin} phút (tự chống spam & báo khi TV online lại).`;
      const dispatch = await dispatchNotifications({
        message: msg,
        alertsCount: alerts.length,
        telegramBotToken: settings.telegramBotToken,
        telegramChatId: settings.telegramChatId,
        webhookUrl: settings.webhookUrl,
      });
      return NextResponse.json({ ok: true, test: true, alerts, dispatch });
    }

    const result = await executeAlertSweep();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to run offline alert check' },
      { status: 500 }
    );
  }
}
