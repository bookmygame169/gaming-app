-- Migration: PC management from the dashboard
-- Description: What the owner's per-PC controls need to know about each PC.
--
-- display_name: the owner's own name for a PC ("Window seat 1"). The station
--   name itself cannot change: it is the PC's address on the command broker
--   and the id its lock app was set up with.
-- mac_address: the wired network card, reported by the PC, so another PC in
--   the café can wake it with a Wake-on-LAN packet. The website cannot send
--   one itself: the packet only travels inside the café's own network.
-- seconds_left: the session time the PC itself reports, for the dashboard.
-- removed_at: set when the owner removes a PC. Its heartbeats are refused
--   and it leaves the list until it is restored.

ALTER TABLE public.station_status
  ADD COLUMN IF NOT EXISTS display_name TEXT,
  ADD COLUMN IF NOT EXISTS mac_address TEXT,
  ADD COLUMN IF NOT EXISTS seconds_left INTEGER,
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;
