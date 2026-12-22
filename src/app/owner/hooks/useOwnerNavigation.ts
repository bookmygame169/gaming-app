import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { NavTab } from "../types";
import { ownerPathForTab } from "../navigation";
import { useStableHandler } from "./useStableHandler";

/** Moving between tabs, and whether this is a phone-sized screen. */
export function useOwnerNavigation() {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const handleTabChange = useStableHandler((tab: NavTab) => {
    setMobileMenuOpen(false);
    router.push(ownerPathForTab(tab));
  });

  useEffect(() => {
    const measure = () => setIsMobile(window.innerWidth < 1024);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  // Old bookmarks named the tab as ?tab=…; send them to its own address.
  useEffect(() => {
    const oldTab = new URLSearchParams(window.location.search).get("tab");
    if (oldTab) router.replace(ownerPathForTab(oldTab));
  }, [router]);

  return { router, mobileMenuOpen, setMobileMenuOpen, isMobile, handleTabChange };
}
