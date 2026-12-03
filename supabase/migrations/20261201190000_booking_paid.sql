-- Whether a booking's money has been taken, and how much.
--
-- Walk-ins at the counter pay either before they play or when they leave.
-- Nothing recorded which, so every live session read "PAID · CASH" while
-- checkout still asked to collect the full amount again.
--
--   paid_at      when the money was taken; null = not yet (pay at the end)
--   paid_amount  how much was taken then. If time or snacks are added after,
--                checkout asks only for the difference.
--
-- Additive and nullable: existing bookings read as "pay at the end", which is
-- what checkout already assumed for them.

alter table public.bookings add column if not exists paid_at timestamptz;
alter table public.bookings add column if not exists paid_amount integer;
