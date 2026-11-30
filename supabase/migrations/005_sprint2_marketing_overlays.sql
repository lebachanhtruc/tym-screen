-- ============================================================================
-- TYM Screen v1.5 (Sprint 2) — Date Expiry, Flash Notice & QR/Ticker Overlays
-- ============================================================================

alter table public.screen_schedules
  add column if not exists start_date date,
  add column if not exists end_date date;

alter table public.screens
  add column if not exists flash_notice jsonb,
  add column if not exists overlay_config jsonb;
