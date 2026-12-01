-- The end time the owner's phone was last told about ("ends in 2 min").
--
-- Several station heartbeats can notice the same session ending, so the one
-- that sends the alert first writes the end time here and the rest skip it.
-- Storing the end time rather than a yes/no means a session extended after
-- its alert is alerted again for its new end.

alter table public.bookings
  add column if not exists end_alert_for timestamptz;
