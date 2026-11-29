-- ============================================================================
-- TYM Screen — Multi-Tenant Digital Signage Schema (Supabase / PostgreSQL)
-- Sprint 0 · Release v1.0 (Agency White-Label + Offline-First TV Player)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. ORGANIZATIONS (Agency / White-Label Tenant)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  brand_logo_url text,
  primary_color text not null default '#D4A853',
  created_at timestamptz not null default now()
);

-- 2. ORGANIZATION MEMBERS (Links Supabase auth.users -> org_id)
create table if not exists public.organization_members (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

-- 3. VENUES (Restaurants / Cafes / Bakeries managed by the Organization)
create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  timezone text not null default 'America/Toronto',
  address text,
  phone text,
  created_at timestamptz not null default now()
);

-- 4. MEDIA ASSETS (Videos & Images stored in Cloudflare R2)
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  venue_id uuid references public.venues(id) on delete set null,
  title text not null,
  media_type text not null check (media_type in ('video', 'image')),
  mime_type text not null,
  r2_key text not null unique,
  public_url text not null,
  sha256 text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0),
  duration_sec integer not null default 10 check (duration_sec > 0),
  width integer,
  height integer,
  created_at timestamptz not null default now()
);

-- 5. PLAYLISTS (Ordered sequence of videos/images)
create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  venue_id uuid references public.venues(id) on delete set null,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. PLAYLIST ITEMS
create table if not exists public.playlist_items (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  media_id uuid not null references public.media_assets(id) on delete restrict,
  sort_order integer not null default 0,
  duration_sec integer check (duration_sec is null or duration_sec > 0),
  created_at timestamptz not null default now()
);

-- 7. SCREENS (Physical TCL Fire TV / Google TV / Android TV Box units)
create table if not exists public.screens (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations(id) on delete cascade,
  venue_id uuid references public.venues(id) on delete set null,
  name text not null default 'Unclaimed TV',
  device_uuid text not null unique,
  pairing_code text unique,
  pairing_expires_at timestamptz,
  device_token_hash text unique,
  pending_plain_token text,
  status text not null default 'pending' check (status in ('pending', 'paired', 'disabled')),
  orientation_deg integer not null default 0 check (orientation_deg in (0, 90, 180, 270)),
  muted boolean not null default false,
  default_playlist_id uuid references public.playlists(id) on delete set null,
  manifest_version integer not null default 1,
  app_version text,
  last_seen_at timestamptz,
  last_playing_title text,
  free_storage_mb integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. SCREEN SCHEDULES (Offline-Safe Dayparting Rules)
-- days_of_week: ISO-8601 style 1=Monday .. 7=Sunday
create table if not exists public.screen_schedules (
  id uuid primary key default gen_random_uuid(),
  screen_id uuid not null references public.screens(id) on delete cascade,
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  name text not null,
  days_of_week integer[] not null default '{1,2,3,4,5,6,7}',
  start_time time not null,
  end_time time not null,
  priority integer not null default 10,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

-- 9. DEVICE HEARTBEATS (Recent telemetry snapshots)
create table if not exists public.device_heartbeats (
  id bigserial primary key,
  screen_id uuid not null references public.screens(id) on delete cascade,
  playing_media_id uuid,
  playing_title text,
  manifest_version integer,
  cache_files_count integer,
  free_storage_mb integer,
  is_offline_cache_ready boolean not null default true,
  app_version text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- INDEXES
-- ============================================================================
create index if not exists idx_venues_org on public.venues(org_id);
create index if not exists idx_media_org on public.media_assets(org_id);
create index if not exists idx_playlists_org on public.playlists(org_id);
create index if not exists idx_playlist_items_order on public.playlist_items(playlist_id, sort_order);
create index if not exists idx_screens_org on public.screens(org_id);
create index if not exists idx_screens_venue on public.screens(venue_id);
create index if not exists idx_screens_pairing on public.screens(pairing_code) where pairing_code is not null;
create index if not exists idx_schedules_screen on public.screen_schedules(screen_id, priority desc);
create index if not exists idx_heartbeats_screen_time on public.device_heartbeats(screen_id, created_at desc);

-- ============================================================================
-- AUTOMATIC MANIFEST VERSION BUMP TRIGGERS
-- ============================================================================
create or replace function public.bump_screens_for_playlist()
returns trigger
language plpgsql
security definer
as $$
declare
  target_playlist uuid;
begin
  target_playlist := coalesce(new.playlist_id, old.playlist_id);
  update public.screens
     set manifest_version = manifest_version + 1,
         updated_at = now()
   where default_playlist_id = target_playlist
      or id in (select screen_id from public.screen_schedules where playlist_id = target_playlist);
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_bump_manifest_playlist_items on public.playlist_items;
create trigger trg_bump_manifest_playlist_items
after insert or update or delete on public.playlist_items
for each row execute function public.bump_screens_for_playlist();

create or replace function public.bump_screen_for_schedule()
returns trigger
language plpgsql
security definer
as $$
begin
  update public.screens
     set manifest_version = manifest_version + 1,
         updated_at = now()
   where id = coalesce(new.screen_id, old.screen_id);
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_bump_manifest_schedules on public.screen_schedules;
create trigger trg_bump_manifest_schedules
after insert or update or delete on public.screen_schedules
for each row execute function public.bump_screen_for_schedule();

-- ============================================================================
-- ROW LEVEL SECURITY (MULTI-TENANT ISOLATION BY ORGANIZATION)
-- ============================================================================
create or replace function public.user_belongs_to_org(check_org_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.organization_members
     where org_id = check_org_id
       and user_id = auth.uid()
  );
$$;

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.venues enable row level security;
alter table public.media_assets enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_items enable row level security;
alter table public.screens enable row level security;
alter table public.screen_schedules enable row level security;
alter table public.device_heartbeats enable row level security;

create policy "org_member_read_orgs" on public.organizations
  for select using (public.user_belongs_to_org(id));

create policy "org_member_read_memberships" on public.organization_members
  for select using (user_id = auth.uid() or public.user_belongs_to_org(org_id));

create policy "org_member_manage_venues" on public.venues
  for all using (public.user_belongs_to_org(org_id))
  with check (public.user_belongs_to_org(org_id));

create policy "org_member_manage_media" on public.media_assets
  for all using (public.user_belongs_to_org(org_id))
  with check (public.user_belongs_to_org(org_id));

create policy "org_member_manage_playlists" on public.playlists
  for all using (public.user_belongs_to_org(org_id))
  with check (public.user_belongs_to_org(org_id));

create policy "org_member_manage_playlist_items" on public.playlist_items
  for all using (
    exists (
      select 1 from public.playlists p
       where p.id = playlist_id and public.user_belongs_to_org(p.org_id)
    )
  )
  with check (
    exists (
      select 1 from public.playlists p
       where p.id = playlist_id and public.user_belongs_to_org(p.org_id)
    )
  );

create policy "org_member_manage_screens" on public.screens
  for all using (org_id is not null and public.user_belongs_to_org(org_id))
  with check (org_id is not null and public.user_belongs_to_org(org_id));

create policy "org_member_manage_schedules" on public.screen_schedules
  for all using (
    exists (
      select 1 from public.screens s
       where s.id = screen_id and s.org_id is not null and public.user_belongs_to_org(s.org_id)
    )
  )
  with check (
    exists (
      select 1 from public.screens s
       where s.id = screen_id and s.org_id is not null and public.user_belongs_to_org(s.org_id)
    )
  );

create policy "org_member_read_heartbeats" on public.device_heartbeats
  for select using (
    exists (
      select 1 from public.screens s
       where s.id = screen_id and s.org_id is not null and public.user_belongs_to_org(s.org_id)
    )
  );
