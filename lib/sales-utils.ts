import type { Discount, ProductCatalogItem } from "../types/catalog.ts";
import type {
  Installment,
  InstallmentPlan,
  ProductItem,
  Sale,
  SaleType,
} from "../types/transaction.ts";

export interface SaleFormItem {
  productId: string;
  price: string;
  quantity: string;
}

export interface SaleTotalsResult {
  subtotal: number;
  discountVal: number;
  discountName: string;
  total: number;
}

/**
 * Resolves the discount name and numeric amount from a discount selector value.
 */
export function resolveDiscount(
  discountType: string,
  customDiscountAmount: string,
  predefinedDiscounts: Discount[]
): { discountName: string; discountVal: number } {
  if (discountType === "Custom") {
    return {
      discountName: "Custom Discount",
      discountVal: parseFloat(customDiscountAmount) || 0,
    };
  }

  if (discountType !== "None") {
    const matched = predefinedDiscounts.find((d) => d.id === discountType);
    if (matched) {
      return {
        discountName: matched.name,
        discountVal: matched.value,
      };
    }
  }

  return { discountName: "", discountVal: 0 };
}

/**
 * Computes subtotal, discount, and final total for a product or service sale form.
 */
export function calculateSaleTotals(params: {
  saleType: SaleType;
  servicePrice: string;
  saleItems: SaleFormItem[];
  discountType: string;
  discountAmount: string;
  predefinedDiscounts: Discount[];
}): SaleTotalsResult {
  let subtotal = 0;

  if (params.saleType === "service") {
    subtotal = parseFloat(params.servicePrice) || 0;
  } else {
    for (const item of params.saleItems) {
      const priceVal = parseFloat(item.price) || 0;
      const qtyVal = parseInt(item.quantity, 10) || 0;
      subtotal += priceVal * qtyVal;
    }
  }

  const { discountName, discountVal } = resolveDiscount(
    params.discountType,
    params.discountAmount,
    params.predefinedDiscounts
  );

  const total = Math.max(0, subtotal - discountVal);
  return { subtotal, discountVal, discountName, total };
}

/**
 * Synchronizes an installment schedule with the total price and chosen plan.
 * Any rounding remainder is added to the final installment.
 */
export function syncInstallments(
  totalPrice: number,
  plan: InstallmentPlan,
  customCountStr: string,
  currentInsts: Installment[]
): Installment[] {
  const count =
    plan === "2" ? 2 : plan === "3" ? 3 : parseInt(customCountStr, 10) || 2;
  if (count <= 0) return [];

  const baseAmount = Math.floor(totalPrice / count);
  const remainder = totalPrice - baseAmount * count;

  const newInsts: Installment[] = [];
  for (let i = 0; i < count; i++) {
    const id = (i + 1).toString();
    const amount = i === count - 1 ? baseAmount + remainder : baseAmount;
    const existing = currentInsts.find((inst) => inst.id === id);

    if (existing) {
      newInsts.push({ ...existing, amount });
    } else {
      newInsts.push({ id, amount, status: "Pending" });
    }
  }
  return newInsts;
}

/**
 * Merges duplicate product entries by productId, summing quantities.
 */
export function mergeProductItems(products: ProductItem[]): ProductItem[] {
  const merged = new Map<string, ProductItem>();
  for (const p of products) {
    const existing = merged.get(p.productId);
    if (existing) {
      existing.quantity += p.quantity;
    } else {
      merged.set(p.productId, { ...p });
    }
  }
  return Array.from(merged.values());
}

/**
 * Validates product sale rows and merges duplicate product IDs (keeping latest entered price).
 */
export function prepareAndValidateProductItems(
  items: SaleFormItem[],
  productsCatalog: ProductCatalogItem[]
): { items: ProductItem[]; error: string | null } {
  const merged: Record<string, ProductItem> = {};

  for (const item of items) {
    if (!item.productId) {
      return { items: [], error: "Please select a product for all rows." };
    }
    const price = parseFloat(item.price);
    const quantity = parseInt(item.quantity, 10);
    if (Number.isNaN(price) || price < 0) {
      return {
        items: [],
        error: "Product price must be a valid positive number.",
      };
    }
    if (Number.isNaN(quantity) || quantity <= 0) {
      return { items: [], error: "Quantity must be greater than zero." };
    }

    const catalogMatch = productsCatalog.find((p) => p.id === item.productId);
    const name = catalogMatch?.name || "Unknown Product";

    if (merged[item.productId]) {
      merged[item.productId].quantity += quantity;
      merged[item.productId].price = price;
    } else {
      merged[item.productId] = {
        productId: item.productId,
        name,
        price,
        quantity,
      };
    }
  }

  return { items: Object.values(merged), error: null };
}

/**
 * Returns the paid total, remaining pending total, and status summary for a service sale.
 */
export function getInstallmentSummary(installments: Installment[] = []) {
  const totalCount = installments.length;
  let paidCount = 0;
  let paidAmount = 0;
  let pendingAmount = 0;

  for (const inst of installments) {
    if (inst.status === "Paid") {
      paidCount += 1;
      paidAmount += inst.amount;
    } else {
      pendingAmount += inst.amount;
    }
  }

  const totalAmount = paidAmount + pendingAmount;

  let status: "paid" | "unpaid" | "partial";
  if (totalCount > 0 && paidCount === totalCount) {
    status = "paid";
  } else if (paidCount === 0) {
    status = "unpaid";
  } else {
    status = "partial";
  }

  return {
    totalCount,
    paidCount,
    paidAmount,
    pendingAmount,
    totalAmount,
    status,
  };
}

/**
 * Matches a historical sale's discount back to the form selector value.
 */
export function getInitialDiscountSelection(
  sale: Pick<Sale, "discountAmount" | "discountName">,
  predefinedDiscounts: Discount[]
): { discountType: string; discountAmount: string } {
  if (!sale.discountAmount || sale.discountAmount === 0) {
    return { discountType: "None", discountAmount: "0" };
  }
  if (sale.discountName === "Custom Discount") {
    return {
      discountType: "Custom",
      discountAmount: sale.discountAmount.toString(),
    };
  }
  const matched = predefinedDiscounts.find((d) => d.name === sale.discountName);
  if (matched) {
    return {
      discountType: matched.id,
      discountAmount: matched.value.toString(),
    };
  }
  return {
    discountType: "Custom",
    discountAmount: sale.discountAmount.toString(),
  };
}

/**
 * Builds the aggregated account balance deltas implied by a sale record.
 * Used across create, update, and delete sale transactions.
 */
export function computeSaleAccountDeltas(
  sale: Partial<Pick<Sale, "saleType" | "installments" | "accountId" | "total">>,
  multiplier: 1 | -1,
  target: Record<string, number> = {}
): Record<string, number> {
  if (sale.saleType === "service" && sale.installments) {
    for (const inst of sale.installments) {
      if (inst.status === "Paid" && inst.accountId) {
        target[inst.accountId] =
          (target[inst.accountId] || 0) + inst.amount * multiplier;
      }
    }
  } else if (sale.accountId) {
    target[sale.accountId] =
      (target[sale.accountId] || 0) + (sale.total || 0) * multiplier;
  }
  return target;
}

/**
 * Resolves the fallback accountId for legacy sales that only stored transactionMethod.
 */
export function resolveSaleAccountId(
  sale: Pick<Sale, "accountId" | "transactionMethod">,
  accounts: { id: string; name: string }[]
): string {
  if (sale.accountId) return sale.accountId;
  const matched = accounts.find((a) => a.name === sale.transactionMethod);
  return matched?.id || "";
}
