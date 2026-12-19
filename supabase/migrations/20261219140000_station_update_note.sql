-- The PC updater's last log line, sent with each heartbeat.
--
-- A PC that stays on an old version after "Update" used to give no reason
-- short of someone opening C:\ProgramData\BookMyGame\update.log at the café.
-- The dashboard shows this line next to the PC instead. Until this runs, the
-- heartbeat simply leaves it out.

ALTER TABLE public.station_status ADD COLUMN IF NOT EXISTS update_note TEXT;
