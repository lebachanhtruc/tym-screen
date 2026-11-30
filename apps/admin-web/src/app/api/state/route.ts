import { NextResponse } from 'next/server';
import {
  evaluateOfflineAlerts,
  getAlertSettings,
  getDashboardState,
} from '@/lib/store';
import { isR2Configured } from '@/lib/r2';
import { getLatestAppRelease } from '@/lib/app-release';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [state, alertSettings, offlineAlerts] = await Promise.all([
      getDashboardState(),
      getAlertSettings(),
      evaluateOfflineAlerts(),
    ]);
    return NextResponse.json({
      ...state,
      storageMode: isR2Configured() ? 'r2' : 'local',
      latestAppRelease: getLatestAppRelease(),
      alertSettings,
      offlineAlerts,
      serverTimeIso: new Date().toISOString(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load dashboard state';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
