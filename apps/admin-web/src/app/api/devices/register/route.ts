import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { registerPendingDevice } from '@/lib/store';

const REGISTER_MAX_PER_HOUR = 20;
const REGISTER_WINDOW_MS = 60 * 60 * 1000;

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`devreg:${ip}`, REGISTER_MAX_PER_HOUR, REGISTER_WINDOW_MS);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many device registration requests. Try again later.' },
        {
          status: 429,
          headers: { 'Retry-After': String(rl.retryAfterSec) },
        }
      );
    }

    const body = (await req.json()) as {
      deviceUuid?: string;
      appVersion?: string;
    };
    const uuid = body.deviceUuid?.trim() ?? '';
    if (uuid.length < 6 || uuid.length > 128) {
      return NextResponse.json(
        { error: 'deviceUuid is required (6-128 chars)' },
        { status: 400 }
      );
    }

    const result = await registerPendingDevice({
      deviceUuid: uuid,
      appVersion: body.appVersion,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Device registration failed' },
      { status: 500 }
    );
  }
}
