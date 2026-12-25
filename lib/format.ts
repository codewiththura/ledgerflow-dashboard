/**
 * Shared formatting and error-normalization helpers.
 */

export function formatCurrency(amount: number): string {
  return `Ks ${(amount || 0).toLocaleString()}`;
}

export function formatSignedCurrency(amount: number): string {
  const safe = amount || 0;
  const prefix = safe >= 0 ? "+" : "-";
  return `${prefix}Ks ${Math.abs(safe).toLocaleString()}`;
}

export function formatDateLabel(label: unknown): string {
  if (typeof label !== "string" || !label) return "";
  try {
    const parts = label.split("-");
    if (parts.length !== 3) return label;
    const [year, month, day] = parts;
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    if (Number.isNaN(date.getTime())) return label;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  } catch {
    return label;
  }
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().split("T")[0];
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }
  return fallback;
}

export function sortByDateDescThenCreatedAtDesc<
  T extends { date: string; createdAt?: string }
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const dateCompare = b.date.localeCompare(a.date);
    if (dateCompare !== 0) return dateCompare;
    return (b.createdAt || "").localeCompare(a.createdAt || "");
  });
}
