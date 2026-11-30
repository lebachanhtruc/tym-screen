import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { createMediaUploadTarget } from '@/lib/r2';
import { isAllowedMediaExtension, isAllowedMediaMimeType } from '@/lib/security';

export async function POST(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;
    const body = (await req.json()) as {
      filename?: string;
      mimeType?: string;
      venueSlug?: string;
    };
    if (!body.filename || !body.mimeType) {
      return NextResponse.json({ error: 'filename and mimeType are required' }, { status: 400 });
    }
    if (!isAllowedMediaMimeType(body.mimeType) || !isAllowedMediaExtension(body.filename)) {
      return NextResponse.json(
        {
          error:
            'Chỉ hỗ trợ file video (.mp4, .mov) hoặc ảnh (.jpg, .png, .webp). Không hỗ trợ SVG/HTML.',
        },
        { status: 400 }
      );
    }

    const ext = body.filename.split('.').pop()!.toLowerCase().replace(/[^a-z0-9]/g, '');
    const prefix = (body.venueSlug || 'agency').replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    const r2Key = `${prefix}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const origin = new URL(req.url).origin;

    const target = await createMediaUploadTarget({
      r2Key,
      mimeType: body.mimeType.split(';')[0].trim().toLowerCase(),
      origin,
    });

    return NextResponse.json({
      r2Key,
      uploadUrl: target.uploadUrl,
      publicUrl: target.publicUrl,
      mode: target.mode,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to presign upload' },
      { status: 500 }
    );
  }
}
