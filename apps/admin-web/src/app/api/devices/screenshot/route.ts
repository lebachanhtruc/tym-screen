import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { deleteMediaObject, uploadBufferObject } from '@/lib/r2';
import { detectImageMagicType, extractR2KeyFromPublicUrl } from '@/lib/security';
import {
  findScreenScreenshotContextByDeviceToken,
  recordDeviceScreenshot,
} from '@/lib/store';

const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024; // 2 MB cap

export async function POST(req: Request) {
  try {
    const deviceToken = req.headers.get('x-device-token')?.trim();
    if (!deviceToken) {
      return NextResponse.json({ error: 'Missing X-Device-Token header' }, { status: 401 });
    }

    const screenCtx = await findScreenScreenshotContextByDeviceToken(deviceToken);
    if (!screenCtx) {
      return NextResponse.json({ error: 'Invalid or revoked device token' }, { status: 401 });
    }

    const arrBuf = await req.arrayBuffer();
    if (!arrBuf || arrBuf.byteLength < 64) {
      return NextResponse.json({ error: 'Empty screenshot payload' }, { status: 400 });
    }
    if (arrBuf.byteLength > MAX_SCREENSHOT_BYTES) {
      return NextResponse.json({ error: 'Screenshot exceeds 2 MB limit' }, { status: 413 });
    }

    const buf = Buffer.from(arrBuf);
    const detectedMime = detectImageMagicType(buf);
    if (!detectedMime) {
      return NextResponse.json(
        { error: 'Invalid image payload (only verified JPEG or PNG screenshots are accepted)' },
        { status: 400 }
      );
    }

    const ext = detectedMime === 'image/png' ? 'png' : 'jpg';
    const url = new URL(req.url);
    const origin = `${url.protocol}//${url.host}`;
    // Unguessable random key prevents public screenshot scraping by screenId
    const nonce = crypto.randomBytes(12).toString('hex');
    const r2Key = `screenshots/${screenCtx.screenId}/${nonce}.${ext}`;

    const { publicUrl } = await uploadBufferObject({
      r2Key,
      buffer: buf,
      mimeType: detectedMime,
      origin,
      cacheControl: 'no-cache, max-age=0',
    });

    await recordDeviceScreenshot(deviceToken, publicUrl);

    // Best-effort cleanup of previous screenshot object so R2 stays lean
    const oldKey = extractR2KeyFromPublicUrl(screenCtx.previousScreenshotUrl);
    if (oldKey && oldKey !== r2Key && oldKey.startsWith(`screenshots/${screenCtx.screenId}/`)) {
      deleteMediaObject(oldKey).catch(() => undefined);
    }

    return NextResponse.json({ ok: true, screenshotUrl: publicUrl });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Screenshot upload failed' },
      { status: 500 }
    );
  }
}
