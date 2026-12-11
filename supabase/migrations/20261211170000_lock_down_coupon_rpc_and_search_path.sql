-- 1. validate_coupon was SECURITY DEFINER and executable by anon and signed-in
--    users through /rest/v1/rpc/validate_coupon: anyone could guess coupon
--    codes with no rate limit. The checkout now asks /api/coupons/validate,
--    which calls it with the service role, so the public grant can go.
REVOKE EXECUTE ON FUNCTION public.validate_coupon(character varying, uuid, numeric, character varying)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_coupon(character varying, uuid, numeric, character varying)
  TO service_role;

-- 2. Pin search_path on every function the Supabase linter flagged, so a
--    caller cannot shadow a table or function the body uses. None of them
--    reference objects outside public; pg_catalog is always searched first.
ALTER FUNCTION public.trigger_set_updated_at() SET search_path = public, pg_temp;
ALTER FUNCTION public.generate_slug(text) SET search_path = public, pg_temp;
ALTER FUNCTION public.auto_generate_slug() SET search_path = public, pg_temp;
ALTER FUNCTION public.update_subscriptions_updated_at() SET search_path = public, pg_temp;
ALTER FUNCTION public.check_subscription_expiry() SET search_path = public, pg_temp;
ALTER FUNCTION public.auto_complete_ended_bookings() SET search_path = public, pg_temp;
ALTER FUNCTION public.update_station_pricing_updated_at() SET search_path = public, pg_temp;
ALTER FUNCTION public.auto_start_walkin_bookings() SET search_path = public, pg_temp;
ALTER FUNCTION public.check_booking_capacity(uuid, date, text, text, integer) SET search_path = public, pg_temp;
ALTER FUNCTION public.validate_booking_item_capacity() SET search_path = public, pg_temp;
ALTER FUNCTION public.wallet_no_overdraw() SET search_path = public, pg_temp;
ALTER FUNCTION public.booking_items_sync_station_names() SET search_path = public, pg_temp;
ALTER FUNCTION public.delete_cafe_cascade(uuid) SET search_path = public, pg_temp;
ALTER FUNCTION public.validate_coupon(character varying, uuid, numeric, character varying) SET search_path = public, pg_temp;
ALTER FUNCTION public.use_coupon(uuid, uuid, character varying, character varying, numeric, integer) SET search_path = public, pg_temp;
