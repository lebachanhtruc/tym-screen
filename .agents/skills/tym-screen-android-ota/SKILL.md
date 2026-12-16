---
name: tym-screen-android-ota
description: >-
  Build, sign, and publish TYM Screen Android Fire TV OTA releases with dual-mode
  SurfaceView (0-deg 4K PQ) / TextureView, PixelCopy capture, 5-gate APK check,
  and zero-404 R2 + Vercel rollout.
---

# TYM Screen — Android Fire TV Player & OTA Release SOP

1. **Dual-Mode Video Surface (`RotatedTexturePlayerView.kt`):**
   - Always use `SurfaceView` when `orientationDeg == 0` so 4K/1080p video routes through Hardware Video Overlay + TCL Fire TV PQ Engine (avoid `TextureView` GPU 8-bit 1080p UI composition on unrotated TVs).
   - Fall back to `TextureView` only for `90° / 180° / 270°` (Fire OS lacks matrix rotation on `SurfaceView`).
   - Track `attachedOutputMode` to prevent redundant detach/reattach flashes between playlist clips; use `PixelCopy` (API 24+) with `AtomicBoolean` + `3s` timeout for `SurfaceView` remote screenshots.
2. **Zero-404 Ordered OTA Rollout:**
   - Build & test with JDK 17 (`~/.local/jdk-17/Contents/Home`): `./gradlew testDebugUnitTest assembleRelease --no-daemon`, copy APK to `releases/tym-screen-vX.Y.Z.apk`, and pass `bash scripts/verify-apk-release.sh <apk> --require-bump` (all 5 gates + permanent release cert).
   - **Upload APK to Cloudflare R2 (`downloads/tym-screen-vX.Y.Z.apk`) and verify live `HTTP 200` + exact SHA-256 BEFORE editing `apps/admin-web/src/lib/app-release.ts` or pushing `main`** so `/apk` never returns `404`.
   - Sync `app-release.test.ts` & `store.test.ts`, run `npm test && npx tsc --noEmit` in `apps/admin-web`, push `main`, verify Vercel has no stale `TYM_LATEST_APP_*` env override, and confirm live `/api/app-release` + `/apk` (`302 -> 200`).
