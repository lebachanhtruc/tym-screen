import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildDeviceSyncManifest,
  claimScreenByCode,
  createPlaylist,
  createScreenSchedule,
  createVenue,
  getDashboardState,
  normalizePairingCode,
  pollDeviceClaimStatus,
  recordDeviceHeartbeat,
  registerPendingDevice,
  updatePlaylistItems,
  updateScreenSettings,
} from '../store';

let tmpDir = '';

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tym-screen-test-'));
  process.env.TYM_LOCAL_DATA_DIR = tmpDir;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

afterAll(() => {
  delete process.env.TYM_LOCAL_DATA_DIR;
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe('TYM Screen Store — End-to-End Pairing, Sync Manifest & Heartbeat', () => {
  it('normalizes 6-char pairing codes cleanly', () => {
    expect(normalizePairingCode('k9p4m2')).toBe('K9P-4M2');
    expect(normalizePairingCode(' K9P - 4M2 ')).toBe('K9P-4M2');
  });

  it('runs complete TV register -> claim -> one-time token handoff -> sync ETag -> bump -> heartbeat', async () => {
    const initial = await getDashboardState();
    expect(initial.mode).toBe('local');
    expect(initial.venues.length).toBeGreaterThanOrEqual(1);

    // 1. Create a new client venue & playlist
    const venue = await createVenue({
      name: 'Phở Sài Gòn — Montréal',
      timezone: 'America/Toronto',
      address: '123 Rue Sainte-Catherine',
    });
    const playlist = await createPlaylist({
      name: 'Menu Sáng 9:16',
      venueId: venue.id,
    });

    // 2. TV boots and registers for pairing code
    const deviceUuid = 'tcl-firetv-test-unit-99';
    const reg = await registerPendingDevice({ deviceUuid, appVersion: '1.0.0' });
    expect(reg.status).toBe('pending');
    expect(reg.pairingCode).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);

    // Before claim, poll returns pending without token
    const prePoll = await pollDeviceClaimStatus(deviceUuid);
    expect(prePoll.status).toBe('pending');
    expect(prePoll.deviceToken).toBeUndefined();

    // 3. Admin claims TV using the 6-char code
    const claimed = await claimScreenByCode({
      pairingCode: reg.pairingCode.replace('-', '').toLowerCase(),
      venueId: venue.id,
      name: 'TV Cửa Kính Số 2',
      orientationDeg: 270,
      defaultPlaylistId: playlist.id,
      muted: true,
    });
    expect(claimed.screen.status).toBe('paired');
    expect(claimed.screen.orientationDeg).toBe(270);

    // 4. First TV poll receives the one-time plain device token; second poll clears it
    const firstPoll = await pollDeviceClaimStatus(deviceUuid);
    expect(firstPoll.status).toBe('paired');
    expect(firstPoll.deviceToken).toBe(claimed.deviceToken);

    const secondPoll = await pollDeviceClaimStatus(deviceUuid);
    expect(secondPoll.status).toBe('paired');
    expect(secondPoll.deviceToken).toBeUndefined();

    // 5. TV pulls sync manifest with X-Device-Token
    const sync1 = await buildDeviceSyncManifest(claimed.deviceToken, 'http://localhost:3050');
    expect(sync1).not.toBeNull();
    expect(sync1!.manifest.orientationDeg).toBe(270);
    expect(sync1!.manifest.venueName).toBe('Phở Sài Gòn — Montréal');
    const v1 = sync1!.manifest.manifestVersion;
    const etag1 = sync1!.etag;

    // 6. Admin rotates screen to 90° and updates playlist -> manifestVersion & ETag must advance
    await updateScreenSettings(claimed.screen.id, { orientationDeg: 90, muted: false });
    if (initial.mediaAssets.length > 0) {
      await updatePlaylistItems(playlist.id, [
        { mediaId: initial.mediaAssets[0].id, durationSec: 20 },
      ]);
    }
    await createScreenSchedule({
      screenId: claimed.screen.id,
      playlistId: playlist.id,
      name: 'Khung Trưa',
      daysOfWeek: [1, 2, 3, 4, 5],
      startTime: '11:00',
      endTime: '14:00',
      priority: 15,
      enabled: true,
    });

    const sync2 = await buildDeviceSyncManifest(claimed.deviceToken, 'http://localhost:3050');
    expect(sync2!.manifest.orientationDeg).toBe(90);
    expect(sync2!.manifest.muted).toBe(false);
    expect(sync2!.manifest.manifestVersion).toBeGreaterThan(v1);
    expect(sync2!.etag).not.toBe(etag1);
    expect(sync2!.manifest.schedules.length).toBe(1);

    // 7. TV sends heartbeat telemetry including OTA pre-download readiness
    const hbOk = await recordDeviceHeartbeat(claimed.deviceToken, {
      playingTitle: 'Lẩu Thái Tom-Yum 20s',
      manifestVersion: sync2!.manifest.manifestVersion,
      cacheFilesCount: 4,
      freeStorageMb: 4120,
      isOfflineCacheReady: true,
      appVersion: '1.2.0',
      otaReadyVersion: '1.3.0',
    });
    expect(hbOk).toBe(true);

    // 8. Admin triggers remote 1-click OTA prompt -> manifest includes appUpdate + promptRequestedAt
    expect(sync2!.manifest.appUpdate?.versionName).toBe('1.3.0');
    expect(sync2!.manifest.appUpdate?.promptRequestedAt).toBeNull();
    await updateScreenSettings(claimed.screen.id, { triggerOtaPrompt: true });
    const sync3 = await buildDeviceSyncManifest(claimed.deviceToken, 'http://localhost:3050');
    expect(sync3!.manifest.appUpdate?.promptRequestedAt).toBeTruthy();
    expect(sync3!.etag).not.toBe(sync2!.etag);

    const afterState = await getDashboardState();
    const updatedScreen = afterState.screens.find((s) => s.id === claimed.screen.id);
    expect(updatedScreen?.lastPlayingTitle).toBe('Lẩu Thái Tom-Yum 20s');
    expect(updatedScreen?.freeStorageMb).toBe(4120);
    expect(updatedScreen?.otaReadyVersion).toBe('1.3.0');
    expect(updatedScreen?.otaPromptAt).toBeTruthy();

    // 9. Once TV reports v1.3.0 in heartbeat, otaReadyVersion clears automatically
    await recordDeviceHeartbeat(claimed.deviceToken, {
      playingTitle: 'Lẩu Thái Tom-Yum 20s',
      appVersion: '1.3.0',
      otaReadyVersion: '1.3.0',
    });
    const finalState = await getDashboardState();
    const upgradedScreen = finalState.screens.find((s) => s.id === claimed.screen.id);
    expect(upgradedScreen?.appVersion).toBe('1.3.0');
    expect(upgradedScreen?.otaReadyVersion).toBeNull();
  });
});
