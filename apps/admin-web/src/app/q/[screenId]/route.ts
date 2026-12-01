import { NextResponse } from 'next/server';
import { resolveAndRecordQrScan } from '@/lib/store';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ screenId: string }> }
) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`qr-scan:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { screenId } = await context.params;
  if (!screenId || screenId.length > 80) {
    return NextResponse.redirect(new URL('/', req.url), { status: 302 });
  }

  const userAgent = req.headers.get('user-agent');
  const country = req.headers.get('x-vercel-ip-country') || req.headers.get('cf-ipcountry');

  const resolved = await resolveAndRecordQrScan({
    screenId,
    userAgent,
    country,
  });

  if (!resolved) {
    return NextResponse.redirect(new URL('/', req.url), { status: 302 });
  }

  return NextResponse.redirect(resolved.targetUrl, {
    status: 302,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
