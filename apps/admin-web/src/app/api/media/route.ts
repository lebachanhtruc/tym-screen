import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { isAllowedMediaMimeType } from '@/lib/security';
import {
  deleteMediaAsset,
  getDashboardState,
  isVenueSuspended,
  recordAuditLog,
  registerMediaAsset,
} from '@/lib/store';
import { deleteMediaObject } from '@/lib/r2';
import type { MediaType } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;
    if (session.role === 'venue_owner' && (await isVenueSuspended(session.venueId))) {
      return NextResponse.json(
        { error: 'Gói dịch vụ đang tạm ngưng (Service suspendu). Vui lòng liên hệ TYM Production.' },
        { status: 402 }
      );
    }
    const body = (await req.json()) as {
      venueId?: string | null;
      title: string;
      mediaType: MediaType;
      mimeType: string;
      r2Key: string;
      publicUrl: string;
      sha256: string;
      fileSizeBytes: number;
      durationSec?: number;
      width?: number | null;
      height?: number | null;
    };

    if (!body.title || !body.r2Key || !body.publicUrl || !body.sha256) {
      return NextResponse.json({ error: 'Missing required media metadata' }, { status: 400 });
    }
    if (!isAllowedMediaMimeType(body.mimeType)) {
      return NextResponse.json(
        { error: 'Định dạng media không hợp lệ. Chỉ hỗ trợ MP4, MOV, JPG, PNG, WebP.' },
        { status: 400 }
      );
    }

    const asset = await registerMediaAsset({
      venueId: session.role === 'venue_owner' ? session.venueId : (body.venueId ?? null),
      title: body.title.trim(),
      mediaType: body.mediaType,
      mimeType: body.mimeType,
      r2Key: body.r2Key,
      publicUrl: body.publicUrl,
      sha256: body.sha256,
      fileSizeBytes: Math.max(1, Number(body.fileSizeBytes) || 1),
      durationSec: Math.max(1, Math.round(Number(body.durationSec) || 10)),
      width: body.width ?? null,
      height: body.height ?? null,
    });

    await recordAuditLog({
      session,
      venueId: asset.venueId,
      action: 'media.upload',
      targetType: 'media',
      targetId: asset.id,
      targetName: asset.title,
      summary: `Tải lên ${asset.mediaType === 'video' ? 'video' : 'ảnh'} "${asset.title}"`,
    });

    return NextResponse.json({ asset }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to register media' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;
    if (session.role === 'venue_owner' && (await isVenueSuspended(session.venueId))) {
      return NextResponse.json(
        { error: 'Gói dịch vụ đang tạm ngưng (Service suspendu). Vui lòng liên hệ TYM Production.' },
        { status: 402 }
      );
    }
    const id = new URL(req.url).searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    }

    if (session.role === 'venue_owner') {
      const state = await getDashboardState();
      const target = state.mediaAssets.find((m) => m.id === id);
      if (!target || target.venueId !== session.venueId) {
        return NextResponse.json(
          { error: 'Bạn chỉ có quyền xóa video/ảnh của quán mình.' },
          { status: 403 }
        );
      }
    }

    const deleted = await deleteMediaAsset(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Media not found' }, { status: 404 });
    }
    await deleteMediaObject(deleted.r2Key);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to delete media';
    const status = msg.startsWith('MEDIA_IN_USE') ? 409 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
