-- A photo for each shop item, shown on the kiosk's Shop. An https link: an
-- upload the owner made in the dashboard (stored in cafe_images) or one they
-- pasted. Optional; items without one show a drawn icon.

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS image_url TEXT;

ALTER TABLE public.inventory_items
  DROP CONSTRAINT IF EXISTS inventory_items_image_url_https;

ALTER TABLE public.inventory_items
  ADD CONSTRAINT inventory_items_image_url_https
  CHECK (image_url IS NULL OR (image_url ~ '^https://' AND length(image_url) <= 1000));

COMMENT ON COLUMN public.inventory_items.image_url IS
  'Optional https photo of the item, shown on the kiosk Shop.';
