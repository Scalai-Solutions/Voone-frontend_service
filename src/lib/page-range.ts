/**
 * The "Mostrando 1–10 de 42" range of a paged list. `pageSize` is the page's capacity, `shown` how
 * many rows are on screen. When the total is known the range never runs past it, so a stale or
 * disagreeing row count can never read "1–9 de 1".
 */
export function pageRange(page: number, pageSize: number, shown: number, total: number | null): { first: number; last: number } {
  const offset = (page - 1) * pageSize;
  const last = offset + shown;
  const cappedLast = total === null ? last : Math.min(last, total);
  const first = Math.min(offset + 1, Math.max(cappedLast, 1));

  return { first, last: cappedLast };
}
