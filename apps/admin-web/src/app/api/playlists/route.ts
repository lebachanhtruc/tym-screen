import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import {
  createPlaylist,
  deletePlaylist,
  renamePlaylist,
  updatePlaylistItems,
} from '@/lib/store';

export async function POST(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;
    const body = (await req.json()) as {
      name?: string;
      description?: string;
      venueId?: string | null;
    };
    if (!body.name?.trim()) {
      return NextResponse.json({ error: 'Tên Playlist không được để trống.' }, { status: 400 });
    }
    const playlist = await createPlaylist({
      name: body.name.trim(),
      description: body.description,
      venueId: session.role === 'venue_owner' ? session.venueId : (body.venueId ?? null),
    });
    return NextResponse.json({ playlist }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create playlist' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;
    const body = (await req.json()) as {
      playlistId?: string;
      name?: string;
      description?: string | null;
      items?: { mediaId: string; durationSec?: number | null }[];
    };
    if (!body.playlistId) {
      return NextResponse.json({ error: 'playlistId is required' }, { status: 400 });
    }
    if (body.name !== undefined && !Array.isArray(body.items)) {
      const playlist = await renamePlaylist(body.playlistId, body.name, body.description);
      return NextResponse.json({ playlist });
    }
    if (!Array.isArray(body.items)) {
      return NextResponse.json({ error: 'items[] is required' }, { status: 400 });
    }
    const playlist = await updatePlaylistItems(body.playlistId, body.items);
    return NextResponse.json({ playlist });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update playlist' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;
    const url = new URL(req.url);
    const id = url.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Thiếu mã Playlist (id).' }, { status: 400 });
    }
    const ok = await deletePlaylist(id);
    if (!ok) {
      return NextResponse.json({ error: 'Không tìm thấy Playlist.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete playlist' },
      { status: 500 }
    );
  }
}
