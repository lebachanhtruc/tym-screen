import { NextResponse } from 'next/server';
import { getDashboardState, isSupabaseConfigured } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const startedAt = Date.now();
  try {
    const state = await getDashboardState();
    return NextResponse.json(
      {
        status: 'ok',
        service: 'tym-screen-studio',
        version: '2.0.0',
        mode: isSupabaseConfigured() ? 'cloud' : 'local',
        venues: state.venues.length,
        screens: state.screens.length,
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch {
    return NextResponse.json(
      {
        status: 'degraded',
        service: 'tym-screen-studio',
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
