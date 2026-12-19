-- A 4-digit PIN on wallet payments made from a café PC.
--
-- Anyone sitting at a PC during someone's session could otherwise spend that
-- person's wallet on time and food with a tap. One PIN per customer per café,
-- matching how the wallet itself is kept. Stored as a salted scrypt hash, never
-- the digits. Read and written by the server only: no policies, so no client
-- can see or change a row.

CREATE TABLE IF NOT EXISTS public.wallet_pins (
  cafe_id UUID NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  -- Last ten digits, as in wallet_ledger.
  customer_phone TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  -- Wrong tries in a row; reset by a right one or by a lockout.
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  -- After too many wrong tries, PC wallet payments wait until this time.
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (cafe_id, customer_phone)
);

ALTER TABLE public.wallet_pins ENABLE ROW LEVEL SECURITY;
