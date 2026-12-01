import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { listAuditLogs } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession();
    if (errorResponse || !session) return errorResponse!;

    const url = new URL(req.url);
    const limit = Number(url.searchParams.get('limit')) || 40;
    const requestedVenueId = url.searchParams.get('venueId')?.trim() || null;

    const effectiveVenueId =
      session.role === 'venue_owner'
        ? session.venueId
        : requestedVenueId === 'all'
          ? null
          : requestedVenueId;

    const logs = await listAuditLogs({ venueId: effectiveVenueId, limit });
    return NextResponse.json({ logs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load audit logs' },
      { status: 500 }
    );
  }
}
