import { NextResponse } from 'next/server';
import { recordDeviceHeartbeat } from '@/lib/store';
import type { HeartbeatPayload } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const deviceToken = req.headers.get('x-device-token')?.trim();
    if (!deviceToken) {
      return NextResponse.json(
        { error: 'Missing X-Device-Token header' },
        { status: 401 }
      );
    }

    const payload = (await req.json()) as HeartbeatPayload;
    const ok = await recordDeviceHeartbeat(deviceToken, payload);
    if (!ok) {
      return NextResponse.json(
        { error: 'Invalid or revoked device token' },
        { status: 401 }
      );
    }

    return NextResponse.json({ ok: true, serverTimeIso: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Heartbeat failed' },
      { status: 500 }
    );
  }
}
