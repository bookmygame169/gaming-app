-- Phones (and browsers) an owner has turned booking alerts on for.
--
-- One row per device: the push service address the browser handed out, and
-- the two keys the message is encrypted with. A new online booking is sent to
-- every row for that café. A row the push service says is gone (the owner
-- cleared site data, uninstalled the app) is deleted when sending fails.
--
-- Only the server touches this table, with the service role: RLS is on and
-- there are no policies, so a browser key can neither read nor write it.

create table if not exists public.owner_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists owner_push_subscriptions_cafe_idx
  on public.owner_push_subscriptions (cafe_id);

alter table public.owner_push_subscriptions enable row level security;

revoke all on public.owner_push_subscriptions from anon, authenticated;
