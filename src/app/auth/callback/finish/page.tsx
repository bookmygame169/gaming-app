// src/app/auth/callback/finish/page.tsx
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

export default function AuthCallbackFinish() {
  const router = useRouter();

  useEffect(() => {
    async function checkProfileAndRedirect() {
      // 1. Get the session to ensure we are logged in
      const { data: { session } } = await supabase.auth.getSession();

      if (session?.user) {
        // 2. Check if the user has a phone number in their profile
        const { data: profile } = await supabase
          .from('profiles')
          .select('phone')
          .eq('id', session.user.id)
          .single();

        // 3. Read the intended redirect URL
        const intendedRedirect = sessionStorage.getItem("redirectAfterLogin") || "/";
        sessionStorage.removeItem("redirectAfterLogin");

        // 4. If phone is missing, redirect to profile with a 'required' flag
        if (!profile?.phone) {
          // Store the intended URL so we can redirect back after they add their phone
          const returnUrl = encodeURIComponent(intendedRedirect);
          router.replace(`/profile?required=phone&returnUrl=${returnUrl}`);
          return;
        }

        // 5. Otherwise, go to the intended destination
        router.replace(intendedRedirect);
      } else {
        // Fallback if no session (shouldn't happen here usually)
        router.replace("/");
      }
    }

    checkProfileAndRedirect();
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0b0b0c] px-5 font-display text-[#f2f0ea]">
      <div className="flex flex-col items-center gap-4">
        <span className="block h-3 w-3 animate-pulse bg-[#d8ff3c]" />
        <p className="m-0 font-mono text-[11px] tracking-[0.2em] text-[#f2f0ea]/60">SIGNING YOU IN…</p>
      </div>
    </div>
  );
}
