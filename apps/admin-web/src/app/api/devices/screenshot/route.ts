import { NextResponse } from 'next/server';
import { uploadBufferObject } from '@/lib/r2';
import { findScreenIdByDeviceToken, recordDeviceScreenshot } from '@/lib/store';

const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024; // 2 MB cap

export async function POST(req: Request) {
  try {
    const deviceToken = req.headers.get('x-device-token')?.trim();
    if (!deviceToken) {
      return NextResponse.json({ error: 'Missing X-Device-Token header' }, { status: 401 });
    }

    const screenId = await findScreenIdByDeviceToken(deviceToken);
    if (!screenId) {
      return NextResponse.json({ error: 'Invalid or revoked device token' }, { status: 401 });
    }

    const rawMime = (req.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    const mimeType = rawMime === 'image/png' ? 'image/png' : 'image/jpeg';
    const ext = mimeType === 'image/png' ? 'png' : 'jpg';

    const arrBuf = await req.arrayBuffer();
    if (!arrBuf || arrBuf.byteLength < 64) {
      return NextResponse.json({ error: 'Empty screenshot payload' }, { status: 400 });
    }
    if (arrBuf.byteLength > MAX_SCREENSHOT_BYTES) {
      return NextResponse.json({ error: 'Screenshot exceeds 2 MB limit' }, { status: 413 });
    }

    const url = new URL(req.url);
    const origin = `${url.protocol}//${url.host}`;
    const r2Key = `screenshots/${screenId}/latest.${ext}`;
    const { publicUrl } = await uploadBufferObject({
      r2Key,
      buffer: Buffer.from(arrBuf),
      mimeType,
      origin,
      cacheControl: 'no-cache, max-age=0',
    });

    const bustedUrl = `${publicUrl}${publicUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
    await recordDeviceScreenshot(deviceToken, bustedUrl);

    return NextResponse.json({ ok: true, screenshotUrl: bustedUrl });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Screenshot upload failed' },
      { status: 500 }
    );
  }
}
