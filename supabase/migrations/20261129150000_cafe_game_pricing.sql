-- Game-specific prices: a game that costs more than the console it runs on.
--
-- First use: GTA 6 at Playtime Gaming Cafe, playable on any PS5 and chosen when
-- booking, at Rs 200 per half hour and Rs 300 per hour, per player - against
-- the PS5's normal Rs 100 / Rs 150. A console's own price lives in
-- station_pricing / console_pricing; this sits on top of it for one game.
--
-- Read by the café page, the customer booking API and the owner billing
-- screen. Written only by the server (service role), so the only policy is a
-- public read: these are prices shown to customers anyway.

begin;

create table if not exists public.cafe_game_pricing (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes(id) on delete cascade,
  -- As shown to customers and staff, e.g. 'GTA 6'.
  game_name text not null,
  -- Which kind of machine it is played on: 'ps5', 'pc', ... (console_pricing's naming).
  console_type text not null,
  half_hour_price numeric(10, 2) not null check (half_hour_price >= 0),
  hour_price numeric(10, 2) not null check (hour_price >= 0),
  -- True: the price is per player/controller and multiplies by how many play.
  per_player boolean not null default true,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cafe_id, console_type, game_name)
);

create index if not exists idx_cafe_game_pricing_cafe on public.cafe_game_pricing (cafe_id);

alter table public.cafe_game_pricing enable row level security;

drop policy if exists "Anyone can read game prices" on public.cafe_game_pricing;
create policy "Anyone can read game prices"
  on public.cafe_game_pricing for select
  using (true);

-- Which game a booking line was for, so the bill, the history and the
-- dashboard can say "GTA 6" rather than just "PS5". Null for a normal session.
alter table public.booking_items add column if not exists game_title text;

-- Playtime Gaming Cafe's GTA 6.
insert into public.cafe_game_pricing (cafe_id, game_name, console_type, half_hour_price, hour_price, per_player)
select id, 'GTA 6', 'ps5', 200, 300, true
from public.cafes
where id = '2476aa22-ff8e-4e37-bb33-d2854e84704b'
on conflict (cafe_id, console_type, game_name) do nothing;

commit;
