import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { createCommercialLead, getAlertSettings, listCommercialLeads } from '@/lib/store';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { errorResponse } = await requireStudioSession('admin');
  if (errorResponse) return errorResponse;
  const leads = await listCommercialLeads(50);
  return NextResponse.json({ leads });
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`commercial-lead:${ip}`, 5, 15 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Bạn vừa gửi yêu cầu rồi. Vui lòng chờ vài phút hoặc liên hệ trực tiếp TYM Production.' },
        { status: 429 }
      );
    }

    const body = (await req.json()) as {
      businessName?: string;
      contactName?: string;
      phoneOrEmail?: string;
      screenCount?: number;
      planInterest?: string;
      notes?: string;
      website?: string; // Honeypot anti-spam field
    };

    // Silently accept bot honeypot submissions
    if (body.website && body.website.trim().length > 0) {
      return NextResponse.json({ ok: true });
    }

    if (!body.businessName?.trim() || !body.contactName?.trim() || !body.phoneOrEmail?.trim()) {
      return NextResponse.json(
        { error: 'Vui lòng điền tên quán, tên liên hệ và số điện thoại / email.' },
        { status: 400 }
      );
    }

    const lead = await createCommercialLead({
      businessName: body.businessName,
      contactName: body.contactName,
      phoneOrEmail: body.phoneOrEmail,
      screenCount: body.screenCount ?? 1,
      planInterest: body.planInterest ?? 'pro',
      notes: body.notes ?? null,
    });

    // Instant Founder Telegram ping when configured!
    try {
      const alertCfg = await getAlertSettings();
      if (alertCfg.telegramBotToken && alertCfg.telegramChatId) {
        const text = [
          `🔥 KHÁCH ĐĂNG KÝ DEMO TYM SCREEN MỚI!`,
          `• Quán: ${lead.businessName}`,
          `• Liên hệ: ${lead.contactName} (${lead.phoneOrEmail})`,
          `• Số TV dự kiến: ${lead.screenCount} · Gói: ${lead.planInterest.toUpperCase()}`,
          lead.notes ? `• Ghi chú: ${lead.notes}` : null,
        ]
          .filter(Boolean)
          .join('\n');

        await fetch(`https://api.telegram.org/bot${alertCfg.telegramBotToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: alertCfg.telegramChatId,
            text,
          }),
        });
      }
    } catch {
      // Telegram ping is best-effort
    }

    return NextResponse.json({ ok: true, leadId: lead.id }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể gửi yêu cầu lúc này.' },
      { status: 500 }
    );
  }
}
