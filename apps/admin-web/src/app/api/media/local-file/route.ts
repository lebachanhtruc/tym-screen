import crypto from 'crypto';
import fs from 'fs';
import { NextResponse } from 'next/server';
import { resolveSafeLocalMediaPath } from '@/lib/r2';

function guessContentType(key: string): string {
  const low = key.toLowerCase();
  if (low.endsWith('.mp4')) return 'video/mp4';
  if (low.endsWith('.webm')) return 'video/webm';
  if (low.endsWith('.png')) return 'image/png';
  if (low.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export async function PUT(req: Request) {
  try {
    const key = new URL(req.url).searchParams.get('key');
    if (!key) return NextResponse.json({ error: 'Missing key' }, { status: 400 });
    const dst = resolveSafeLocalMediaPath(key);
    const buf = Buffer.from(await req.arrayBuffer());
    fs.writeFileSync(dst, buf);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    return NextResponse.json({ ok: true, size: buf.length, sha256 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Upload failed' },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  try {
    const key = new URL(req.url).searchParams.get('key');
    if (!key) return NextResponse.json({ error: 'Missing key' }, { status: 400 });
    const filePath = resolveSafeLocalMediaPath(key);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const contentType = guessContentType(key);
    const range = req.headers.get('range');

    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (match) {
        const start = Number.parseInt(match[1], 10);
        const end = match[2] ? Math.min(Number.parseInt(match[2], 10), fileSize - 1) : fileSize - 1;
        const chunkSize = end - start + 1;
        const fd = fs.openSync(filePath, 'r');
        const chunk = Buffer.alloc(chunkSize);
        fs.readSync(fd, chunk, 0, chunkSize, start);
        fs.closeSync(fd);
        return new NextResponse(chunk, {
          status: 206,
          headers: {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunkSize),
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
      }
    }

    const data = fs.readFileSync(filePath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        'Content-Length': String(fileSize),
        'Accept-Ranges': 'bytes',
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Read failed' },
      { status: 500 }
    );
  }
}
