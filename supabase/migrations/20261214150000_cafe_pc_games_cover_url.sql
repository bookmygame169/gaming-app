-- Cover art for the web kiosk's game library: an https image link the owner
-- pastes for each game in the dashboard. Optional; Steam games also get their
-- cover from the PC itself, and anything else falls back to its icon.

ALTER TABLE public.cafe_pc_games
  ADD COLUMN IF NOT EXISTS cover_url TEXT;

ALTER TABLE public.cafe_pc_games
  DROP CONSTRAINT IF EXISTS cafe_pc_games_cover_url_https;

ALTER TABLE public.cafe_pc_games
  ADD CONSTRAINT cafe_pc_games_cover_url_https
  CHECK (cover_url IS NULL OR (cover_url ~ '^https://' AND length(cover_url) <= 1000));

COMMENT ON COLUMN public.cafe_pc_games.cover_url IS
  'Optional https cover image shown on the web kiosk game library.';
