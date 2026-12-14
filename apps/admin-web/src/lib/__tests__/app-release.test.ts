import { describe, expect, it } from 'vitest';
import {
  compareSemver,
  getLatestAppRelease,
  isAppOutdated,
  supportsInAppOta,
} from '../app-release';

describe('app-release semver & OTA capability helpers', () => {
  it('compares semantic versions accurately with or without leading v', () => {
    expect(compareSemver('1.1.0', '1.3.0')).toBe(-1);
    expect(compareSemver('v1.3.0', '1.3.0')).toBe(0);
    expect(compareSemver('1.10.0', '1.3.0')).toBe(1);
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1);
    expect(compareSemver(null, '1.3.0')).toBe(-1);
  });

  it('flags outdated TV versions and identifies OTA-capable releases (>= 1.3.0)', () => {
    expect(isAppOutdated('1.1.0', '1.3.0')).toBe(true);
    expect(isAppOutdated('1.2.0', '1.3.0')).toBe(true);
    expect(isAppOutdated('1.3.0', '1.3.0')).toBe(false);
    expect(isAppOutdated('1.4.0', '1.3.0')).toBe(false);
    expect(isAppOutdated(null, '1.3.0')).toBe(false);

    expect(supportsInAppOta('1.0.0')).toBe(false);
    expect(supportsInAppOta('1.1.0')).toBe(false);
    expect(supportsInAppOta('1.2.0')).toBe(false);
    expect(supportsInAppOta('1.3.0')).toBe(true);
    expect(supportsInAppOta('1.4.2')).toBe(true);
  });

  it('returns valid v1.10.0 release metadata with 64-hex SHA-256 checksum', () => {
    const rel = getLatestAppRelease();
    expect(rel.versionName).toBe('1.10.0');
    expect(rel.versionCode).toBe(9);
    expect(rel.apkUrl).toContain('tym-screen-v1.10.0.apk');
    expect(rel.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(rel.fileSizeBytes).toBeGreaterThan(1_000_000);
  });
});
