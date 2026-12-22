/** Whole rupees, never negative. Anything unreadable is 0. */
export function toWholeRupees(value: unknown): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, Math.round(numeric)) : 0;
}

/** A whole number of things, never negative. Anything unreadable is 0. */
export function toWholeCount(value: unknown): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : 0;
}

/**
 * Splits a total over several lines in proportion to their weights (their
 * prices, usually), in whole rupees that always add up to the total. With no
 * weights to go by the split is even.
 */
export function distributeWholeRupees(total: number, weights: number[]): number[] {
  if (weights.length === 0) return [];

  const wholeTotal = toWholeRupees(total);
  const safeWeights = weights.map((weight) => Math.max(0, Number(weight) || 0));
  const weightTotal = safeWeights.reduce((sum, weight) => sum + weight, 0);
  const exact = safeWeights.map((weight) =>
    weightTotal > 0 ? (wholeTotal * weight) / weightTotal : wholeTotal / weights.length
  );

  const shares = exact.map(Math.floor);
  let leftover = wholeTotal - shares.reduce((sum, share) => sum + share, 0);

  // The odd rupees go to the lines that lost most to rounding.
  const byFraction = exact
    .map((share, index) => ({ index, fraction: share - Math.floor(share) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const { index } of byFraction) {
    if (leftover <= 0) break;
    shares[index] += 1;
    leftover -= 1;
  }

  return shares;
}
