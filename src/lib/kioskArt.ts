// Windows duplicate shortcuts, executable names and compact launcher labels.
export function artworkName(label: string): string {
  return label
    .replace(/[™®©]/g, "")
    .replace(/(?:\s*\(\d{1,2}\)|\.(?:exe|url|lnk)|\s*[-–—]\s*shortcut)+\s*$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([a-zA-Z])(\d)/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

export function artworkKey(name: string) {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

// Only verified aliases. A franchise alone must never select a sequel.
export function artworkId(name: string): number | null {
  switch (artworkKey(artworkName(name))) {
    case "aimlab":
    case "aimlabs":
      return 714010;
    case "residentevilvillagebiohazardvillage":
    case "residentevilvillage":
      return 1196590;
    case "thebloodofdawnwalker":
      return 3751260;
    case "silenthilltownfall":
      return 1636440;
    case "chaintogether":
    case "chainedtogether":
      return 2567870;
    case "silenthill2":
    case "silenthill2remake":
      return 2124490;
    default:
      return null;
  }
}
