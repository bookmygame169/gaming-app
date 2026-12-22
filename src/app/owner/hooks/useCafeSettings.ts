import { useState } from "react";
import type { CafeRow } from "../types";
import type { SaveCafe } from "./useSaveCafe";
import { useStableHandler } from "./useStableHandler";
import type { OwnerToast } from "./useToast";

const CONTACT_FIELDS = ["address", "phone", "email", "description"] as const;
/** Saved as nothing, rather than as empty text, when left blank. */
const OPTIONAL_FIELDS = [
  "google_maps_url", "instagram_url",
  "monitor_details", "processor_details", "gpu_details", "ram_details", "accessories_details",
] as const;
const TEXT_FIELDS = [...CONTACT_FIELDS, ...OPTIONAL_FIELDS];

export type CafeForm = Record<(typeof TEXT_FIELDS)[number] | "opening_time" | "closing_time" | "price_starts_from", string>;

export function cafeFormFrom(cafe: CafeRow | null): CafeForm {
  // Saved as "Mon-Sun: 10:00 AM - 11:00 PM".
  const hours = cafe?.opening_hours?.match(/(\d{1,2}:\d{2}\s*[AP]M)\s*-\s*(\d{1,2}:\d{2}\s*[AP]M)/i);
  return {
    ...(Object.fromEntries(TEXT_FIELDS.map((field) => [field, cafe?.[field] || ""])) as Record<(typeof TEXT_FIELDS)[number], string>),
    opening_time: hours?.[1].trim() || "09:00 AM",
    closing_time: hours?.[2].trim() || "11:00 PM",
    price_starts_from: cafe?.price_starts_from?.toString() || "",
  };
}

/** The Settings tab's form about the café. */
export function useCafeSettings({ currentCafe, saveCafe, toast }: {
  currentCafe: CafeRow | null;
  saveCafe: SaveCafe;
  toast: OwnerToast;
}) {
  const [editedCafe, setEditedCafe] = useState(() => cafeFormFrom(currentCafe));
  const [settingsChanged, setSettingsChanged] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Follow the saved details as they load, but never over something half typed.
  const [shownCafe, setShownCafe] = useState(currentCafe);
  if (shownCafe !== currentCafe) {
    setShownCafe(currentCafe);
    if (!settingsChanged || shownCafe?.id !== currentCafe?.id) {
      setEditedCafe(cafeFormFrom(currentCafe));
      setSettingsChanged(false);
    }
  }

  const discardSettings = useStableHandler(() => {
    setEditedCafe(cafeFormFrom(currentCafe));
    setSettingsChanged(false);
  });

  const handleSaveSettings = useStableHandler(async () => {
    if (!currentCafe) return;
    setSavingSettings(true);
    try {
      await saveCafe({
        ...Object.fromEntries(CONTACT_FIELDS.map((field) => [field, editedCafe[field]])),
        ...Object.fromEntries(OPTIONAL_FIELDS.map((field) => [field, editedCafe[field] || null])),
        opening_hours: `Mon-Sun: ${editedCafe.opening_time} - ${editedCafe.closing_time}`,
        price_starts_from: parseInt(editedCafe.price_starts_from) || null,
      });
      setSettingsChanged(false);
      toast.success("Settings saved successfully!");
    } catch (err) {
      console.error("Error saving settings:", err);
      toast.error("Failed to save settings. Please try again.");
    } finally {
      setSavingSettings(false);
    }
  });

  return { editedCafe, setEditedCafe, settingsChanged, setSettingsChanged, savingSettings, discardSettings, handleSaveSettings };
}
