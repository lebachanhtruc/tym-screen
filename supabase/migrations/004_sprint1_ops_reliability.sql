-- ============================================================================
-- TYM Screen v1.4 (Sprint 1) — Live Screenshot, Offline Alerts, Scale & Volume
-- ============================================================================

alter table public.screens
  add column if not exists scale_mode text not null default 'fit',
  add column if not exists volume_pct integer not null default 100,
  add column if not exists screenshot_requested_at timestamptz,
  add column if not exists last_screenshot_url text,
  add column if not exists last_screenshot_at timestamptz;

alter table public.organizations
  add column if not exists alert_webhook_url text,
  add column if not exists alert_telegram_bot_token text,
  add column if not exists alert_telegram_chat_id text,
  add column if not exists offline_alert_threshold_min integer not null default 15;
