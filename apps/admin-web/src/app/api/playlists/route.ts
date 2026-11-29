import { NextResponse } from 'next/server';
import { createPlaylist, updatePlaylistItems } from '@/lib/store';

export async function POST(req: Request) {
  try {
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
      venueId: body.venueId ?? null,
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
    const body = (await req.json()) as {
      playlistId?: string;
      items?: { mediaId: string; durationSec?: number | null }[];
    };
    if (!body.playlistId || !Array.isArray(body.items)) {
      return NextResponse.json({ error: 'playlistId and items[] are required' }, { status: 400 });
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
