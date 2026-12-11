-- Two spends for the same customer at the same moment (a booking and a QR
-- scan) each summed the balance before the other had saved, so both passed
-- and the wallet went below zero. The lock makes the second spend wait until
-- the first has committed, then it sees the real balance.
CREATE OR REPLACE FUNCTION public.wallet_no_overdraw()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_balance INTEGER;
BEGIN
  IF NEW.amount >= 0 THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(NEW.cafe_id::text || ':' || NEW.customer_phone));

  SELECT COALESCE(SUM(amount), 0) INTO v_balance
  FROM public.wallet_ledger
  WHERE cafe_id = NEW.cafe_id
    AND customer_phone = NEW.customer_phone;

  IF v_balance + NEW.amount < 0 THEN
    RAISE EXCEPTION 'Wallet balance is only %, cannot deduct %', v_balance, ABS(NEW.amount)
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;
