-- ============================================================================
-- TYM Screen v1.1 Migration — Active Hours (Blackout Sleep Mode) & Cache Telemetry
-- ============================================================================

alter table public.screens
  add column if not exists active_hours jsonb,
  add column if not exists cache_files_count integer;
