import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { createScreenSchedule, deleteScreenSchedule, getDashboardState } from '@/lib/store';

export async function POST(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;
    const body = (await req.json()) as {
      screenId?: string;
      playlistId?: string;
      name?: string;
      daysOfWeek?: number[];
      startTime?: string;
      endTime?: string;
      startDate?: string | null;
      endDate?: string | null;
      priority?: number;
      enabled?: boolean;
    };

    if (!body.screenId || !body.playlistId || !body.name?.trim()) {
      return NextResponse.json(
        { error: 'Cần chọn TV, Playlist và tên khung giờ.' },
        { status: 400 }
      );
    }

    if (session.role === 'venue_owner') {
      const state = await getDashboardState();
      const targetScreen = state.screens.find((s) => s.id === body.screenId);
      const targetPlaylist = state.playlists.find((p) => p.id === body.playlistId);
      if (
        !targetScreen ||
        targetScreen.venueId !== session.venueId ||
        !targetPlaylist ||
        targetPlaylist.venueId !== session.venueId
      ) {
        return NextResponse.json(
          { error: 'Bạn chỉ có quyền tạo lịch phát cho TV và Playlist thuộc quán mình.' },
          { status: 403 }
        );
      }
    }

    const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!body.startTime || !body.endTime || !timeRe.test(body.startTime) || !timeRe.test(body.endTime)) {
      return NextResponse.json(
        { error: 'Giờ bắt đầu / kết thúc phải có định dạng HH:mm (ví dụ 10:30).' },
        { status: 400 }
      );
    }

    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    const startDate = body.startDate?.trim() || null;
    const endDate = body.endDate?.trim() || null;
    if ((startDate && !dateRe.test(startDate)) || (endDate && !dateRe.test(endDate))) {
      return NextResponse.json(
        { error: 'Ngày bắt đầu / kết thúc phải có định dạng YYYY-MM-DD.' },
        { status: 400 }
      );
    }
    if (startDate && endDate && startDate > endDate) {
      return NextResponse.json(
        { error: 'Ngày bắt đầu không được lớn hơn ngày kết thúc.' },
        { status: 400 }
      );
    }

    const days = Array.isArray(body.daysOfWeek)
      ? body.daysOfWeek.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
      : [1, 2, 3, 4, 5, 6, 7];

    if (days.length === 0) {
      return NextResponse.json(
        { error: 'Cần chọn ít nhất 1 ngày trong tuần.' },
        { status: 400 }
      );
    }

    const schedule = await createScreenSchedule({
      screenId: body.screenId,
      playlistId: body.playlistId,
      name: body.name.trim(),
      daysOfWeek: days,
      startTime: body.startTime,
      endTime: body.endTime,
      startDate,
      endDate,
      priority: Number.isFinite(body.priority) ? Number(body.priority) : 10,
      enabled: body.enabled ?? true,
    });

    return NextResponse.json({ schedule }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create schedule' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Missing schedule id' }, { status: 400 });
    }

    if (session.role === 'venue_owner') {
      const state = await getDashboardState();
      const targetSchedule = state.schedules.find((sc) => sc.id === id);
      const targetScreen = targetSchedule
        ? state.screens.find((s) => s.id === targetSchedule.screenId)
        : null;
      if (!targetScreen || targetScreen.venueId !== session.venueId) {
        return NextResponse.json(
          { error: 'Bạn chỉ có quyền xóa lịch phát thuộc TV của quán mình.' },
          { status: 403 }
        );
      }
    }

    await deleteScreenSchedule(id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete schedule' },
      { status: 400 }
    );
  }
}
