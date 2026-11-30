import { NextResponse } from 'next/server';
import {
  evaluateOfflineAlerts,
  getAlertSettings,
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
    try {
      const resp = await fetch(params.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'TYM Screen',
          text: params.message,
          content: params.message, // Discord compatibility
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

  return { telegramSent, webhookSent, errors };
}

export async function GET() {
  try {
    const [settings, activeOfflineAlerts] = await Promise.all([
      getAlertSettings(),
      evaluateOfflineAlerts(),
    ]);
    return NextResponse.json({ settings, activeOfflineAlerts });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to check offline alerts' },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as {
      offlineThresholdMin?: number;
      telegramBotToken?: string | null;
      telegramChatId?: string | null;
      webhookUrl?: string | null;
    };
    const settings = await updateAlertSettings(body);
    return NextResponse.json({ settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save alert settings' },
      { status: 400 }
    );
  }
}

export async function POST(req: Request) {
  try {
    let isTest = false;
    try {
      const body = (await req.json()) as { test?: boolean };
      isTest = Boolean(body?.test);
    } catch {
      // Empty body allowed for cron triggers
    }

    const [settings, alerts] = await Promise.all([
      getAlertSettings(),
      evaluateOfflineAlerts(),
    ]);

    if (isTest) {
      const msg =
        `[TYM Screen] Kiểm tra cảnh báo thành công!\n` +
        `Ngưỡng rớt mạng hiện tại: ${settings.offlineThresholdMin} phút (chỉ báo trong giờ quán mở cửa).`;
      const dispatch = await dispatchNotifications({
        message: msg,
        alertsCount: alerts.length,
        telegramBotToken: settings.telegramBotToken,
        telegramChatId: settings.telegramChatId,
        webhookUrl: settings.webhookUrl,
      });
      return NextResponse.json({ ok: true, test: true, alerts, dispatch });
    }

    if (alerts.length === 0) {
      return NextResponse.json({ ok: true, alerts: [], dispatched: false });
    }

    const lines = alerts.map(
      (a) => `• ${a.screenName} (${a.venueName}): mất tín hiệu ${a.minutesOffline} phút`
    );
    const msg = `⚠️ [TYM Screen] Cảnh báo ${alerts.length} TV đang rớt mạng trong giờ mở cửa:\n${lines.join('\n')}`;
    const dispatch = await dispatchNotifications({
      message: msg,
      alertsCount: alerts.length,
      telegramBotToken: settings.telegramBotToken,
      telegramChatId: settings.telegramChatId,
      webhookUrl: settings.webhookUrl,
    });

    return NextResponse.json({ ok: true, alerts, dispatched: true, dispatch });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to run offline alert check' },
      { status: 500 }
    );
  }
}
