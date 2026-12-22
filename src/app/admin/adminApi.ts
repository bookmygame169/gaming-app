/**
 * Every admin write goes through /api/admin/*: the direct Supabase call is
 * blocked on the cafés' ISP, which is where an admin usually is, and the
 * routes are where the fields being written can actually be checked.
 */
export async function adminApi(path: string, method: "GET" | "POST" | "PUT" | "DELETE", body?: unknown) {
  const res = await fetch(`/api/admin/${path}`, {
    method,
    credentials: "include",
    ...(body === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

export async function updateCafe(cafeId: string, updates: Record<string, unknown>) {
  await adminApi("cafes", "PUT", { cafeId, updates });
}

export function errorText(err: unknown, fallback: string): string {
  return (err instanceof Error && err.message) || fallback;
}

/** Runs a button's action and shows an alert if it fails. */
export async function orAlert(fallback: string, action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch (err) {
    console.error(`${fallback}:`, err);
    alert(errorText(err, fallback));
  }
}
