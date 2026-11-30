import { NextResponse } from 'next/server';
import { getStudioSession } from '@/lib/auth';
import { deleteScreen, getDashboardState, updateScreenSettings } from '@/lib/store';
import type {
  ActiveHoursConfig,
  FlashNoticeConfig,
  OrientationDeg,
  OverlayConfig,
  ScaleMode,
} from '@/lib/types';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getStudioSession();
    if (session?.role === 'venue_owner') {
      const st = await getDashboardState();
      const target = st.screens.find((s) => s.id === id);
      if (!target || target.venueId !== session.venueId) {
        return NextResponse.json(
          { error: 'Bạn chỉ có quyền điều khiển màn hình TV của quán mình.' },
          { status: 403 }
        );
      }
    }
    const body = (await req.json()) as {
      name?: string;
      venueId?: string;
      orientationDeg?: number;
      scaleMode?: string;
      muted?: boolean;
      volumePct?: number;
      defaultPlaylistId?: string | null;
      activeHours?: ActiveHoursConfig | null;
      flashNotice?: FlashNoticeConfig | null;
      overlayConfig?: OverlayConfig | null;
      tags?: string[];
      pixelShiftEnabled?: boolean;
      dailyRestartHour?: number | null;
      requestRestart?: boolean;
      triggerOtaPrompt?: boolean;
      requestScreenshot?: boolean;
      forceBump?: boolean;
    };

    let orientationDeg: OrientationDeg | undefined;
    if (body.orientationDeg !== undefined) {
      if (![0, 90, 180, 270].includes(Number(body.orientationDeg))) {
        return NextResponse.json(
          { error: 'Góc xoay chỉ nhận 0, 90, 180 hoặc 270 độ.' },
          { status: 400 }
        );
      }
      orientationDeg = Number(body.orientationDeg) as OrientationDeg;
    }

    let scaleMode: ScaleMode | undefined;
    if (body.scaleMode !== undefined) {
      if (body.scaleMode !== 'fit' && body.scaleMode !== 'fill') {
        return NextResponse.json(
          { error: 'Tỷ lệ hiển thị chỉ nhận fit hoặc fill.' },
          { status: 400 }
        );
      }
      scaleMode = body.scaleMode;
    }

    if (body.volumePct !== undefined) {
      const v = Number(body.volumePct);
      if (!Number.isFinite(v) || v < 0 || v > 100) {
        return NextResponse.json(
          { error: 'Âm lượng phải nằm trong khoảng 0 đến 100%.' },
          { status: 400 }
        );
      }
    }

    if (body.activeHours !== undefined && body.activeHours !== null) {
      const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
      if (!Array.isArray(body.activeHours.windows)) {
        return NextResponse.json(
          { error: 'activeHours.windows phải là danh sách khung giờ.' },
          { status: 400 }
        );
      }
      for (const w of body.activeHours.windows) {
        if (!timeRe.test(w.startTime) || !timeRe.test(w.endTime)) {
          return NextResponse.json(
            { error: 'Giờ bật/ngủ phải đúng định dạng HH:mm (ví dụ 10:25).' },
            { status: 400 }
          );
        }
      }
    }

    const screen = await updateScreenSettings(id, {
      name: body.name,
      venueId: body.venueId,
      orientationDeg,
      scaleMode,
      muted: body.muted,
      volumePct: body.volumePct !== undefined ? Number(body.volumePct) : undefined,
      defaultPlaylistId: body.defaultPlaylistId,
      activeHours: body.activeHours,
      flashNotice: body.flashNotice,
      overlayConfig: body.overlayConfig,
      tags: Array.isArray(body.tags) ? body.tags : undefined,
      pixelShiftEnabled: body.pixelShiftEnabled,
      dailyRestartHour: body.dailyRestartHour,
      requestRestart: body.requestRestart,
      triggerOtaPrompt: body.triggerOtaPrompt,
      requestScreenshot: body.requestScreenshot,
      forceBump: body.forceBump,
    });
    return NextResponse.json({ screen });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update screen' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getStudioSession();
    if (session?.role === 'venue_owner') {
      return NextResponse.json(
        { error: 'Chỉ TYM Admin mới có quyền ngắt ghép hoặc xóa TV.' },
        { status: 403 }
      );
    }
    const { id } = await context.params;
    const deleted = await deleteScreen(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Không tìm thấy TV để xóa.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete screen' },
      { status: 500 }
    );
  }
}
