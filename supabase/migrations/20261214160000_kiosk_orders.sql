-- Food and drink ordered by a customer from the kiosk on their gaming PC.
--
-- An order here is only a request. Staff accept it in the dashboard, and only
-- then is stock taken and the items put on the booking's bill (booking_orders),
-- exactly as if staff had added them. Rejected or cancelled orders change
-- nothing. So a customer at a PC can never add to a bill on their own.

CREATE TABLE IF NOT EXISTS public.kiosk_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id UUID NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  station_name TEXT NOT NULL,
  customer_name TEXT,
  customer_phone TEXT,
  -- [{ inventory_item_id, name, quantity, unit_price }], prices as shown to the customer.
  items JSONB NOT NULL,
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
  discount INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total INTEGER NOT NULL CHECK (total >= 0),
  coupon_id UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
  -- Set by the kiosk per tap, so a retried request does not order twice.
  request_id TEXT NOT NULL,
  decided_at TIMESTAMPTZ,
  decided_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (cafe_id, request_id)
);

CREATE INDEX IF NOT EXISTS idx_kiosk_orders_cafe_status
  ON public.kiosk_orders (cafe_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_kiosk_orders_booking
  ON public.kiosk_orders (booking_id, created_at DESC);

-- Only the server (service role) reads or writes this table.
ALTER TABLE public.kiosk_orders ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.kiosk_orders IS
  'Food and drink orders placed on the PC kiosk; staff accept them into booking_orders.';
