import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { getDashboardState } from '@/lib/store';
import { generateTvCopilotPlan, isGeminiConfigured } from '@/lib/gemini-ai';

export async function POST(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;

    const body = (await req.json()) as {
      screenId?: string;
      prompt?: string;
    };
    const prompt = body.prompt?.trim();
    if (!prompt || prompt.length < 3) {
      return NextResponse.json(
        { error: 'Vui lòng nhập yêu cầu ngắn (ví dụ: Giảm 20% bánh cuối ngày tới 20h).' },
        { status: 400 }
      );
    }

    const state = await getDashboardState();
    const screen =
      state.screens.find((s) => s.id === body.screenId) ??
      (session.role === 'venue_owner'
        ? state.screens.find((s) => s.venueId === session.venueId)
        : state.screens[0]);

    if (!screen) {
      return NextResponse.json({ error: 'Không tìm thấy màn hình TV.' }, { status: 404 });
    }
    if (session.role === 'venue_owner' && screen.venueId !== session.venueId) {
      return NextResponse.json(
        { error: 'Bạn chỉ có thể dùng Trợ lý AI cho TV thuộc quán mình.' },
        { status: 403 }
      );
    }

    const venue = state.venues.find((v) => v.id === screen.venueId);
    const scopedPlaylists =
      session.role === 'venue_owner'
        ? state.playlists.filter((p) => p.venueId === session.venueId)
        : state.playlists;

    const plan = await generateTvCopilotPlan({
      prompt,
      screenName: screen.name,
      venueName: venue?.name ?? 'TYM Screen',
      timezone: venue?.timezone ?? 'America/Toronto',
      currentOverlay: screen.overlayConfig ?? null,
      playlists: scopedPlaylists.map((p) => ({ id: p.id, name: p.name })),
    });

    return NextResponse.json({
      screenId: screen.id,
      screenName: screen.name,
      geminiConfigured: isGeminiConfigured(),
      plan,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'AI Copilot failed' },
      { status: 500 }
    );
  }
}
