-- Moves a membership's hours up or down in one statement.
--
-- The Play page used to read hours_remaining, work out the new figure and
-- write it back. Two sessions started at the same moment both read 5, both
-- wrote 4, and only one hour was ever taken. Here the arithmetic happens in
-- the row itself, and a spend that would go below zero changes nothing and
-- returns NULL.
CREATE OR REPLACE FUNCTION public.subscription_adjust_hours(p_id uuid, p_delta numeric)
RETURNS numeric
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_left numeric;
BEGIN
  UPDATE public.subscriptions
     SET hours_remaining = ROUND((hours_remaining + p_delta)::numeric, 2)
   WHERE id = p_id
     AND hours_remaining + p_delta >= 0
  RETURNING hours_remaining INTO v_left;

  RETURN v_left;
END;
$$;

-- Server only: the service role calls it. Browsers must never move hours.
REVOKE ALL ON FUNCTION public.subscription_adjust_hours(uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.subscription_adjust_hours(uuid, numeric) TO service_role;
