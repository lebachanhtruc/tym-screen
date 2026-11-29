-- ============================================================================
-- Seed Pilot #1: TYM Production Agency + Pâtisserie Dzung (Brossard, QC)
-- Run after creating your first admin account in Supabase Auth.
-- Replace YOUR_ADMIN_USER_UUID if linking manually.
-- ============================================================================

insert into public.organizations (id, name, slug, primary_color)
values (
  '11111111-1111-4111-8111-111111111111',
  'TYM Production',
  'tym-production',
  '#D4A853'
)
on conflict (slug) do nothing;

insert into public.venues (id, org_id, name, timezone, address, phone)
values (
  '22222222-2222-4222-8222-222222222222',
  '11111111-1111-4111-8111-111111111111',
  'Pâtisserie Dzung — Brossard',
  'America/Toronto',
  '5918 Av. Auteuil, Brossard, QC J4Z 1N2',
  '514-880-8388'
)
on conflict (id) do nothing;

insert into public.playlists (id, org_id, venue_id, name, description)
values
  (
    '33333333-3333-4333-8333-333333333331',
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    'TV Cửa Kính — Vòng Lặp Cả Ngày (9:16)',
    '4 video dọc 20s: Lẩu Thái Tom-Yum, Xôi Gà Mắm Nhỉ, Bắp Xào, Bánh Bông Lan Trứng Muối'
  ),
  (
    '33333333-3333-4333-8333-333333333332',
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    'Menu Tối & Cuối Tuần — Món Tiệc Nóng',
    'Ưu tiên Lẩu Thái Tom-Yum & Xôi Gà Mắm Nhỉ khung 15h30–20h00'
  )
on conflict (id) do nothing;
