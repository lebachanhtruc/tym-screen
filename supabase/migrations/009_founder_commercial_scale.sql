-- ============================================================================
-- TYM Screen v2.0 (Founder Phase 1 -> 2):
--   1. Venue Subscription Billing & Quotas (Trial / Active / Past Due / Suspended + Stripe IDs)
--   2. QR Scan ROI Analytics (qr_scan_events)
--   3. Enterprise Audit Log (audit_logs)
--   4. Commercial Landing Page Demo Leads (commercial_leads)
-- ============================================================================

alter table public.venues
  add column if not exists billing_status text not null default 'active',
  add column if not exists plan_tier text not null default 'pro',
  add column if not exists monthly_price_cad integer not null default 69,
  add column if not exists max_screens integer not null default 3,
  add column if not exists billing_period_end timestamptz,
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text,
  add column if not exists suspended_reason text;

create table if not exists public.qr_scan_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations(id) on delete cascade,
  venue_id uuid references public.venues(id) on delete set null,
  screen_id uuid not null references public.screens(id) on delete cascade,
  target_url text not null,
  user_agent text,
  country text,
  scanned_at timestamptz not null default now()
);

create index if not exists idx_qr_scan_events_screen_time
  on public.qr_scan_events (screen_id, scanned_at desc);

create index if not exists idx_qr_scan_events_venue_time
  on public.qr_scan_events (venue_id, scanned_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations(id) on delete cascade,
  venue_id uuid references public.venues(id) on delete set null,
  actor_email text not null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text,
  target_name text,
  summary text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_org_time
  on public.audit_logs (org_id, created_at desc);

create index if not exists idx_audit_logs_venue_time
  on public.audit_logs (venue_id, created_at desc);

create table if not exists public.commercial_leads (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  contact_name text not null,
  phone_or_email text not null,
  screen_count integer not null default 1,
  plan_interest text not null default 'pro',
  notes text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create index if not exists idx_commercial_leads_created_at
  on public.commercial_leads (created_at desc);

-- Security-first: lock new tables behind RLS (only backend service_role accesses them)
alter table public.qr_scan_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.commercial_leads enable row level security;
