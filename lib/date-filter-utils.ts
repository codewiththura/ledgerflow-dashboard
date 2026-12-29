/**
 * Pure date-range filter helpers for list pages (Sales, Expenses).
 * Always formats and compares dates as local `YYYY-MM-DD` strings to
 * match Firestore document dates without UTC offset shifts.
 */

export type DateFilterPreset =
  | "all"
  | "today"
  | "7d"
  | "30d"
  | "this_month"
  | "last_month"
  | "this_year"
  | "custom";

export interface DateFilterValue {
  preset: DateFilterPreset;
  startDate: string;
  endDate: string;
}

export interface ResolvedDateRange {
  start: string;
  end: string;
}

export const INITIAL_DATE_FILTER: DateFilterValue = {
  preset: "all",
  startDate: "",
  endDate: "",
};

export const DATE_FILTER_OPTIONS: Array<{
  value: DateFilterPreset;
  label: string;
}> = [
  { value: "all", label: "All Time" },
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "this_year", label: "This Year" },
  { value: "custom", label: "Custom Range" },
];

export function formatLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function resolveDateRange(
  filter: DateFilterValue,
  now: Date = new Date()
): ResolvedDateRange | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (filter.preset) {
    case "all":
      return null;

    case "today": {
      const iso = formatLocalISODate(today);
      return { start: iso, end: iso };
    }

    case "7d": {
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      return {
        start: formatLocalISODate(start),
        end: formatLocalISODate(today),
      };
    }

    case "30d": {
      const start = new Date(today);
      start.setDate(start.getDate() - 29);
      return {
        start: formatLocalISODate(start),
        end: formatLocalISODate(today),
      };
    }

    case "this_month": {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      return {
        start: formatLocalISODate(start),
        end: formatLocalISODate(end),
      };
    }

    case "last_month": {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return {
        start: formatLocalISODate(start),
        end: formatLocalISODate(end),
      };
    }

    case "this_year": {
      const start = new Date(today.getFullYear(), 0, 1);
      const end = new Date(today.getFullYear(), 11, 31);
      return {
        start: formatLocalISODate(start),
        end: formatLocalISODate(end),
      };
    }

    case "custom": {
      const start = filter.startDate.trim();
      const end = filter.endDate.trim();
      if (!start && !end) return null;
      return { start, end };
    }
  }
}

export function isDateFilterActive(filter: DateFilterValue): boolean {
  return resolveDateRange(filter) !== null;
}
