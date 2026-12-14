export interface AppReleaseConfig {
  versionName: string;
  versionCode: number;
  apkUrl: string;
  sha256: string;
  fileSizeBytes: number;
  releaseNotes: string;
  minOtaVersion: string;
}

const DEFAULT_R2_PUBLIC_URL = 'https://pub-bd2ddbb9bbed4da4b8f31cdc02d83a32.r2.dev';

const BUILTIN_LATEST_RELEASE: AppReleaseConfig = {
  versionName: '1.10.0',
  versionCode: 9,
  apkUrl: `${DEFAULT_R2_PUBLIC_URL}/downloads/tym-screen-v1.10.0.apk`,
  sha256: '5010f3e44963e89aadadaa9ee7d3d156a8591d66d890553b69e243e0690b5f69',
  fileSizeBytes: 5874701,
  releaseNotes:
    'Bản Hardware Video Overlay v1.10.0 (ký số vĩnh viễn) · Tự động dùng SurfaceView cho TV ngang 0° để mở khóa 4K gốc & TV PQ Engine rực màu trên TCL Fire TV, giữ TextureView cho TV dọc 90°/270° & chụp Snap TV bằng PixelCopy',
  minOtaVersion: '1.3.0',
};

export function getLatestAppRelease(): AppReleaseConfig {
  const baseUrl = (process.env.R2_PUBLIC_URL || DEFAULT_R2_PUBLIC_URL).replace(/\/$/, '');
  const versionName = process.env.TYM_LATEST_APP_VERSION?.trim() || BUILTIN_LATEST_RELEASE.versionName;
  const parsedCode = Number(process.env.TYM_LATEST_APP_VERSION_CODE);
  const versionCode =
    Number.isFinite(parsedCode) && parsedCode > 0
      ? Math.floor(parsedCode)
      : BUILTIN_LATEST_RELEASE.versionCode;
  const apkUrl =
    process.env.TYM_APK_DOWNLOAD_URL?.trim() ||
    `${baseUrl}/downloads/tym-screen-v${versionName}.apk`;
  const sha256 =
    process.env.TYM_APK_SHA256?.trim() ||
    (versionName === BUILTIN_LATEST_RELEASE.versionName ? BUILTIN_LATEST_RELEASE.sha256 : '');
  const parsedSize = Number(process.env.TYM_APK_FILE_SIZE_BYTES);
  const fileSizeBytes =
    Number.isFinite(parsedSize) && parsedSize > 0
      ? Math.floor(parsedSize)
      : BUILTIN_LATEST_RELEASE.fileSizeBytes;

  return {
    versionName,
    versionCode,
    apkUrl,
    sha256,
    fileSizeBytes,
    releaseNotes: process.env.TYM_APK_RELEASE_NOTES?.trim() || BUILTIN_LATEST_RELEASE.releaseNotes,
    minOtaVersion: BUILTIN_LATEST_RELEASE.minOtaVersion,
  };
}

/**
 * Compares two semantic version strings (e.g. "1.1.0" vs "1.3.0").
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareSemver(a?: string | null, b?: string | null): number {
  const parse = (v?: string | null): [number, number, number] => {
    if (!v) return [0, 0, 0];
    const clean = v.trim().replace(/^v/i, '').split('-')[0];
    const parts = clean.split('.').map((p) => {
      const n = Number.parseInt(p, 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
  };

  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] < pb[i]) return -1;
    if (pa[i] > pb[i]) return 1;
  }
  return 0;
}

export function isAppOutdated(installedVersion?: string | null, latestVersion?: string): boolean {
  if (!installedVersion) return false;
  const target = latestVersion ?? getLatestAppRelease().versionName;
  return compareSemver(installedVersion, target) < 0;
}

export function supportsInAppOta(installedVersion?: string | null): boolean {
  if (!installedVersion) return false;
  return compareSemver(installedVersion, BUILTIN_LATEST_RELEASE.minOtaVersion) >= 0;
}
