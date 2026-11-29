import { NextResponse } from 'next/server';
import { pollDeviceClaimStatus } from '@/lib/store';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const deviceUuid = searchParams.get('deviceUuid')?.trim();
    if (!deviceUuid) {
      return NextResponse.json({ error: 'deviceUuid is required' }, { status: 400 });
    }

    const status = await pollDeviceClaimStatus(deviceUuid);
    return NextResponse.json(status, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to check claim status' },
      { status: 500 }
    );
  }
}
