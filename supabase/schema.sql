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
comment on column public.orders.total_inr is 'Calculated in the browser: check it against the price list before cutting';

-- ── Sign-ups: Knit and Clay waiting lists, farm workshop interest ─────────
create table if not exists public.signups (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  kind         text not null check (kind in ('knit', 'clay', 'farm')),
  parent_name  text not null check (length(parent_name) between 1 and 80),
  phone        text not null check (phone ~ '^[6-9][0-9]{9}$'),
  child_age    text check (child_age in ('7–8 years', '9–11 years')),
  children     smallint check (children between 1 and 3),
  contacted    boolean not null default false
);

-- ── Access rules ──────────────────────────────────────────────────────────
alter table public.orders  enable row level security;
alter table public.signups enable row level security;

-- Supabase grants the public roles everything on new tables by default; take that back.
revoke all on public.orders, public.signups from anon, authenticated;

-- The app may insert only these columns (so it can never set status or team notes) …
grant insert (id, parent_name, phone, address, city, pin, child_name, options, total_inr, monthly_inr)
  on public.orders to anon, authenticated;
grant insert (kind, parent_name, phone, child_age, children)
  on public.signups to anon, authenticated;

-- … and row level security lets those inserts through, nothing else.
drop policy if exists "app can place orders" on public.orders;
create policy "app can place orders" on public.orders
  for insert to anon, authenticated with check (status = 0 and team_notes is null);

drop policy if exists "app can add sign-ups" on public.signups;
create policy "app can add sign-ups" on public.signups
  for insert to anon, authenticated with check (contacted = false);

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
