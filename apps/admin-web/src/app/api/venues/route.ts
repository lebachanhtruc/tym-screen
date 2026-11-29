import { NextResponse } from 'next/server';
import { createVenue } from '@/lib/store';

export async function POST(req: Request) {
  try {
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
