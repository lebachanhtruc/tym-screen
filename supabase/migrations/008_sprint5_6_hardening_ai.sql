-- ============================================================================
-- TYM Screen v1.8 (Sprints 5 & 6) — Alert Deduplication & AI Vision QA Audit
-- ============================================================================

alter table public.screens
  add column if not exists offline_alert_sent_at timestamptz,
  add column if not exists last_vision_audit jsonb;
