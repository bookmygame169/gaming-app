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

-- What each PC reports about itself beyond its state (read-only on the PC):
-- specs: CPU, graphics card, memory, drives and a quick CPU score, written
--   when the owner presses Benchmark.
-- launcher_accounts: the Steam accounts signed in on it (names only).
-- downloads: Steam games downloading or updating, and how far along.
-- details_at: when the last of these arrived.
ALTER TABLE public.station_status
  ADD COLUMN IF NOT EXISTS specs JSONB,
  ADD COLUMN IF NOT EXISTS launcher_accounts JSONB,
  ADD COLUMN IF NOT EXISTS downloads JSONB,
  ADD COLUMN IF NOT EXISTS details_at TIMESTAMPTZ;
