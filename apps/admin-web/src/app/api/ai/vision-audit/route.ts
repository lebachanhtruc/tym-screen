import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { getDashboardState, saveScreenVisionAudit } from '@/lib/store';
import { auditScreenScreenshotWithVision, isGeminiConfigured } from '@/lib/gemini-ai';
import { isWithinActiveHours, resolveActivePlaylist } from '@/lib/schedule-evaluator';
import { isTrustedScreenshotUrl } from '@/lib/security';

export async function POST(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;

    const body = (await req.json()) as { screenId?: string };
    if (!body.screenId) {
      return NextResponse.json({ error: 'Thiếu screenId.' }, { status: 400 });
    }

    const state = await getDashboardState();
    const screen = state.screens.find((s) => s.id === body.screenId);
    if (!screen) {
      return NextResponse.json({ error: 'Không tìm thấy màn hình TV.' }, { status: 404 });
    }
    if (session.role === 'venue_owner' && screen.venueId !== session.venueId) {
      return NextResponse.json(
        { error: 'Bạn chỉ có thể kiểm tra TV của quán mình.' },
        { status: 403 }
      );
    }

    if (!screen.lastScreenshotUrl) {
      return NextResponse.json(
        { error: 'TV chưa có ảnh chụp thật nào. Vui lòng bấm nút "Chụp TV" trước rồi chạy AI Kiểm Tra.' },
        { status: 400 }
      );
    }
    const requestOrigin = new URL(req.url).origin;
    if (!isTrustedScreenshotUrl(screen.lastScreenshotUrl, requestOrigin)) {
      return NextResponse.json(
        { error: 'URL ảnh chụp TV không thuộc nguồn lưu trữ TYM Screen hợp lệ.' },
        { status: 400 }
      );
    }

    const venue = state.venues.find((v) => v.id === screen.venueId);
    const tz = venue?.timezone ?? 'America/Toronto';
    const awakeNow = isWithinActiveHours({ activeHours: screen.activeHours, timezone: tz });
    const resolved = resolveActivePlaylist({
      schedules: state.schedules.filter((sc) => sc.screenId === screen.id),
      defaultPlaylistId: screen.defaultPlaylistId ?? null,
      timezone: tz,
    });
    const activePlName =
      state.playlists.find((p) => p.id === resolved.playlistId)?.name ?? 'Chưa gán Playlist';

    const audit = await auditScreenScreenshotWithVision({
      screenshotUrl: screen.lastScreenshotUrl,
      screenName: screen.name,
      venueName: venue?.name ?? 'TYM Screen',
      expectedOrientationDeg: screen.orientationDeg,
      expectedPlaylistName: activePlName,
      expectedAwake: awakeNow,
    });

    await saveScreenVisionAudit(screen.id, audit);

    return NextResponse.json({
      audit,
      geminiConfigured: isGeminiConfigured(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Vision QA audit failed' },
      { status: 500 }
    );
  }
}
