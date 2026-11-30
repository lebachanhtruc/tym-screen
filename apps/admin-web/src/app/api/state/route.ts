import { NextResponse } from 'next/server';
import {
  evaluateOfflineAlerts,
  getAlertSettings,
  getCustomDomain,
  getDashboardState,
  listStudioUsers,
} from '@/lib/store';
import { isR2Configured } from '@/lib/r2';
import { getLatestAppRelease } from '@/lib/app-release';
import { requireStudioSession } from '@/lib/auth';
import { sanitizeAlertSettingsForClient } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { session, errorResponse } = await requireStudioSession();
    if (errorResponse) return errorResponse;
    const [state, alertSettings, offlineAlerts, customDomain, studioUsers] = await Promise.all([
      getDashboardState(),
      getAlertSettings(),
      evaluateOfflineAlerts(),
      getCustomDomain(),
      session.role === 'admin' ? listStudioUsers() : Promise.resolve([]),
    ]);

    // Strict server-side tenant isolation for Client Portal (venue_owner) accounts
    if (session?.role === 'venue_owner' && session.venueId) {
      const scopedVenueId = session.venueId;
      const scopedScreens = state.screens.filter((s) => s.venueId === scopedVenueId);
      const scopedScreenIds = new Set(scopedScreens.map((s) => s.id));
      const scopedVenues = state.venues.filter((v) => v.id === scopedVenueId);
      const scopedMedia = state.mediaAssets.filter((m) => m.venueId === scopedVenueId);
      const scopedPlaylists = state.playlists.filter((p) => p.venueId === scopedVenueId);
      const scopedSchedules = state.schedules.filter((sc) => scopedScreenIds.has(sc.screenId));
      const scopedAlerts = offlineAlerts.filter((a) => scopedScreenIds.has(a.screenId));

      return NextResponse.json({
        mode: state.mode,
        venues: scopedVenues,
        mediaAssets: scopedMedia,
        playlists: scopedPlaylists,
        screens: scopedScreens,
        schedules: scopedSchedules,
        storageMode: isR2Configured() ? 'r2' : 'local',
        latestAppRelease: getLatestAppRelease(),
        offlineAlerts: scopedAlerts,
        customDomain,
        session,
        studioUsers: [],
        serverTimeIso: new Date().toISOString(),
      });
    }

    return NextResponse.json({
      ...state,
      storageMode: isR2Configured() ? 'r2' : 'local',
      latestAppRelease: getLatestAppRelease(),
      alertSettings: sanitizeAlertSettingsForClient(alertSettings),
      offlineAlerts,
      customDomain,
      session,
      studioUsers,
      serverTimeIso: new Date().toISOString(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load dashboard state';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
