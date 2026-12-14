import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  authenticateStudioUser,
  buildDeviceSyncManifest,
  bulkUpdateScreensByTag,
  claimScreenByCode,
  createPlaylist,
  createScreenSchedule,
  createStudioUser,
  createVenue,
  deletePlaylist,
  deleteScreen,
  deleteStudioUser,
  deleteVenue,
  evaluateOfflineAlerts,
  getDashboardState,
  getProofOfPlayReport,
  normalizePairingCode,
  pollDeviceClaimStatus,
  recordDeviceHeartbeat,
  recordDeviceScreenshot,
  registerPendingDevice,
  repairScreenByCode,
  runOfflineAlertSweep,
  saveScreenVisionAudit,
  updateAlertSettings,
  updateCustomDomain,
  updatePlaylistItems,
  updateScreenSettings,
  updateVenue,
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
      otaReadyVersion: '1.10.0',
    });
    expect(hbOk).toBe(true);

    // 8. Admin triggers remote 1-click OTA prompt -> manifest includes appUpdate + promptRequestedAt
    expect(sync2!.manifest.appUpdate?.versionName).toBe('1.10.0');
    expect(sync2!.manifest.appUpdate?.promptRequestedAt).toBeNull();
    await updateScreenSettings(claimed.screen.id, { triggerOtaPrompt: true });
    const sync3 = await buildDeviceSyncManifest(claimed.deviceToken, 'http://localhost:3050');
    expect(sync3!.manifest.appUpdate?.promptRequestedAt).toBeTruthy();
    expect(sync3!.etag).not.toBe(sync2!.etag);

    const afterState = await getDashboardState();
    const updatedScreen = afterState.screens.find((s) => s.id === claimed.screen.id);
    expect(updatedScreen?.lastPlayingTitle).toBe('Lẩu Thái Tom-Yum 20s');
    expect(updatedScreen?.freeStorageMb).toBe(4120);
    expect(updatedScreen?.otaReadyVersion).toBe('1.10.0');
    expect(updatedScreen?.otaPromptAt).toBeTruthy();

    // 9. Once TV reports v1.10.0 in heartbeat, otaReadyVersion clears automatically
    await recordDeviceHeartbeat(claimed.deviceToken, {
      playingTitle: 'Lẩu Thái Tom-Yum 20s',
      appVersion: '1.10.0',
      otaReadyVersion: '1.10.0',
    });
    const finalState = await getDashboardState();
    const upgradedScreen = finalState.screens.find((s) => s.id === claimed.screen.id);
    expect(upgradedScreen?.appVersion).toBe('1.10.0');
    expect(upgradedScreen?.otaReadyVersion).toBeNull();

    // 10. Sprint 1 + Sprint 3: scaleMode, volumePct, screenshot, tags, pixelShift, restart & bulk push
    await updateScreenSettings(claimed.screen.id, {
      name: 'TV Cửa Kính Số 2 — Renamed',
      scaleMode: 'fill',
      volumePct: 35,
      tags: ['brossard', 'cua-kinh'],
      pixelShiftEnabled: true,
      requestRestart: true,
      requestScreenshot: true,
    });
    const sync4 = await buildDeviceSyncManifest(claimed.deviceToken, 'http://localhost:3050');
    expect(sync4!.manifest.scaleMode).toBe('fill');
    expect(sync4!.manifest.volumePct).toBe(35);
    expect(sync4!.manifest.pixelShiftEnabled).toBe(true);
    expect(sync4!.manifest.restartRequestedAt).toBeTruthy();
    expect(sync4!.manifest.screenshotRequestedAt).toBeTruthy();

    const bulkCount = await bulkUpdateScreensByTag({
      tag: 'brossard',
      pixelShiftEnabled: false,
    });
    expect(bulkCount).toBeGreaterThanOrEqual(1);
    const sync5 = await buildDeviceSyncManifest(claimed.deviceToken, 'http://localhost:3050');
    expect(sync5!.manifest.pixelShiftEnabled).toBe(false);

    const shotOk = await recordDeviceScreenshot(
      claimed.deviceToken,
      'https://example.com/screenshots/latest.jpg?t=1'
    );
    expect(shotOk).toBe(true);
    const afterShot = (await getDashboardState()).screens.find((s) => s.id === claimed.screen.id);
    expect(afterShot?.lastScreenshotUrl).toContain('screenshots/latest.jpg');
    expect(afterShot?.screenshotRequestedAt).toBeNull();

    // Active-hours-aware offline alert evaluation + Sprint 5 deduplication & recovery sweep
    await updateAlertSettings({ offlineThresholdMin: 15 });
    const futureCheck = new Date(Date.now() + 25 * 60 * 1000);
    const alerts = await evaluateOfflineAlerts(futureCheck);
    expect(alerts.some((a) => a.screenId === claimed.screen.id)).toBe(true);

    const sweep1 = await runOfflineAlertSweep(futureCheck);
    expect(sweep1.newlyOffline.some((a) => a.screenId === claimed.screen.id)).toBe(true);
    // Second sweep during same outage must NOT re-alert (anti-spam deduplication)
    const sweep2 = await runOfflineAlertSweep(futureCheck);
    expect(sweep2.newlyOffline.some((a) => a.screenId === claimed.screen.id)).toBe(false);
    // Once back online (now), sweep reports recovery and clears alert lock
    const sweepRecovered = await runOfflineAlertSweep(new Date());
    expect(sweepRecovered.recovered.some((r) => r.screenId === claimed.screen.id)).toBe(true);

    // Sprint 6: persist AI Vision QA audit result
    const audit = await saveScreenVisionAudit(claimed.screen.id, {
      status: 'healthy',
      summary: 'Màn hình hiển thị rõ nét menu 4K.',
      detectedIssues: [],
      recommendedAction: null,
      checkedAt: new Date().toISOString(),
      model: 'gemini-4-hydrogen',
      screenshotUrl: 'https://example.com/screenshots/latest.jpg',
    });
    expect(audit.status).toBe('healthy');

    // Sprint 4: Client Portal user RBAC + Proof of Play report + Custom Domain
    const owner = await createStudioUser({
      email: 'owner@phosaigon.ca',
      displayName: 'Chủ quán Phở Sài Gòn',
      password: 'securePassword123',
      role: 'venue_owner',
      venueId: venue.id,
    });
    const loginOk = await authenticateStudioUser('owner@phosaigon.ca', 'securePassword123');
    expect(loginOk?.role).toBe('venue_owner');
    expect(loginOk?.venueId).toBe(venue.id);
    expect(await authenticateStudioUser('owner@phosaigon.ca', 'wrong')).toBeNull();

    const pop = await getProofOfPlayReport({ days: 30, venueId: venue.id });
    expect(pop.screens.length).toBeGreaterThanOrEqual(1);
    expect(pop.clips.some((c) => c.title.includes('Lẩu Thái'))).toBe(true);

    expect(await updateCustomDomain('https://screen.tymproduction.ca/')).toBe('screen.tymproduction.ca');
    expect(await deleteStudioUser(owner.id)).toBe(true);

    // Venue edit + deletion guard while screen still attached -> delete screen -> delete playlist -> delete venue
    const renamedVenue = await updateVenue(venue.id, { name: 'Phở Sài Gòn — Downtown' });
    expect(renamedVenue.name).toBe('Phở Sài Gòn — Downtown');
    await expect(deleteVenue(venue.id)).rejects.toThrow(/VENUE_HAS_SCREENS/);

    expect(await deleteScreen(claimed.screen.id)).toBe(true);
    expect(await deletePlaylist(playlist.id)).toBe(true);
    expect(await deleteVenue(venue.id)).toBe(true);
  });

  it('re-pairs an existing TV with a new 6-char code while preserving 100% settings and preventing duplicates', async () => {
    const venue = await createVenue({ name: 'Salon Nail Luxe', timezone: 'America/Toronto' });
    const playlist = await createPlaylist({ venueId: venue.id, name: 'Menu Nail 4K' });
    const oldReg = await registerPendingDevice({ deviceUuid: 'tv-old-box-001', appVersion: '1.1.0' });
    const claimed = await claimScreenByCode({
      pairingCode: oldReg.pairingCode,
      venueId: venue.id,
      name: 'TV Quầy Lễ Tân',
      orientationDeg: 90,
      defaultPlaylistId: playlist.id,
      muted: true,
    });
    const oldClaim = await pollDeviceClaimStatus('tv-old-box-001');
    expect(oldClaim.deviceToken).toBeTruthy();

    await updateScreenSettings(claimed.screen.id, {
      scaleMode: 'fill',
      volumePct: 60,
      tags: ['front-window'],
      pixelShiftEnabled: true,
      activeHours: {
        enabled: true,
        windows: [{ daysOfWeek: [1, 2, 3, 4, 5], startTime: '09:30', endTime: '20:00' }],
      },
      overlayConfig: {
        qrEnabled: true,
        qrUrl: 'https://example.com/book',
        qrLabel: 'Book online',
        qrPosition: 'bottom-right',
        tickerEnabled: true,
        tickerText: '20% off Gel Manicure',
      },
    });
    const schedule = await createScreenSchedule({
      screenId: claimed.screen.id,
      playlistId: playlist.id,
      name: 'Weekend Loop',
      daysOfWeek: [6, 7],
      startTime: '10:00',
      endTime: '19:00',
      priority: 5,
      enabled: true,
    });

    // Simulate reinstalling app or swapping Fire Stick -> new pending device code
    const newReg = await registerPendingDevice({ deviceUuid: 'tv-new-stick-002', appVersion: '1.9.0' });
    const beforeCount = (await getDashboardState()).screens.filter((s) => s.status === 'paired').length;

    const repaired = await repairScreenByCode({
      screenId: claimed.screen.id,
      pairingCode: newReg.pairingCode.replace('-', '').toLowerCase(),
    });

    expect(repaired.screen.id).toBe(claimed.screen.id);
    expect(repaired.previousDeviceUuid).toBe('tv-old-box-001');
    expect(repaired.screen.deviceUuid).toBe('tv-new-stick-002');
    expect(repaired.screen.appVersion).toBe('1.9.0');
    expect(repaired.screen.name).toBe('TV Quầy Lễ Tân');
    expect(repaired.screen.venueId).toBe(venue.id);
    expect(repaired.screen.orientationDeg).toBe(90);
    expect(repaired.screen.scaleMode).toBe('fill');
    expect(repaired.screen.defaultPlaylistId).toBe(playlist.id);
    expect(repaired.screen.activeHours?.enabled).toBe(true);
    expect(repaired.screen.overlayConfig?.qrEnabled).toBe(true);
    expect(repaired.screen.tags).toEqual(['front-window']);

    // Zero duplicate screens left behind
    const stateAfter = await getDashboardState();
    expect(stateAfter.screens.filter((s) => s.status === 'paired').length).toBe(beforeCount);
    expect(stateAfter.schedules.some((sc) => sc.id === schedule.id && sc.screenId === claimed.screen.id)).toBe(true);

    // New Fire Stick picks up its one-time device token and can sync immediately
    const newClaim = await pollDeviceClaimStatus('tv-new-stick-002');
    expect(newClaim.status).toBe('paired');
    expect(newClaim.screenId).toBe(claimed.screen.id);
    expect(newClaim.deviceToken).toBeTruthy();

    const sync = await buildDeviceSyncManifest(newClaim.deviceToken!, 'http://localhost:3050');
    expect(sync?.manifest.screenId).toBe(claimed.screen.id);
    expect(sync?.manifest.orientationDeg).toBe(90);
    expect(sync?.manifest.activeHours?.enabled).toBe(true);
    expect(sync?.manifest.schedules.length).toBe(1);

    // Old uninstalled box token is revoked immediately
    expect(await buildDeviceSyncManifest(oldClaim.deviceToken!, 'http://localhost:3050')).toBeNull();

    // Invalid code rejected cleanly
    await expect(
      repairScreenByCode({ screenId: claimed.screen.id, pairingCode: 'ZZZ-999' })
    ).rejects.toThrow(/không tồn tại|hết hạn/);

    // Cleanup
    await deleteScreen(claimed.screen.id);
    await deletePlaylist(playlist.id);
    await deleteVenue(venue.id);
  });
});
