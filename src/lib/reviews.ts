
/**
 * Review summaries.
 *
 * Averages are computed here rather than cached on the cafés row, so there is
 * only ever one number and it cannot go stale after an edit or a deletion.
 */

export type ReviewSummary = {
  average: number;
  count: number;
  /** How many gave 1★, 2★ … 5★. Index 0 is 1★. */
  distribution: [number, number, number, number, number];
};

export const EMPTY_SUMMARY: ReviewSummary = {
  average: 0,
  count: 0,
  distribution: [0, 0, 0, 0, 0],
};

export function summarise(ratings: number[]): ReviewSummary {
  if (ratings.length === 0) return EMPTY_SUMMARY;

  const distribution: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  let total = 0;

  for (const raw of ratings) {
    const rating = Math.round(Number(raw));
    if (rating < 1 || rating > 5) continue;
    distribution[rating - 1] += 1;
    total += rating;
  }

  const count = distribution.reduce((sum, n) => sum + n, 0);
  if (count === 0) return EMPTY_SUMMARY;

  return {
    // One decimal place is what a rating is read at. More precision implies
    // an accuracy that eleven reviews do not have.
    average: Math.round((total / count) * 10) / 10,
    count,
    distribution,
  };
}
