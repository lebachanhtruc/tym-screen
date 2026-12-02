#!/usr/bin/env bash
# ==============================================================================
# TYM Screen — Automated Pre-Release APK Gatekeeper
# ==============================================================================
# Verifies an Android TV / Fire TV release APK BEFORE uploading to Cloudflare R2:
#   1. Valid APK signature matching the permanent TYM Production release cert
#      (blocks debug-signed or wrong-keystore builds that break in-place OTA).
#   2. Exact applicationId ("ca.tymproduction.screen").
#   3. Required OTA self-update permission (REQUEST_INSTALL_PACKAGES).
#   4. Monotonic versionCode check against apps/admin-web/src/lib/app-release.ts
#      (pass --require-bump to fail if versionCode <= currently live versionCode).
#   5. Exact byte size & SHA-256 checksum + ready-to-paste app-release.ts snippet.
#
# Usage:
#   bash scripts/verify-apk-release.sh [path/to/app.apk] [--require-bump]
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

EXPECTED_PACKAGE_ID="ca.tymproduction.screen"
# Permanent release keystore public SHA-256 fingerprint (CN=TYM Production, Brossard, QC, CA)
EXPECTED_CERT_SHA256="480827c744b6b871b2a1c7c5bf93bca8073205f8334f9d02dd53551f617ad014"
MIN_SUPPORTED_VERSION_CODE=8
APP_RELEASE_TS="${REPO_ROOT}/apps/admin-web/src/lib/app-release.ts"

APK_PATH=""
REQUIRE_BUMP=false

for arg in "$@"; do
  case "$arg" in
    --require-bump)
      REQUIRE_BUMP=true
      ;;
    -h|--help)
      echo "Usage: bash scripts/verify-apk-release.sh [path/to/app.apk] [--require-bump]"
      exit 0
      ;;
    *)
      if [[ -z "$APK_PATH" ]]; then
        APK_PATH="$arg"
      fi
      ;;
  esac
done

if [[ -z "$APK_PATH" ]]; then
  APK_PATH="${REPO_ROOT}/apps/tv-player-android/app/build/outputs/apk/release/app-release.apk"
elif [[ ! "$APK_PATH" = /* ]]; then
  APK_PATH="${REPO_ROOT}/${APK_PATH}"
fi

if [[ ! -f "$APK_PATH" ]]; then
  echo "❌ APK file not found: ${APK_PATH}" >&2
  exit 1
fi

# Auto-detect JDK 17+ if java is not already runnable on PATH
if ! java -version >/dev/null 2>&1; then
  for candidate in \
    "${JAVA_HOME:-}" \
    "${HOME}/.local/jdk-17/Contents/Home" \
    "${HOME}/.local/jdk-17" \
    "/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home" \
    "/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home" \
    "/Applications/Android Studio.app/Contents/jbr/Contents/Home"; do
    if [[ -n "$candidate" && -x "${candidate}/bin/java" ]]; then
      export JAVA_HOME="$candidate"
      export PATH="${JAVA_HOME}/bin:${PATH}"
      break
    fi
  done
fi

if ! java -version >/dev/null 2>&1; then
  echo "❌ Java runtime not found. Set JAVA_HOME to JDK 17+ before running this script." >&2
  exit 1
fi

# Auto-detect Android SDK build-tools (apksigner + aapt2)
SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-${HOME}/Library/Android/sdk}}"
APKSIGNER="$(find "${SDK_ROOT}/build-tools" -maxdepth 2 -name apksigner 2>/dev/null | sort -V | tail -n 1 || true)"
AAPT2="$(find "${SDK_ROOT}/build-tools" -maxdepth 2 -name aapt2 2>/dev/null | sort -V | tail -n 1 || true)"

if [[ -z "$APKSIGNER" || ! -x "$APKSIGNER" ]]; then
  echo "❌ apksigner not found under ${SDK_ROOT}/build-tools." >&2
  exit 1
fi
if [[ -z "$AAPT2" || ! -x "$AAPT2" ]]; then
  echo "❌ aapt2 not found under ${SDK_ROOT}/build-tools." >&2
  exit 1
fi

echo "══════════════════════════════════════════════════════════════════════"
echo " TYM Screen — Release APK Verification"
echo "══════════════════════════════════════════════════════════════════════"
echo "File: ${APK_PATH}"
echo ""

# 1. Verify APK signature + pinned release certificate SHA-256
CERT_OUTPUT="$("$APKSIGNER" verify --print-certs "$APK_PATH" 2>&1)" || {
  echo "❌ [GATE 1/5] APK signature verification FAILED!" >&2
  echo "$CERT_OUTPUT" >&2
  exit 1
}

ACTUAL_CERT_SHA256="$(printf '%s\n' "$CERT_OUTPUT" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p' | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')"
ACTUAL_CERT_DN="$(printf '%s\n' "$CERT_OUTPUT" | sed -n 's/^Signer #1 certificate DN: //p' | head -n 1)"

if [[ "$ACTUAL_CERT_SHA256" != "$EXPECTED_CERT_SHA256" ]]; then
  echo "❌ [GATE 1/5] SIGNING CERTIFICATE MISMATCH — DO NOT UPLOAD THIS APK!" >&2
  echo "   Expected SHA-256 : ${EXPECTED_CERT_SHA256} (TYM Production permanent release key)" >&2
  echo "   Actual SHA-256   : ${ACTUAL_CERT_SHA256:-<none>}" >&2
  echo "   Actual Signer DN : ${ACTUAL_CERT_DN:-<unknown>}" >&2
  echo "   → Installing this APK over deployed v1.9.0+ TVs will fail with INSTALL_FAILED_UPDATE_INCOMPATIBLE." >&2
  exit 1
fi
echo "✅ [GATE 1/5] Signature verified (permanent TYM Production release keystore)"
echo "   DN      : ${ACTUAL_CERT_DN}"
echo "   Cert256 : ${ACTUAL_CERT_SHA256}"

# 2. Verify package ID, versionCode, versionName via aapt2
BADGING="$("$AAPT2" dump badging "$APK_PATH")"
PKG_LINE="$(printf '%s\n' "$BADGING" | grep '^package:' | head -n 1)"
ACTUAL_PACKAGE_ID="$(printf '%s\n' "$PKG_LINE" | sed -n "s/^package:[[:space:]]*name='\([^']*\)'.*/\1/p")"
VERSION_CODE="$(printf '%s\n' "$PKG_LINE" | sed -n "s/.*[[:space:]]versionCode='\([^']*\)'.*/\1/p")"
VERSION_NAME="$(printf '%s\n' "$PKG_LINE" | sed -n "s/.*[[:space:]]versionName='\([^']*\)'.*/\1/p")"

if [[ "$ACTUAL_PACKAGE_ID" != "$EXPECTED_PACKAGE_ID" ]]; then
  echo "❌ [GATE 2/5] Wrong applicationId: got '${ACTUAL_PACKAGE_ID}', expected '${EXPECTED_PACKAGE_ID}'." >&2
  exit 1
fi
echo "✅ [GATE 2/5] Package ID matches: ${ACTUAL_PACKAGE_ID} (v${VERSION_NAME}, versionCode=${VERSION_CODE})"

# 3. Verify versionCode monotonicity against live app-release.ts
LIVE_VERSION_CODE=""
LIVE_VERSION_NAME=""
if [[ -f "$APP_RELEASE_TS" ]]; then
  LIVE_VERSION_CODE="$(sed -n 's/^[[:space:]]*versionCode:[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$APP_RELEASE_TS" | head -n 1)"
  LIVE_VERSION_NAME="$(sed -n "s/^[[:space:]]*versionName:[[:space:]]*'\([^']*\)'.*/\1/p" "$APP_RELEASE_TS" | head -n 1)"
fi

if [[ -z "$VERSION_CODE" || "$VERSION_CODE" -lt "$MIN_SUPPORTED_VERSION_CODE" ]]; then
  echo "❌ [GATE 3/5] versionCode (${VERSION_CODE:-missing}) must be >= ${MIN_SUPPORTED_VERSION_CODE}." >&2
  exit 1
fi

if [[ "$REQUIRE_BUMP" == true && -n "$LIVE_VERSION_CODE" && "$VERSION_CODE" -le "$LIVE_VERSION_CODE" ]]; then
  echo "❌ [GATE 3/5] versionCode (${VERSION_CODE}) is NOT greater than currently live versionCode (${LIVE_VERSION_CODE}, v${LIVE_VERSION_NAME})!" >&2
  echo "   → Bump versionCode in apps/tv-player-android/app/build.gradle.kts before releasing." >&2
  exit 1
fi
if [[ -n "$LIVE_VERSION_CODE" && "$VERSION_CODE" -le "$LIVE_VERSION_CODE" ]]; then
  echo "⚠️  [GATE 3/5] versionCode=${VERSION_CODE} matches/does not exceed live app-release.ts (${LIVE_VERSION_CODE}, v${LIVE_VERSION_NAME})."
  echo "   (OK when re-verifying current live APK; bump versionCode before publishing a new release.)"
else
  echo "✅ [GATE 3/5] versionCode=${VERSION_CODE} > live versionCode=${LIVE_VERSION_CODE:-0} (safe in-place OTA upgrade)"
fi

# 4. Verify OTA permission + launcher/banner metadata
if ! printf '%s\n' "$BADGING" | grep -q "uses-permission: name='android.permission.REQUEST_INSTALL_PACKAGES'"; then
  echo "❌ [GATE 4/5] Missing android.permission.REQUEST_INSTALL_PACKAGES — OTA self-updates will fail!" >&2
  exit 1
fi
if ! printf '%s\n' "$BADGING" | grep -q "banner='"; then
  echo "❌ [GATE 4/5] Missing TV launcher banner resource!" >&2
  exit 1
fi
echo "✅ [GATE 4/5] OTA permission (REQUEST_INSTALL_PACKAGES) & TV banner verified"

# 5. Compute exact byte size & SHA-256 checksum for R2 + app-release.ts
if stat -f%z "$APK_PATH" >/dev/null 2>&1; then
  FILE_SIZE_BYTES="$(stat -f%z "$APK_PATH")"
else
  FILE_SIZE_BYTES="$(stat -c%s "$APK_PATH")"
fi

if command -v shasum >/dev/null 2>&1; then
  APK_SHA256="$(shasum -a 256 "$APK_PATH" | awk '{print $1}')"
else
  APK_SHA256="$(sha256sum "$APK_PATH" | awk '{print $1}')"
fi

echo "✅ [GATE 5/5] Integrity checksum computed"
echo "   Bytes   : ${FILE_SIZE_BYTES}"
echo "   SHA-256 : ${APK_SHA256}"

if [[ -f "$APP_RELEASE_TS" && -n "$LIVE_VERSION_NAME" && "$VERSION_NAME" == "$LIVE_VERSION_NAME" ]]; then
  LIVE_SHA256="$(sed -n "s/^[[:space:]]*sha256:[[:space:]]*'\([^']*\)'.*/\1/p" "$APP_RELEASE_TS" | head -n 1)"
  if [[ "$LIVE_SHA256" == "$APK_SHA256" ]]; then
    echo "   Match   : Exact match with BUILTIN_LATEST_RELEASE in app-release.ts ✅"
  else
    echo "   ⚠️  Note  : SHA-256 differs from app-release.ts — update BUILTIN_LATEST_RELEASE before pushing!"
  fi
fi

echo ""
echo "─── Copy into apps/admin-web/src/lib/app-release.ts when releasing ───"
cat <<EOF
  versionName: '${VERSION_NAME}',
  versionCode: ${VERSION_CODE},
  apkUrl: \`\${DEFAULT_R2_PUBLIC_URL}/downloads/tym-screen-v${VERSION_NAME}.apk\`,
  sha256: '${APK_SHA256}',
  fileSizeBytes: ${FILE_SIZE_BYTES},
EOF
echo "══════════════════════════════════════════════════════════════════════"
echo "🎉 ALL RELEASE GATES PASSED — SAFE TO PUBLISH TO CLOUDFLARE R2"
echo "══════════════════════════════════════════════════════════════════════"
