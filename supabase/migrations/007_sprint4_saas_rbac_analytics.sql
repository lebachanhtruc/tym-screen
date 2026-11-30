-- ============================================================================
-- TYM Screen v1.7 (Sprint 4) — Multi-User Client Portal RBAC & Custom Domain
-- ============================================================================

create table if not exists public.studio_users (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  venue_id uuid references public.venues(id) on delete set null,
  email text not null unique,
  display_name text not null,
  role text not null check (role in ('admin', 'venue_owner')),
  password_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_studio_users_email on public.studio_users(lower(email));
alter table public.studio_users enable row level security;

alter table public.organizations
  add column if not exists custom_domain text;
