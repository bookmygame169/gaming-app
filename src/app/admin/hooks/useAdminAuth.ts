import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

export function useAdminAuth() {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const [checkingRole, setCheckingRole] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function checkRole() {
      try {
        const res = await fetch("/api/admin/verify", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.isAdmin) {
          if (!cancelled) {
            setAllowed(false);
            setCheckingRole(false);
          }
          router.replace("/admin/login");
          return;
        }

        if (!cancelled) {
          setAllowed(true);
          setCheckingRole(false);
        }
      } catch (err) {
        console.error("Error checking admin role:", err);
        if (!cancelled) {
          setAllowed(false);
          setCheckingRole(false);
        }
        router.replace("/admin/login");
      }
    }

    checkRole();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return { allowed, checkingRole };
}
