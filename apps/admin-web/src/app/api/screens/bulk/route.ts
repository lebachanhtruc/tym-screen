import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { bulkUpdateScreensByTag } from '@/lib/store';
import type { FlashNoticeConfig } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession('admin');
    if (errorResponse) return errorResponse;
    const body = (await req.json()) as {
      tag?: string;
      defaultPlaylistId?: string | null;
      flashNotice?: FlashNoticeConfig | null;
      pixelShiftEnabled?: boolean;
      requestRestart?: boolean;
    };

    const tag = body.tag?.trim();
    if (!tag) {
      return NextResponse.json({ error: 'Vui lòng chọn nhóm Tag hoặc Tất cả TV.' }, { status: 400 });
    }

    const updatedCount = await bulkUpdateScreensByTag({
      tag,
      defaultPlaylistId: body.defaultPlaylistId,
      flashNotice: body.flashNotice,
      pixelShiftEnabled: body.pixelShiftEnabled,
      requestRestart: body.requestRestart,
    });

    return NextResponse.json({ ok: true, updatedCount });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Bulk update failed' },
      { status: 400 }
    );
  }
}
