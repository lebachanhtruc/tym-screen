import { NextResponse } from 'next/server';
import { registerPendingDevice } from '@/lib/store';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      deviceUuid?: string;
      appVersion?: string;
    };
    if (!body.deviceUuid || body.deviceUuid.trim().length < 6) {
      return NextResponse.json(
        { error: 'deviceUuid is required (min 6 chars)' },
        { status: 400 }
      );
    }

    const result = await registerPendingDevice({
      deviceUuid: body.deviceUuid.trim(),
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
