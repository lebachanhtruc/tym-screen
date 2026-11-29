import { NextResponse } from 'next/server';
import { updateScreenSettings } from '@/lib/store';
import type { OrientationDeg } from '@/lib/types';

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

    const screen = await updateScreenSettings(id, {
      name: body.name,
      venueId: body.venueId,
      orientationDeg,
      muted: body.muted,
      defaultPlaylistId: body.defaultPlaylistId,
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
