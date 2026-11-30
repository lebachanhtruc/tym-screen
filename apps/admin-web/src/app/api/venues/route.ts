import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { createVenue, deleteVenue, updateVenue } from '@/lib/store';

export async function POST(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession('admin');
    if (errorResponse) return errorResponse;
    const body = (await req.json()) as {
      name?: string;
      timezone?: string;
      address?: string;
      phone?: string;
    };
    if (!body.name?.trim()) {
      return NextResponse.json({ error: 'Tên quán không được để trống.' }, { status: 400 });
    }
    const venue = await createVenue({
      name: body.name.trim(),
      timezone: body.timezone || 'America/Toronto',
      address: body.address,
      phone: body.phone,
    });
    return NextResponse.json({ venue }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create venue' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession('admin');
    if (errorResponse) return errorResponse;
    const body = (await req.json()) as {
      id?: string;
      name?: string;
      timezone?: string;
      address?: string | null;
      phone?: string | null;
    };
    if (!body.id) {
      return NextResponse.json({ error: 'Thiếu mã quán (id).' }, { status: 400 });
    }
    if (body.name !== undefined && !body.name.trim()) {
      return NextResponse.json({ error: 'Tên quán không được để trống.' }, { status: 400 });
    }
    const venue = await updateVenue(body.id, {
      name: body.name,
      timezone: body.timezone,
      address: body.address,
      phone: body.phone,
    });
    return NextResponse.json({ venue });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update venue' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession('admin');
    if (errorResponse) return errorResponse;
    const url = new URL(req.url);
    const id = url.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Thiếu mã quán (id).' }, { status: 400 });
    }
    const ok = await deleteVenue(id);
    if (!ok) {
      return NextResponse.json({ error: 'Không tìm thấy quán.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete venue' },
      { status: 400 }
    );
  }
}
