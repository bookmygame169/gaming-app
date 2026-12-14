-- How much of a booking the customer's wallet paid: when booking online, or
-- during the session from the PC (more time, food). Reports count it as
-- "Wallet" instead of folding it into the cash or UPI the rest was paid in,
-- and checkout already treats it as paid (paid_amount).
--
-- The wallet ledger is the record of the money; this is the booking's view
-- of it, kept in step by the code that spends and refunds. Filled in from
-- the ledger for anything already there.

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS wallet_paid INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.bookings
  DROP CONSTRAINT IF EXISTS bookings_wallet_paid_non_negative;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_wallet_paid_non_negative CHECK (wallet_paid >= 0);

UPDATE public.bookings b
SET wallet_paid = GREATEST(0, s.paid)
FROM (
  SELECT booking_id, -SUM(amount) AS paid
  FROM public.wallet_ledger
  WHERE booking_id IS NOT NULL AND reason IN ('spend', 'refund')
  GROUP BY booking_id
) s
WHERE b.id = s.booking_id AND b.wallet_paid <> GREATEST(0, s.paid);

COMMENT ON COLUMN public.bookings.wallet_paid IS
  'Rupees of this booking paid from the customer''s wallet (online or from the PC). Reports count it as Wallet.';
