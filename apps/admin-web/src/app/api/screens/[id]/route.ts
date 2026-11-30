import { NextResponse } from 'next/server';
import { updateScreenSettings } from '@/lib/store';
import type { ActiveHoursConfig, OrientationDeg } from '@/lib/types';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      name?: string;
      venueId?: string;
      orientationDeg?: number;
      muted?: boolean;
      defaultPlaylistId?: string | null;
      activeHours?: ActiveHoursConfig | null;
      triggerOtaPrompt?: boolean;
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

    if (body.activeHours !== undefined && body.activeHours !== null) {
      const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
      if (!Array.isArray(body.activeHours.windows)) {
        return NextResponse.json({ error: 'activeHours.windows phải là danh sách khung giờ.' }, { status: 400 });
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
      muted: body.muted,
      defaultPlaylistId: body.defaultPlaylistId,
      activeHours: body.activeHours,
      triggerOtaPrompt: body.triggerOtaPrompt,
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
