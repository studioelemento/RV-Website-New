export const approvedReview = { status: "APPROVED" } as const;

export function catalogueRating(rows: readonly { rating: number; count: number }[]) {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  let sum = 0;
  for (const { rating, count: frequency } of rows) {
    if (rating < 1 || rating > 5 || !Number.isInteger(rating)) continue;
    distribution[rating as keyof typeof distribution] += frequency;
    count += frequency;
    sum += rating * frequency;
  }
  return { count, average: count ? Math.round(sum * 100 / count) / 100 : null, distribution };
}
