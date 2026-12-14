-- Phase 4 of the web kiosk: the café's news on its PCs, and chat between a
-- PC and the counter. Only the server (service role) touches either table.

-- Short posts the café shows on every PC's kiosk: offers, events, notices.
CREATE TABLE IF NOT EXISTS public.cafe_news (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id UUID NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  body TEXT CHECK (body IS NULL OR length(body) <= 1000),
  image_url TEXT CHECK (image_url IS NULL OR (image_url ~ '^https://' AND length(image_url) <= 1000)),
  pinned BOOLEAN NOT NULL DEFAULT false,
  -- Hidden from the kiosk after this; null means until deleted.
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cafe_news_cafe
  ON public.cafe_news (cafe_id, pinned DESC, created_at DESC);

ALTER TABLE public.cafe_news ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.cafe_news IS
  'News and offers a café shows on its PC kiosks.';

-- Messages between a PC and staff. A conversation is a station's messages
-- since its session began: the kiosk asks only for those, so the next
-- customer on that PC never sees the last one's chat.
CREATE TABLE IF NOT EXISTS public.kiosk_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id UUID NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  station_name TEXT NOT NULL,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  sender TEXT NOT NULL CHECK (sender IN ('customer', 'staff')),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 500),
  -- When the other side saw it.
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kiosk_messages_station
  ON public.kiosk_messages (cafe_id, station_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_kiosk_messages_unread
  ON public.kiosk_messages (cafe_id, created_at DESC)
  WHERE read_at IS NULL AND sender = 'customer';

ALTER TABLE public.kiosk_messages ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.kiosk_messages IS
  'Chat between a PC kiosk and the café counter.';
