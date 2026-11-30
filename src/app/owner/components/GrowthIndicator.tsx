import { TrendingDown, TrendingUp } from 'lucide-react';

/**
 * "+12.5%" in green or "-3.0%" in orange, for period-over-period changes.
 *
 * Lives at module level: it was declared inside Reports and InventoryAnalytics,
 * which made React treat it as a brand-new component type on every render and
 * throw away its DOM each time.
 */
export function GrowthIndicator({ value, suffix = '%' }: { value: number | null; suffix?: string }) {
  if (value === null) return <span className="text-[#f2f0ea]/40 text-xs">No prev. data</span>;
  if (value === 0) return <span className="text-[#f2f0ea]/40 text-xs">No change</span>;
  const isPositive = value > 0;
  return (
    <span className={`flex items-center gap-1 text-xs font-medium ${isPositive ? 'text-[#d8ff3c]' : 'text-[#ff5c2b]'}`}>
      {isPositive ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
      {isPositive ? '+' : ''}{value.toFixed(1)}{suffix}
    </span>
  );
}
