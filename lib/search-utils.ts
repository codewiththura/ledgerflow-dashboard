/**
 * Pure client-side search & pagination helpers.
 * Zero Firebase/React dependencies so every matcher is unit-testable.
 */

export interface SaleSearchable {
  customerSocialName?: string;
  customerEmail?: string;
  customerChannel?: string;
  transactionName?: string;
  transactionMethod?: string;
  serviceName?: string;
  serviceType?: string;
  products?: Array<{ name?: string }>;
  note?: string;
  date?: string;
}

export interface ExpenseSearchable {
  title?: string;
  note?: string;
  accountName?: string;
  expenseType?: string;
  date?: string;
}

export interface IncomeSearchable {
  title?: string;
  note?: string;
  accountName?: string;
  incomeType?: string;
  date?: string;
}

export interface ProductSearchable {
  name?: string;
  category?: string;
  price?: number;
}

export function normalizeSearchQuery(query: string): string {
  return (query || "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Multi-token case-insensitive matching across multiple fields.
 * Every space-separated token in `query` must appear somewhere in the combined fields.
 */
export function matchesAnyField(
  query: string,
  fields: Array<string | number | null | undefined>
): boolean {
  const normalized = normalizeSearchQuery(query);
  if (!normalized) return true;

  const tokens = normalized.split(" ");
  const haystack = fields
    .filter((f) => f !== null && f !== undefined)
    .map((f) => String(f).toLowerCase())
    .join(" ");

  return tokens.every((token) => haystack.includes(token));
}

export function matchesSaleSearch(sale: SaleSearchable, query: string): boolean {
  const productNames = (sale.products || []).map((p) => p.name);
  return matchesAnyField(query, [
    sale.customerSocialName,
    sale.customerEmail,
    sale.customerChannel,
    sale.transactionName,
    sale.transactionMethod,
    sale.serviceName,
    sale.serviceType,
    ...productNames,
    sale.note,
    sale.date,
  ]);
}

export function matchesExpenseSearch(
  expense: ExpenseSearchable,
  query: string
): boolean {
  return matchesAnyField(query, [
    expense.title,
    expense.note,
    expense.accountName,
    expense.expenseType,
    expense.date,
  ]);
}

export function matchesIncomeSearch(
  income: IncomeSearchable,
  query: string
): boolean {
  return matchesAnyField(query, [
    income.title,
    income.note,
    income.accountName,
    income.incomeType,
    income.date,
  ]);
}

export function matchesProductSearch(
  product: ProductSearchable,
  query: string
): boolean {
  return matchesAnyField(query, [
    product.name,
    product.category,
    product.price,
  ]);
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: number
): { pageItems: T[]; totalCount: number; hasMore: boolean; safePage: number } {
  const totalCount = items.length;
  const maxPage = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(Math.max(1, page), maxPage);
  const start = (safePage - 1) * pageSize;
  const pageItems = items.slice(start, start + pageSize);
  const hasMore = safePage * pageSize < totalCount;

  return { pageItems, totalCount, hasMore, safePage };
}
