import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  authenticateStudioUser,
  buildDeviceSyncManifest,
  changeStudioUserPassword,
  createCommercialLead,
  createStudioUser,
  createVenue,
  getDashboardState,
  getProofOfPlayReport,
  isVenueSuspended,
  listAuditLogs,
  listCommercialLeads,
  recordAuditLog,
  resolveAndRecordQrScan,
  updateScreenSettings,
  updateVenue,
} from '../store';
import { isSafeExternalUrl, verifyStripeWebhookSignature } from '../security';

describe('Founder Phase 1 -> 2 Commercial Readiness', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tym-commercial-'));
    process.env.TYM_LOCAL_DATA_DIR = tmpDir;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    delete process.env.TYM_LOCAL_DATA_DIR;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('wraps safe QR URLs through /q/<screenId> and records ROI scans in Proof of Play', async () => {
    const state = await getDashboardState();
    const screen = state.screens[0];

    await updateScreenSettings(screen.id, {
      overlayConfig: {
        qrEnabled: true,
        qrUrl: 'https://g.page/r/patisserie-dzung/review',
        qrLabel: 'Đánh giá 5★',
        qrPosition: 'bottom-right',
        tickerEnabled: false,
      },
    });

    const sync = await buildDeviceSyncManifest(
      'tym_dev_pilot_patisserie_dzung_demo_token',
      'https://tym-screen.vercel.app'
    );
    expect(sync).not.toBeNull();
    expect(sync!.manifest.overlayConfig?.qrUrl).toBe(
      `https://tym-screen.vercel.app/q/${screen.id}`
    );

    const scan1 = await resolveAndRecordQrScan({
      screenId: screen.id,
      userAgent: 'iPhone Safari',
      country: 'CA',
    });
    const scan2 = await resolveAndRecordQrScan({
      screenId: screen.id,
      userAgent: 'Android Chrome',
      country: 'CA',
    });
    expect(scan1?.targetUrl).toBe('https://g.page/r/patisserie-dzung/review');
    expect(scan2?.targetUrl).toBe('https://g.page/r/patisserie-dzung/review');

    const report = await getProofOfPlayReport({ days: 30 });
    expect(report.totalQrScans).toBe(2);
    expect(report.qrScansByScreen.find((s) => s.screenId === screen.id)?.scans).toBe(2);
  });

  it('rejects unsafe QR / redirect URLs (XSS & SSRF open-redirect protection)', () => {
    expect(isSafeExternalUrl('https://patisseriedzung.ca/menu')).toBe(true);
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalUrl('http://127.0.0.1/admin')).toBe(false);
    expect(isSafeExternalUrl('http://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
  });

  it('enforces Venue subscription suspension on TV sync manifest and clears upon reactivation', async () => {
    const state = await getDashboardState();
    const venue = state.venues[0];

    expect(await isVenueSuspended(venue.id)).toBe(false);

    await updateVenue(venue.id, {
      billingStatus: 'suspended',
      suspendedReason: 'Quá hạn thanh toán tháng 11.',
    });
    expect(await isVenueSuspended(venue.id)).toBe(true);

    const suspendedSync = await buildDeviceSyncManifest(
      'tym_dev_pilot_patisserie_dzung_demo_token',
      'https://tym-screen.vercel.app'
    );
    expect(suspendedSync?.manifest.flashNotice?.enabled).toBe(true);
    expect(suspendedSync?.manifest.flashNotice?.mode).toBe('fullscreen');
    expect(suspendedSync?.manifest.flashNotice?.message).toContain('Quá hạn thanh toán');
    expect(suspendedSync?.etag).toContain('-suspended');

    await updateVenue(venue.id, {
      billingStatus: 'active',
      suspendedReason: null,
    });
    expect(await isVenueSuspended(venue.id)).toBe(false);
    const activeSync = await buildDeviceSyncManifest(
      'tym_dev_pilot_patisserie_dzung_demo_token',
      'https://tym-screen.vercel.app'
    );
    expect(activeSync?.etag).toContain('-active');
  });

  it('allows venue owners to self-service change passwords securely', async () => {
    const state = await getDashboardState();
    const user = await createStudioUser({
      email: 'owner@dzung.ca',
      displayName: 'Chị Dung',
      password: 'OldPassword123',
      role: 'venue_owner',
      venueId: state.venues[0].id,
    });

    await expect(
      changeStudioUserPassword({
        userId: user.id,
        currentPassword: 'WrongPassword',
        newPassword: 'NewStrongPassword99!',
      })
    ).rejects.toThrow();

    await expect(
      changeStudioUserPassword({
        userId: user.id,
        currentPassword: 'OldPassword123',
        newPassword: 'short',
      })
    ).rejects.toThrow();

    await changeStudioUserPassword({
      userId: user.id,
      currentPassword: 'OldPassword123',
      newPassword: 'NewStrongPassword99!',
    });

    expect(await authenticateStudioUser('owner@dzung.ca', 'OldPassword123')).toBeNull();
    expect(await authenticateStudioUser('owner@dzung.ca', 'NewStrongPassword99!')).not.toBeNull();
  });

  it('records and isolates Audit Logs by tenant and persists Commercial Leads', async () => {
    const state = await getDashboardState();
    const v1 = state.venues[0];
    const v2 = await createVenue({
      name: 'Phở Sài Gòn — Montréal',
      timezone: 'America/Toronto',
      planTier: 'starter',
      billingStatus: 'trial',
    });

    await recordAuditLog({
      session: {
        role: 'venue_owner',
        userId: 'u1',
        email: 'dzung@resto.ca',
        displayName: 'Dzung',
        venueId: v1.id,
      },
      action: 'screen.update',
      targetType: 'screen',
      summary: 'Đổi playlist cửa kính',
    });

    await recordAuditLog({
      session: {
        role: 'admin',
        userId: 'agency-master',
        email: 'admin@tymproduction.ca',
        displayName: 'Admin',
        venueId: null,
      },
      venueId: v2.id,
      action: 'venue.create',
      targetType: 'venue',
      summary: 'Tạo quán Phở Sài Gòn',
    });

    const v1Logs = await listAuditLogs({ venueId: v1.id });
    expect(v1Logs).toHaveLength(1);
    expect(v1Logs[0].summary).toContain('cửa kính');

    const allLogs = await listAuditLogs({});
    expect(allLogs.length).toBeGreaterThanOrEqual(2);

    await createCommercialLead({
      businessName: 'Bánh Mì Montréal',
      contactName: 'Anh Minh',
      phoneOrEmail: '514-555-0199',
      screenCount: 2,
      planInterest: 'pro',
    });
    const leads = await listCommercialLeads();
    expect(leads[0].businessName).toBe('Bánh Mì Montréal');
  });

  it('verifies Stripe webhook HMAC-SHA256 signatures and blocks replays/tampering', () => {
    const secret = 'whsec_test_tym_screen_secret';
    const rawBody = JSON.stringify({ type: 'invoice.paid', data: { object: {} } });
    const nowSec = 1_700_000_000;
    const sig = crypto
      .createHmac('sha256', secret)
      .update(`${nowSec}.${rawBody}`, 'utf8')
      .digest('hex');

    expect(
      verifyStripeWebhookSignature({
        rawBody,
        signatureHeader: `t=${nowSec},v1=${sig}`,
        webhookSecret: secret,
        nowSec: nowSec + 30,
      })
    ).toBe(true);

    // Tampered body rejected
    expect(
      verifyStripeWebhookSignature({
        rawBody: rawBody + ' ',
        signatureHeader: `t=${nowSec},v1=${sig}`,
        webhookSecret: secret,
        nowSec: nowSec + 30,
      })
    ).toBe(false);

    // Expired timestamp (>300s) rejected
    expect(
      verifyStripeWebhookSignature({
        rawBody,
        signatureHeader: `t=${nowSec},v1=${sig}`,
        webhookSecret: secret,
        nowSec: nowSec + 400,
      })
    ).toBe(false);
  });

  it('persists and clears Venue brand logoUrl cleanly across store state', async () => {
    const created = await createVenue({
      name: 'Café Montréal',
      timezone: 'America/Toronto',
      logoUrl: 'https://cdn.example.com/cafe-montreal.png',
    });
    expect(created.logoUrl).toBe('https://cdn.example.com/cafe-montreal.png');

    const updated = await updateVenue(created.id, {
      logoUrl: 'https://cdn.example.com/cafe-montreal-v2.webp',
    });
    expect(updated.logoUrl).toBe('https://cdn.example.com/cafe-montreal-v2.webp');

    const cleared = await updateVenue(created.id, { logoUrl: null });
    expect(cleared.logoUrl).toBeNull();

    const state = await getDashboardState();
    expect(state.venues.find((v) => v.id === created.id)?.logoUrl).toBeNull();
  });
});
