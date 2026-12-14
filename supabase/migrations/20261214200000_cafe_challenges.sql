-- Challenges a café sets for its players ("Play 2 hours this weekend"), and
-- who has claimed the points for finishing one.
--
-- Progress is never stored: it is worked out from completed bookings each time
-- it is shown, so it cannot drift from what was actually played. A claim
-- writes a 'bonus' row to loyalty_ledger, and the unique index below is what
-- stops one customer being paid twice for the same challenge.

CREATE TABLE IF NOT EXISTS public.cafe_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id UUID NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 200),
  -- minutes: total minutes played in the window; visits: different days played.
  kind TEXT NOT NULL CHECK (kind IN ('minutes', 'visits')),
  target INTEGER NOT NULL CHECK (target > 0 AND target <= 100000),
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  reward_points INTEGER NOT NULL CHECK (reward_points > 0 AND reward_points <= 100000),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_on >= starts_on)
);

CREATE INDEX IF NOT EXISTS idx_cafe_challenges_cafe
  ON public.cafe_challenges (cafe_id, is_active, ends_on);

CREATE TABLE IF NOT EXISTS public.cafe_challenge_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES public.cafe_challenges(id) ON DELETE CASCADE,
  cafe_id UUID NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  -- Last ten digits, as loyalty_ledger keys it.
  customer_phone TEXT NOT NULL,
  points INTEGER NOT NULL,
  station_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (challenge_id, customer_phone)
);

CREATE INDEX IF NOT EXISTS idx_cafe_challenge_claims_phone
  ON public.cafe_challenge_claims (cafe_id, customer_phone);

-- Only the server (service role) reads or writes these.
ALTER TABLE public.cafe_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cafe_challenge_claims ENABLE ROW LEVEL SECURITY;
