import { NextResponse } from 'next/server';
import { getStudioSession } from '@/lib/auth';
import { getProofOfPlayReport } from '@/lib/store';

export const dynamic = 'force-dynamic';

function csvEscape(value: string | number | null | undefined): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: Request) {
  try {
    const session = await getStudioSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(req.url);
    const days = Number(url.searchParams.get('days')) || 30;
    const requestedVenueId = url.searchParams.get('venueId')?.trim() || null;
    const format = url.searchParams.get('format')?.toLowerCase();

    // Enforce strict tenant isolation for venue_owner role
    const effectiveVenueId =
      session.role === 'venue_owner' ? session.venueId : requestedVenueId === 'all' ? null : requestedVenueId;

    const report = await getProofOfPlayReport({ days, venueId: effectiveVenueId });

    if (format === 'csv') {
      const lines: string[] = [
        'Loai,Ten Man Hinh / Video,Quan,So Phut / Luot Heartbeat,So Gio Uoc Tinh,Ty Le (%)',
      ];
      for (const s of report.screens) {
        lines.push(
          [
            'Man Hinh TV',
            s.screenName,
            s.venueName,
            s.activePlaybackHeartbeats,
            s.estimatedPlaybackHours,
            '',
          ]
            .map(csvEscape)
            .join(',')
        );
      }
      for (const c of report.clips) {
        lines.push(
          ['Video / Clip', c.title, '', c.activeMinutes, c.estimatedHours, `${c.sharePct}%`]
            .map(csvEscape)
            .join(',')
        );
      }
      for (const q of report.qrScansByScreen) {
        lines.push(
          ['Luot Quet QR', q.screenName, q.venueName, q.scans, '', '']
            .map(csvEscape)
            .join(',')
        );
      }
      const csvBody = `\uFEFF${lines.join('\n')}\n`;
      return new NextResponse(csvBody, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="tym-screen-proof-of-play-${report.days}d.csv"`,
        },
      });
    }

    return NextResponse.json(report);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to build Proof of Play report' },
      { status: 500 }
    );
  }
}
