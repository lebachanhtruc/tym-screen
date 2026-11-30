-- ============================================================================
-- TYM Screen v1.3 Migration — Remote OTA Update Trigger & Pre-download Status
-- ============================================================================

alter table public.screens
  add column if not exists ota_prompt_at timestamptz,
  add column if not exists ota_ready_version text;
