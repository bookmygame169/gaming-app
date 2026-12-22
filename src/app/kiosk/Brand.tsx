/** "pc-07" → "PC 07". */
export function stationLabel(stationName: string): string {
  return stationName.toUpperCase().replace(/-/g, " ");
}

/** The BookMyGame bolt, in the colour of the text around it. */
export function BrandBolt({ size }: { size: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 28 28" fill="currentColor">
      <path fillRule="evenodd" d="M6 3h14a6 6 0 0 1 3 11 5.7 5.7 0 0 1-4 11H2l1.6-9H8l.7-4H4.4L6 3Zm6 5-2 12 10-6Z" />
    </svg>
  );
}

/** The bolt on its lime square. */
export function BrandMark() {
  return (
    <span className="flex size-[36px] items-center justify-center rounded-[10px] bg-[#d8ff3c] text-[#0b0d12]">
      <BrandBolt size={26} />
    </span>
  );
}

