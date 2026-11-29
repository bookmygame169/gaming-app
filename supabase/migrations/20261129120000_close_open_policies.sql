-- Close the access rules that let anyone with the public key read or change
-- data they should never see.
--
-- The public (anon) key ships in every browser, so these rules are the only
-- thing between it and the data. Found open on 2026-11-29:
--
--   * profiles: readable by anyone, logged in or not — names, phone numbers,
--     dates of birth, and the admin/owner password hashes.
--   * profiles: a logged-in customer could update their own role / is_admin
--     and become an admin in the eyes of every other policy.
--   * cafe_consoles: anyone could insert, change or delete any café's consoles.
--   * gallery_images: anyone could insert or delete any image.
--   * station_pricing, cash_drawer: any account with role 'owner' could change
--     every café's prices and read/change every café's cash drawer.
--   * audit_logs: anyone could write fake audit entries.
--   * subscription_usage_history: anyone could read or add usage for any
--     membership.
--
-- The app's own server uses the service-role key, which skips these rules, so
-- none of this changes what the dashboards can do. The admin console's profile
-- reads were moved to /api/admin/lookup in the same change.

begin;

-- ------------------------------------------------------------------ profiles

drop policy if exists "Allow reading profile role by id" on public.profiles;
drop policy if exists "Allow authenticated users to read profiles" on public.profiles;
-- Kept: "Users can read own profile" (auth.uid() = id).

-- Column-level access. Browsers never write profiles (saves go through
-- /api/profile), so all writes are removed.
--
-- anon keeps SELECT on id/role/is_admin only because other tables' policies
-- look up profiles to ask "is this caller an admin?". Without the privilege
-- those lookups raise "permission denied" and break the public café list.
-- RLS still shows anon zero rows.
revoke all on public.profiles from anon, authenticated;
grant select (id, role, is_admin) on public.profiles to anon;
grant select (id, role, is_admin, first_name, last_name, phone, date_of_birth,
              onboarding_complete, created_at, updated_at)
  on public.profiles to authenticated;
-- Not granted to anyone: admin_username, admin_password, owner_username,
-- owner_password. The login functions are SECURITY DEFINER and still read them.

-- ------------------------------------------------------------- cafe_consoles

drop policy if exists "Allow owners to manage their cafe consoles" on public.cafe_consoles;
create policy "Owners manage own cafe consoles" on public.cafe_consoles
  for all to authenticated
  using (exists (select 1 from public.cafes c where c.id = cafe_consoles.cafe_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.cafes c where c.id = cafe_consoles.cafe_id and c.owner_id = auth.uid()));

-- ------------------------------------------------------------ gallery_images

drop policy if exists "Allow insert for all users" on public.gallery_images;
drop policy if exists "Allow delete for all users" on public.gallery_images;
create policy "Owners manage own gallery images" on public.gallery_images
  for all to authenticated
  using (exists (select 1 from public.cafes c where c.id = gallery_images.cafe_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.cafes c where c.id = gallery_images.cafe_id and c.owner_id = auth.uid()));

-- ----------------------------------------------------------- station_pricing

drop policy if exists "Allow owners to manage their station pricing" on public.station_pricing;
create policy "Owners manage own station pricing" on public.station_pricing
  for all to authenticated
  using (exists (select 1 from public.cafes c where c.id = station_pricing.cafe_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.cafes c where c.id = station_pricing.cafe_id and c.owner_id = auth.uid()));

-- --------------------------------------------------------------- cash_drawer
-- These two only checked the caller's role, not which café. The café-scoped
-- policies beside them stay.

drop policy if exists "Allow owners to view their cash drawer" on public.cash_drawer;
drop policy if exists "Allow owners to update their cash drawer" on public.cash_drawer;

-- ---------------------------------------------------------------- audit_logs
-- Written only by the server (/api/admin/audit-logs, service role).

drop policy if exists "System can insert audit logs" on public.audit_logs;

-- ------------------------------------------------ subscription_usage_history
-- The old rules only checked that the membership existed, not whose it was.

drop policy if exists "Allow subscription usage insert" on public.subscription_usage_history;
drop policy if exists "Allow subscription usage select" on public.subscription_usage_history;
create policy "Owners read own cafe subscription usage" on public.subscription_usage_history
  for select to authenticated
  using (exists (
    select 1 from public.subscriptions s join public.cafes c on c.id = s.cafe_id
    where s.id = subscription_usage_history.subscription_id and c.owner_id = auth.uid()
  ));

commit;
