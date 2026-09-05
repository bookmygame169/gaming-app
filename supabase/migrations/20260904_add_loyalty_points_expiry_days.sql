-- Days a loyalty point lasts after it is earned. 0 means never, which is what
-- every cafe has had until now: adding this column must not change a single
-- existing balance, so the default is 0 and NOT NULL.
--
-- Expiry is computed at read time from loyalty_ledger and never written to it,
-- so lowering or clearing this setting brings the points back. Applied to the
-- live database on 2026-09-04.
alter table public.loyalty_settings
  add column if not exists points_expiry_days integer not null default 0;

comment on column public.loyalty_settings.points_expiry_days is
  'Days a point lasts after being earned. 0 = never expires. Expiry is computed at read time from loyalty_ledger, never written to it, so lowering or clearing this restores the points.';
