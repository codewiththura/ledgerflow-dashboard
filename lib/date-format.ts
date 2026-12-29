/**
 * Pure date & datetime formatting helpers driven by the user's
 * selected format in Settings. Zero React or Firebase dependencies.
 */

export type DateFormatOption =
  | "YYYY-MM-DD"
  | "DD/MM/YYYY"
  | "MM/DD/YYYY"
  | "DD MMM YYYY"
  | "MMM DD, YYYY";

export const DEFAULT_DATE_FORMAT: DateFormatOption = "YYYY-MM-DD";

export const DATE_FORMAT_OPTIONS: Array<{
  value: DateFormatOption;
  label: string;
  example: string;
}> = [
  { value: "YYYY-MM-DD", label: "YYYY-MM-DD (ISO)", example: "2026-12-29" },
  { value: "DD/MM/YYYY", label: "DD/MM/YYYY", example: "29/12/2026" },
  { value: "MM/DD/YYYY", label: "MM/DD/YYYY", example: "12/29/2026" },
  { value: "DD MMM YYYY", label: "DD MMM YYYY", example: "29 Dec 2026" },
  { value: "MMM DD, YYYY", label: "MMM DD, YYYY", example: "Dec 29, 2026" },
];

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function isValidDateFormat(value: unknown): value is DateFormatOption {
  return (
    typeof value === "string" &&
    DATE_FORMAT_OPTIONS.some((opt) => opt.value === value)
  );
}

function parseDateParts(
  input?: string | Date | null
): { year: number; month: number; day: number; dateObj: Date } | null {
  if (!input) return null;

  if (input instanceof Date) {
    if (isNaN(input.getTime())) return null;
    return {
      year: input.getFullYear(),
      month: input.getMonth() + 1,
      day: input.getDate(),
      dateObj: input,
    };
  }

  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return null;

    // Exact YYYY-MM-DD string: parse in local time to prevent UTC day shift
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (isoMatch) {
      const year = Number(isoMatch[1]);
      const month = Number(isoMatch[2]);
      const day = Number(isoMatch[3]);
      const dateObj = new Date(year, month - 1, day);
      if (isNaN(dateObj.getTime())) return null;
      return { year, month, day, dateObj };
    }

    const parsed = new Date(trimmed);
    if (isNaN(parsed.getTime())) return null;
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth() + 1,
      day: parsed.getDate(),
      dateObj: parsed,
    };
  }

  return null;
}

export function formatDisplayDate(
  input?: string | Date | null,
  format: DateFormatOption = DEFAULT_DATE_FORMAT
): string {
  const parts = parseDateParts(input);
  if (!parts) {
    return typeof input === "string" && input.trim() ? input : "—";
  }

  const yyyy = String(parts.year);
  const mm = String(parts.month).padStart(2, "0");
  const dd = String(parts.day).padStart(2, "0");
  const mmm = SHORT_MONTHS[parts.month - 1] || mm;

  switch (format) {
    case "DD/MM/YYYY":
      return `${dd}/${mm}/${yyyy}`;
    case "MM/DD/YYYY":
      return `${mm}/${dd}/${yyyy}`;
    case "DD MMM YYYY":
      return `${dd} ${mmm} ${yyyy}`;
    case "MMM DD, YYYY":
      return `${mmm} ${dd}, ${yyyy}`;
    case "YYYY-MM-DD":
    default:
      return `${yyyy}-${mm}-${dd}`;
  }
}

export function formatDisplayDateTime(
  input?: string | Date | null,
  format: DateFormatOption = DEFAULT_DATE_FORMAT
): string {
  const parts = parseDateParts(input);
  if (!parts) {
    return typeof input === "string" && input.trim() ? input : "—";
  }

  const datePart = formatDisplayDate(parts.dateObj, format);
  const timePart = parts.dateObj.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${datePart}, ${timePart}`;
}
