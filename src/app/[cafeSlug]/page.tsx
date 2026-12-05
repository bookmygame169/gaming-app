import { notFound, redirect } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ cafeSlug: string }> };

/**
 * bookmygame.co.in/<café-slug> - the short address a café prints on its
 * counter QR and puts in its Instagram bio, so the café page can stand in for
 * a website of its own.
 *
 * Every named route (/cafes, /owner, /login, ...) is matched before this one,
 * so it only ever sees paths nothing else claims. Anything that is not a
 * café's slug is the normal 404.
 */
export default async function CafeShortLink({ params }: Props) {
  const { cafeSlug } = await params;
  const slug = decodeURIComponent(cafeSlug || "").toLowerCase();

  if (!/^[a-z0-9][a-z0-9-]{1,80}$/.test(slug)) notFound();

  const { data } = await supabase
    .from("cafes")
    .select("slug")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (!data?.slug) notFound();

  redirect(`/cafes/${data.slug}`);
}
