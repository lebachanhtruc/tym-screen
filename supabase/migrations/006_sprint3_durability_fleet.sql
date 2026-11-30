-- ============================================================================
-- TYM Screen v1.6 (Sprint 3) — Watchdog Restart, Anti-Burn-in & Screen Tags
-- ============================================================================

alter table public.screens
  add column if not exists tags text[] not null default '{}',
  add column if not exists pixel_shift_enabled boolean not null default false,
  add column if not exists daily_restart_hour integer default 4,
  add column if not exists restart_requested_at timestamptz;
