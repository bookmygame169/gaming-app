-- Which screen a PC shows - the website's kiosk or the agent's old built-in
-- one - and why, sent with each heartbeat and shown on the dashboard. Until
-- this runs, the heartbeat simply leaves it out.

ALTER TABLE public.station_status ADD COLUMN IF NOT EXISTS kiosk_note TEXT;
