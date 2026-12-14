-- Rewards a customer claims from the kiosk on their gaming PC.
--
-- Like a food order, a claim is only a request. Staff accept it in the
-- dashboard, and only then are the points taken (a 'redeemed' row in
-- loyalty_ledger, exactly as when staff redeem by hand) and the reward handed
-- over. Rejected or cancelled claims change nothing.

CREATE TABLE IF NOT EXISTS public.kiosk_reward_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id UUID NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  station_name TEXT NOT NULL,
  customer_name TEXT,
  -- Last ten digits, as loyalty_ledger keys it.
  customer_phone TEXT NOT NULL,
  -- Not a foreign key, like loyalty_ledger.reward_id: history outlives the reward.
  reward_id UUID NOT NULL,
  reward_name TEXT NOT NULL,
  reward_kind TEXT NOT NULL,
  reward_value INTEGER NOT NULL DEFAULT 0,
  points_cost INTEGER NOT NULL CHECK (points_cost > 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
  request_id TEXT NOT NULL,
  decided_at TIMESTAMPTZ,
  decided_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (cafe_id, request_id)
);

CREATE INDEX IF NOT EXISTS idx_kiosk_reward_claims_cafe_status
  ON public.kiosk_reward_claims (cafe_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_kiosk_reward_claims_phone
  ON public.kiosk_reward_claims (cafe_id, customer_phone, status);

-- Only the server (service role) reads or writes this table.
ALTER TABLE public.kiosk_reward_claims ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.kiosk_reward_claims IS
  'Loyalty rewards claimed on the PC kiosk; staff accept them into loyalty_ledger.';
