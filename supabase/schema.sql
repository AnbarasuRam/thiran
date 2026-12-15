-- Learning by Making: shared storage for orders and sign-ups.
-- Run once in the Supabase SQL editor (Dashboard → SQL Editor → New query → paste → Run).
-- Safe to re-run: it only creates what is missing and resets the access rules.
--
-- Who can do what:
--   • The app (the public "anon" key) can ADD orders and sign-ups, and look up the
--     status of one order when it knows both the order number and the phone number.
--   • The app can NOT read, change or delete anything. Parents' details stay private.
--   • Your team sees and edits everything in the Supabase dashboard (Table Editor).

-- ── Orders ────────────────────────────────────────────────────────────────
create table if not exists public.orders (
  id           text primary key check (id ~ '^LBM-[A-Z0-9]{6}$'),
  created_at   timestamptz not null default now(),
  parent_name  text not null check (length(parent_name) between 1 and 80),
  phone        text not null check (phone ~ '^[6-9][0-9]{9}$'),
  address      text not null check (length(address) between 1 and 300),
  city         text not null check (length(city) between 1 and 60),
  pin          text not null check (pin ~ '^[0-9]{6}$'),
  child_name   text not null check (length(child_name) between 1 and 40),
  options      jsonb not null check (jsonb_typeof(options) = 'object' and pg_column_size(options) < 2000),
  total_inr    integer not null check (total_inr between 0 and 1000000),
  monthly_inr  integer not null default 0 check (monthly_inr between 0 and 100000),
  -- 0 Placed · 1 Cutting · 2 Shipped · 3 Delivered. Your team changes this; parents see it in the app.
  status       smallint not null default 0 check (status between 0 and 3),
  team_notes   text
);

comment on column public.orders.status is '0 Placed, 1 Cutting, 2 Shipped, 3 Delivered';
comment on column public.orders.total_inr is 'Suggested price, calculated in the browser. Agree the final price with the family by phone before cutting';

-- ── Sign-ups: Knit and Clay waiting lists, farm workshop interest,
--    and requests to be connected with a local maker ('connect') ──────────
create table if not exists public.signups (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  kind         text not null check (kind in ('knit', 'clay', 'farm', 'visit', 'connect')),
  parent_name  text not null check (length(parent_name) between 1 and 80),
  phone        text not null check (phone ~ '^[6-9][0-9]{9}$'),
  child_age    text check (child_age in ('Under 7', '7–8 years', '9–11 years', '12 or older', 'No child, it''s for me')),  -- optional
  children     smallint check (children between 0 and 3),
  path         text check (path in ('wood', 'knit', 'clay')),
  pin          text check (pin ~ '^[1-9][0-9]{5}$'),
  contacted    boolean not null default false
);
-- Added after the first version: safe to re-run on an existing database.
alter table public.signups add column if not exists path text check (path in ('wood', 'knit', 'clay'));
alter table public.signups add column if not exists pin  text check (pin ~ '^[1-9][0-9]{5}$');
alter table public.signups drop constraint if exists signups_kind_check;
alter table public.signups add constraint signups_kind_check check (kind in ('knit', 'clay', 'farm', 'visit', 'connect'));

-- ── Makers: local carpenters, potters, knitters and farmers who teach ─────
-- A maker adds themselves from the app. Nobody sees them until the team has met
-- them and set approved = true. Families never see a maker's phone number.
create table if not exists public.makers (
  id               bigint generated always as identity primary key,
  created_at       timestamptz not null default now(),
  name             text not null check (length(name) between 1 and 80),
  craft            text not null check (craft in ('wood', 'clay', 'knit', 'farm', 'other')),
  craft_note       text check (length(craft_note) <= 80),
  area             text not null check (length(area) between 2 and 80),
  pin              text not null check (pin ~ '^[1-9][0-9]{5}$'),
  phone            text not null check (phone ~ '^[6-9][0-9]{9}$'),
  about            text check (length(about) <= 400),
  teaches_children boolean not null default true,
  agreed_code      boolean not null check (agreed_code),
  approved         boolean not null default false,
  team_notes       text
);
comment on column public.makers.approved is 'Set to true only after the team has met the maker and seen their workshop';

alter table public.signups add column if not exists maker_id bigint references public.makers (id) on delete set null;

-- ── Access rules ──────────────────────────────────────────────────────────
alter table public.orders  enable row level security;
alter table public.signups enable row level security;
alter table public.makers  enable row level security;

-- ── Build kit pack requests ──────────────────────────────────────────────
-- Someone sends the maker spec's build kit pack to a maker near them (or to our workshop).
-- The team introduces a maker, who prepares and delivers it. The pack holds everything to
-- make it (timber, hardware, finish, templates, tools, learning materials, the work order); the
-- design code opens the exact 3D design in the app's Simulator.
create table if not exists public.spec_requests (
  id           text primary key check (id ~ '^LBM-[A-Z0-9]{6}$'),
  created_at   timestamptz not null default now(),
  spec_code    text not null check (spec_code ~ '^MS-[A-Z0-9]{6}$'),
  parent_name  text not null check (length(parent_name) between 1 and 80),
  phone        text not null check (phone ~ '^[6-9][0-9]{9}$'),
  area         text check (length(area) <= 80),
  pin          text not null check (pin ~ '^[1-9][0-9]{5}$'),
  send_to      text not null check (send_to in ('maker', 'us', 'kit')),  -- kit: we gather everything in the spec and send it
  address      text check (length(address) <= 200),                      -- for a kit: where to send it
  maker_id     bigint references public.makers (id) on delete set null,
  title        text not null check (length(title) between 1 and 80),
  notes        text check (length(notes) <= 300),
  options      jsonb not null check (jsonb_typeof(options) = 'object' and pg_column_size(options) < 2000),
  pack         jsonb not null check (jsonb_typeof(pack) = 'object' and pg_column_size(pack) < 80000),
  design_code  text not null check (design_code ~ '^LBM[01]\.[A-Za-z0-9_-]+$' and length(design_code) <= 60000),
  status       smallint not null default 0 check (status between 0 and 3),  -- 0 sent, 1 maker found, 2 preparing, 3 delivered
  team_notes   text
);
alter table public.spec_requests enable row level security;
-- Databases made before kits: add the address and allow 'kit' (safe to run again).
alter table public.spec_requests add column if not exists address text check (length(address) <= 200);
do $$ begin
  alter table public.spec_requests drop constraint if exists spec_requests_send_to_check;
  alter table public.spec_requests add constraint spec_requests_send_to_check check (send_to in ('maker', 'us', 'kit'));
end $$;  -- spec_requests_kit

-- Supabase grants the public roles everything on new tables by default; take that back.
revoke all on public.orders, public.signups, public.makers, public.spec_requests from anon, authenticated;

-- The app may insert only these columns (so it can never set status or team notes) …
grant insert (id, parent_name, phone, address, city, pin, child_name, options, total_inr, monthly_inr)
  on public.orders to anon, authenticated;
grant insert (kind, parent_name, phone, child_age, children, path, pin, maker_id)
  on public.signups to anon, authenticated;
grant insert (name, craft, craft_note, area, pin, phone, about, teaches_children, agreed_code)
  on public.makers to anon, authenticated;
grant insert (id, spec_code, parent_name, phone, area, pin, send_to, address, maker_id, title, notes, options, pack, design_code)
  on public.spec_requests to anon, authenticated;

-- … and row level security lets those inserts through, nothing else.
drop policy if exists "app can place orders" on public.orders;
create policy "app can place orders" on public.orders
  for insert to anon, authenticated with check (status = 0 and team_notes is null);

drop policy if exists "app can add sign-ups" on public.signups;
create policy "app can add sign-ups" on public.signups
  for insert to anon, authenticated with check (contacted = false);

drop policy if exists "makers can join" on public.makers;
create policy "makers can join" on public.makers
  for insert to anon, authenticated with check (approved = false and team_notes is null);

drop policy if exists "app can send build kit packs" on public.spec_requests;
create policy "app can send build kit packs" on public.spec_requests
  for insert to anon, authenticated with check (status = 0 and team_notes is null);

-- Status of one build kit pack request, only when its number and phone match.
create or replace function public.spec_request_status(p_id text, p_phone text)
returns smallint
language sql stable security definer
set search_path = ''
as $$
  select r.status from public.spec_requests r where r.id = p_id and r.phone = p_phone
$$;

revoke execute on function public.spec_request_status(text, text) from public, anon, authenticated;
grant execute on function public.spec_request_status(text, text) to anon, authenticated;

-- ── Order status lookup ───────────────────────────────────────────────────
-- Returns only the status number, and only when the order number and phone match.
create or replace function public.order_status(p_id text, p_phone text)
returns smallint
language sql stable security definer
set search_path = ''
as $$
  select o.status from public.orders o where o.id = p_id and o.phone = p_phone
$$;

revoke execute on function public.order_status(text, text) from public, anon, authenticated;
grant execute on function public.order_status(text, text) to anon, authenticated;

-- ── Makers near a PIN code ────────────────────────────────────────────────
-- Approved makers whose PIN code shares the first three digits (the same postal
-- district), same PIN first. Returns no phone numbers: families reach a maker
-- through a connection request, and the team introduces them.
create or replace function public.makers_near(p_pin text, p_craft text default null)
returns table (id bigint, name text, craft text, craft_note text, area text, about text, same_pin boolean)
language sql stable security definer
set search_path = ''
as $$
  select m.id, m.name, m.craft, m.craft_note, m.area, m.about, m.pin = p_pin
  from public.makers m
  where m.approved
    and p_pin ~ '^[1-9][0-9]{5}$'
    and left(m.pin, 3) = left(p_pin, 3)
    and (p_craft is null or m.craft = p_craft)
  order by (m.pin = p_pin) desc, m.created_at
  limit 20
$$;

revoke execute on function public.makers_near(text, text) from public, anon, authenticated;
grant execute on function public.makers_near(text, text) to anon, authenticated;

-- ══ Kits and the community (2026-12) ═══════════════════════════════════════
-- Ready kits in fixed sizes (kits.js), ordered from the app; no payment in the app:
-- the team calls to confirm the price and delivery. custom = "a different size, please".
-- Safe to run again on an existing database.
create table if not exists public.kit_requests (
  id           text primary key check (id ~ '^LBM-[A-Z0-9]{6}$'),
  created_at   timestamptz not null default now(),
  kit          text not null check (kit ~ '^[a-z]{2,20}$'),
  size         text not null check (size in ('S', 'M', 'L')),
  build        text not null default 'assemble' check (build in ('assemble', 'make')),  -- assemble: cut and drilled; make: planks and templates
  custom       boolean not null default false,
  parent_name  text not null check (length(parent_name) between 1 and 80),
  phone        text not null check (phone ~ '^[6-9][0-9]{9}$'),
  address      text not null check (length(address) between 1 and 200),
  area         text not null check (length(area) between 1 and 80),
  pin          text not null check (pin ~ '^[1-9][0-9]{5}$'),
  notes        text check (length(notes) <= 300),
  status       smallint not null default 0 check (status between 0 and 3),  -- 0 new, 1 confirmed, 2 packed, 3 delivered
  team_notes   text
);
alter table public.kit_requests add column if not exists build text not null default 'assemble' check (build in ('assemble', 'make'));
alter table public.kit_requests enable row level security;
revoke all on public.kit_requests from anon, authenticated;
grant insert (id, kit, size, build, custom, parent_name, phone, address, area, pin, notes) on public.kit_requests to anon, authenticated;
drop policy if exists "app can order kits" on public.kit_requests;
create policy "app can order kits" on public.kit_requests
  for insert to anon, authenticated with check (status = 0 and team_notes is null);

-- Help requests: "ask a creator / maker / educator" (kind 'help', with a role, the kit and a note).
alter table public.signups add column if not exists role text check (role in ('creator', 'maker', 'educator'));
alter table public.signups add column if not exists kit  text check (kit ~ '^[a-z]{2,20}$');
alter table public.signups add column if not exists note text check (length(note) <= 300);
alter table public.signups drop constraint if exists signups_kind_check;
alter table public.signups add constraint signups_kind_check check (kind in ('knit', 'clay', 'farm', 'visit', 'connect', 'help'));
grant insert (kind, parent_name, phone, child_age, children, path, pin, maker_id, role, kit, note) on public.signups to anon, authenticated;

-- People who join the community: makers, and now creators and educators too.
alter table public.makers add column if not exists role text not null default 'maker' check (role in ('maker', 'creator', 'educator'));
grant insert (name, craft, craft_note, area, pin, phone, about, teaches_children, agreed_code, role) on public.makers to anon, authenticated;
