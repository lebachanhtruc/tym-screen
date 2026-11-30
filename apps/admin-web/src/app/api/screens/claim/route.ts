import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { claimScreenByCode } from '@/lib/store';
import type { OrientationDeg } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession('admin');
    if (errorResponse) return errorResponse;
    const body = (await req.json()) as {
      pairingCode?: string;
      venueId?: string;
      name?: string;
      orientationDeg?: OrientationDeg;
      defaultPlaylistId?: string | null;
      muted?: boolean;
    };
    if (!body.pairingCode || !body.venueId || !body.name?.trim()) {
      return NextResponse.json(
        { error: 'Cần nhập mã ghép 6 ký tự, chọn Quán và đặt tên TV.' },
        { status: 400 }
      );
    }
    const allowedDeg = [0, 90, 180, 270];
    const deg = allowedDeg.includes(Number(body.orientationDeg))
      ? (Number(body.orientationDeg) as OrientationDeg)
      : 0;

    const result = await claimScreenByCode({
      pairingCode: body.pairingCode,
      venueId: body.venueId,
      name: body.name.trim(),
      orientationDeg: deg,
      defaultPlaylistId: body.defaultPlaylistId ?? null,
      muted: body.muted ?? false,
    });
    return NextResponse.json({ screen: result.screen }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Claim failed' },
      { status: 400 }
    );
  }
}
