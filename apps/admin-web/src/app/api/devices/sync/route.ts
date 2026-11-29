import { NextResponse } from 'next/server';
import { buildDeviceSyncManifest } from '@/lib/store';

export async function GET(req: Request) {
  try {
    const deviceToken = req.headers.get('x-device-token')?.trim();
    if (!deviceToken) {
      return NextResponse.json(
        { error: 'Missing X-Device-Token header' },
        { status: 401 }
      );
    }

    const url = new URL(req.url);
    const origin = `${url.protocol}//${url.host}`;
    const result = await buildDeviceSyncManifest(deviceToken, origin);
    if (!result) {
      return NextResponse.json(
        { error: 'Invalid or revoked device token' },
        { status: 401 }
      );
    }

    const ifNoneMatch = req.headers.get('if-none-match');
    if (ifNoneMatch && ifNoneMatch === result.etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: result.etag,
          'Cache-Control': 'no-cache',
        },
      });
    }

    return NextResponse.json(result.manifest, {
      status: 200,
      headers: {
        ETag: result.etag,
        'Cache-Control': 'no-cache',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Sync manifest failed' },
      { status: 500 }
    );
  }
}
