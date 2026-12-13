-- Migration: fixed QR stickers for stations with no screen (PS5)
--
-- A PC draws a fresh single-use QR on its lock screen (station_unlock_tokens).
-- A PS5 kept in rest mode has no screen of ours, so the customer scans a
-- printed sticker on the station instead.
--
-- The sticker does not unlock anything by itself. Opening it, signed in,
-- issues an ordinary single-use token for that station and sends the phone to
-- the usual /play/<token> page, so the customer still has to pay (UPI, which
-- the owner confirms, or wallet) or start on hours they own. The old
-- objection to a fixed QR - "a permanent password to the machine" - does not
-- apply when every use of it costs the person using it.
--
-- One live sticker per station. Printing a new one revokes the old, so a
-- sticker that was photographed or peeled off can be retired.

CREATE TABLE IF NOT EXISTS public.station_qr_stickers (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id      UUID NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  -- Lower case, as in station_unlock_tokens and the MQTT topics.
  station_name TEXT NOT NULL,
  -- Random, URL-safe; the only thing printed on the sticker.
  code         TEXT NOT NULL UNIQUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_at   TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS station_qr_stickers_one_live_idx
  ON public.station_qr_stickers (cafe_id, station_name)
  WHERE revoked_at IS NULL;

COMMENT ON TABLE public.station_qr_stickers IS
  'Printed QR per station (PS5). Opening it issues a normal single-use station_unlock_tokens code; paying is still required.';

ALTER TABLE public.station_qr_stickers ENABLE ROW LEVEL SECURITY;
-- No policies: read and written only by Next.js routes using the service role.
