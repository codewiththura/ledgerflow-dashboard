/**
 * Pure sorting utilities for Date and Amount columns across full record lists.
 */

export type SortField = "date" | "amount";
export type SortDirection = "asc" | "desc";

export interface SortState {
  field: SortField;
  direction: SortDirection;
}

/**
 * Cycles column sort state cleanly:
 * none (or different column) -> asc (inc) -> desc (dec) -> null (clear)
 */
export function cycleSortState(
  current: SortState | null,
  field: SortField
): SortState | null {
  if (!current || current.field !== field) {
    return { field, direction: "asc" };
  }
  if (current.direction === "asc") {
    return { field, direction: "desc" };
  }
  return null;
}

export function compareBySort<T>(
  a: T,
  b: T,
  sort: SortState | null,
  getDate: (item: T) => string,
  getAmount: (item: T) => number,
  getCreatedAt?: (item: T) => string
): number {
  const dateA = getDate(a) || "";
  const dateB = getDate(b) || "";
  const createdA = getCreatedAt ? getCreatedAt(a) || "" : "";
  const createdB = getCreatedAt ? getCreatedAt(b) || "" : "";

  if (!sort) {
    const dateCmp = dateB.localeCompare(dateA);
    if (dateCmp !== 0) return dateCmp;
    return createdB.localeCompare(createdA);
  }

  const multiplier = sort.direction === "asc" ? 1 : -1;

  if (sort.field === "date") {
    const dateCmp = dateA.localeCompare(dateB);
    if (dateCmp !== 0) return dateCmp * multiplier;
    return createdA.localeCompare(createdB) * multiplier;
  }

  const amountA = Number.isFinite(getAmount(a)) ? getAmount(a) : 0;
  const amountB = Number.isFinite(getAmount(b)) ? getAmount(b) : 0;
  if (amountA !== amountB) {
    return (amountA - amountB) * multiplier;
  }

  // Deterministic tie-breaker: newest first
  const dateCmp = dateB.localeCompare(dateA);
  if (dateCmp !== 0) return dateCmp;
  return createdB.localeCompare(createdA);
}

export function sortRecords<T>(
  items: T[],
  sort: SortState | null,
  getDate: (item: T) => string,
  getAmount: (item: T) => number,
  getCreatedAt?: (item: T) => string
): T[] {
  return [...items].sort((a, b) =>
    compareBySort(a, b, sort, getDate, getAmount, getCreatedAt)
  );
}

export function formatSortLabel(
  sort: SortState,
  amountLabel: string = "Amount"
): string {
  if (sort.field === "date") {
    return sort.direction === "asc" ? "Date (Old → New)" : "Date (New → Old)";
  }
  return sort.direction === "asc"
    ? `${amountLabel} (Low → High)`
    : `${amountLabel} (High → Low)`;
}
