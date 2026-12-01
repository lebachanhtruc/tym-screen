-- 010_venue_brand_logo.sql
-- Adds per-venue brand logo URL for white-labeled Client Portal header & TV previews

alter table public.venues
  add column if not exists logo_url text;
