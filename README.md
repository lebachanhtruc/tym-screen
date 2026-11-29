# TYM Screen — Offline-First Multi-Tenant Digital Signage Platform

> **Built to solve a real F&B storefront bottleneck:** turn standard off-the-shelf Smart TVs (TCL Fire TV, Google TV, Android TV) into zero-USB, remotely managed, 100% offline-resilient digital menu boards for **$0/month** — replacing commercial signage subscriptions ($8–$15/screen/month).

Built end-to-end as a **Solo Product Owner (PSPO I)** using **Scrum** and **Google Antigravity**.

---

## Business Problem & Impact

| Dimension | Commercial SaaS (Yodeck / OptiSigns) | **TYM Screen v1.0** |
|---|---|---|
| **Cost at 20 storefront TVs** | $160 – $300 / month ($1,920 – $3,600 / yr) | **$0 / month** (Vercel + Supabase + Cloudflare R2) |
| **Store Wi-Fi outage resilience** | Varies by tier / web player stalls | **100% Offline Cache** with SHA-256 atomic verification |
| **Portrait 9:16 TV on Fire OS** | Requires dedicated player box ($79+) | **Hardware `TextureView` matrix rotation (`0°/90°/180°/270°`)** |
| **Agency multi-tenancy** | Paid enterprise add-on | **Built-in Multi-Tenant RLS** (Agency → Venues → Screens) |

---

## System Architecture

```mermaid
flowchart LR
    Admin["Store Owner / Agency (Mobile & Desktop)"] --> Studio["TYM Screen Studio (Next.js 15 · Vercel)"]
    Studio -->|"Multi-Tenant RLS + Manifest Versioning"| DB["Supabase PostgreSQL"]
    Studio -->|"Direct Presigned PUT (Zero Server Bottleneck)"| R2["Cloudflare R2 ($0 Egress)"]
    TV["TCL Fire TV / Android TV (Kotlin Media3 APK)"] -->|"GET /api/devices/sync (ETag 304)"| Studio
    TV -->|"Download MP4/JPG + SHA-256 Atomic Swap"| R2
    TV -->|"Offline Loop + Local Dayparting Clock"| Cache["Local Internal Storage"]
```

### Key Engineering Decisions
1. **`TextureView` + Single Reusable `Media3 ExoPlayer`:** Fire OS / TCL Fire TV does not reliably support `90° / 270°` matrix rotation on `SurfaceView`; `TextureView` delivers crisp full-bleed `9:16` portrait video playback with zero memory leaks over 12-hour store days.
2. **SHA-256 Atomic Cache Swap:** The TV downloads media to a `.part` temp file, validates its SHA-256 digest against the signed manifest, and atomically swaps it in — corrupt or dropped Wi-Fi downloads never break the active storefront loop.
3. **Offline-Safe Dayparting Engine (TypeScript ↔ Kotlin Parity):** Both `schedule-evaluator.ts` and `ScheduleResolver.kt` evaluate ISO weekday schedules, priority overrides, overnight windows (`22:00 → 02:00`), and IANA timezones (`America/Toronto`) identically — so menu transitions happen on time even without internet.
4. **Zero-Config Local Pilot Mode:** Runs locally with pre-seeded demo data without requiring cloud keys, then seamlessly upgrades to Supabase + Cloudflare R2 when environment variables are set.

---

## Monorepo Structure

```text
TYM-Screen/
├── supabase/
│   ├── migrations/001_init_tym_screen.sql   # 9-table Multi-Tenant PostgreSQL schema + RLS + auto manifest triggers
│   └── seed_patisserie_dzung.sql            # Pilot #1 seed (Pâtisserie Dzung, Brossard, QC)
├── apps/
│   ├── admin-web/                           # TYM Screen Studio (Next.js 15, Tailwind v4, 14 API routes, Vitest)
│   └── tv-player-android/                   # Native Kotlin Android/Fire TV Player (minSdk 24, Media3, JUnit)
├── docs/
│   └── CLOUD_AND_TV_SETUP.md                # Full $0 cloud deployment + Fire TV ADB sideload + Alexa Routines guide
└── docs/
    └── ci-build-tv-apk.yml                     # GitHub Actions CI: Kotlin JUnit tests + APK artifact build
```

---

## Quick Start (Local Pilot Mode)

```bash
cd apps/admin-web
npm install
npm run dev
```

Open `http://localhost:3050` (default local pilot passcode: `tym2026`).

### Run Test Suites

```bash
# Web Studio: TypeScript + Vitest (Dayparting + E2E Pairing/Sync/Heartbeat)
cd apps/admin-web && npm run typecheck && npm test

# Android / Fire TV Player: JUnit (ScheduleResolver + OfflineCacheManager SHA-256)
cd apps/tv-player-android && ./gradlew testDebugUnitTest assembleDebug
```

---

## Author

**Ba Chanh Truc Le** — *Merchant Operations Product Manager · PSPO I · Solo AI Builder*  
[Portfolio](https://www.lebachanhtruc.ca) · [LinkedIn](https://www.linkedin.com/in/lebachanhtruc/) · [TYM Production](https://www.patisseriedzung.ca)
