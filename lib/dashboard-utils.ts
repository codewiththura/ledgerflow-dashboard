/**
 * Pure dashboard aggregation utilities for sales breakdowns,
 * monthly/daily cash-flow trends, installments, channels, expenses,
 * quick metrics, and recent activity.
 *
 * Strictly side-effect free (no Firebase or React imports) so every
 * calculation can be unit-tested in isolation.
 */

export type ChartGranularity = "daily" | "monthly";

export interface DashboardProductLineItem {
  productId?: string;
  name: string;
  price: number;
  quantity: number;
}

export interface DashboardInstallment {
  id?: string;
  amount: number;
  status: string;
  paidDate?: string;
}

export interface DashboardSaleLike {
  id?: string;
  customerSocialName?: string;
  customerChannel?: string;
  transactionName?: string;
  date?: string;
  createdAt?: string;
  saleType?: "product" | "service" | string;
  products?: DashboardProductLineItem[];
  serviceName?: string;
  serviceType?: string;
  subtotal?: number;
  discountAmount?: number;
  total: number;
  shared?: boolean;
  installments?: DashboardInstallment[];
}

export interface DashboardIncomeLike {
  id?: string;
  title?: string;
  amount: number;
  date: string;
  createdAt?: string;
  shared?: boolean;
  incomeType?: "business" | "personal" | "other" | string;
}

export interface DashboardExpenseLike {
  id?: string;
  title?: string;
  amount: number;
  date: string;
  createdAt?: string;
  shared?: boolean;
  expenseType?: "business" | "personal" | string;
}

export interface ProductBreakdownItem {
  key: string;
  name: string;
  quantity: number;
  revenue: number;
}

export interface ServiceBreakdownItem {
  key: string;
  name: string;
  serviceType: string;
  orders: number;
  collected: number;
  pending: number;
  contractTotal: number;
  paidOrders: number;
  partialOrders: number;
  unpaidOrders: number;
}

export interface SalesBreakdownSummary {
  products: ProductBreakdownItem[];
  totalProductOrders: number;
  totalProductQty: number;
  totalProductGross: number;
  totalProductDiscount: number;
  totalProductNet: number;
  services: ServiceBreakdownItem[];
  totalServiceOrders: number;
  totalServiceCollected: number;
  totalServicePending: number;
  totalServiceContract: number;
}

export interface RevenueTrendPoint {
  date: string;
  sales: number;
  expenses: number;
  net: number;
  sharedSales: number;
  privateSales: number;
  sharedExpenses: number;
  privateExpenses: number;
}

export interface PendingInstallmentRow {
  id: string;
  date: string;
  customer: string;
  serviceName: string;
  serviceType: string;
  paid: number;
  pending: number;
  contractTotal: number;
  paidCount: number;
  totalCount: number;
}

export interface ChannelBreakdownItem {
  channel: string;
  label: string;
  orders: number;
  revenue: number;
  sharePercent: number;
}

export interface TopExpenseItem {
  key: string;
  title: string;
  amount: number;
  count: number;
}

export interface ExpenseBreakdownSummary {
  businessTotal: number;
  personalTotal: number;
  total: number;
  topExpenses: TopExpenseItem[];
}

export type ActivityType = "sale" | "installment" | "income" | "expense";

export interface ActivityFeedItem {
  id: string;
  date: string;
  createdAt: string;
  type: ActivityType;
  title: string;
  subtitle: string;
  amount: number;
  isInflow: boolean;
}

export interface QuickMetricsSummary {
  pendingReceivables: number;
  pendingOrdersCount: number;
  collectionRate: number | null;
  activeCustomers: number;
  averageOrderValue: number;
  totalDiscounts: number;
  totalOrders: number;
}

export interface AdjustmentLike {
  type?: string;
  amount?: number;
  date?: string;
  createdAt?: string;
}

export interface AdjustmentsSummary {
  cashIn: number;
  cashOut: number;
  net: number;
}

export function computeAdjustmentsSummary(
  adjustments: AdjustmentLike[],
  start: Date,
  end: Date
): AdjustmentsSummary {
  let cashIn = 0;
  let cashOut = 0;

  for (const adj of adjustments) {
    const rawDate = adj.date || (adj.createdAt ? adj.createdAt.slice(0, 10) : "");
    if (!isWithinRange(rawDate, start, end)) continue;

    const amt = Number(adj.amount) || 0;
    if (adj.type === "in") {
      cashIn += amt;
    } else if (adj.type === "out") {
      cashOut += amt;
    }
  }

  return { cashIn, cashOut, net: cashIn - cashOut };
}

export function computeProfitMarginPercent(
  netProfit: number,
  totalInflow: number
): number | null {
  if (totalInflow <= 0) return null;
  return (netProfit / totalInflow) * 100;
}

const CHANNEL_LABELS: Record<string, string> = {
  facebook: "Facebook",
  tiktok: "TikTok",
  telegram: "Telegram",
  web: "Web",
  person: "In-Person",
  other: "Other",
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Safely parses a `YYYY-MM-DD` string in local time to avoid UTC offset shifts.
 */
export function parseLocalDate(dateStr?: string | null): Date | null {
  if (!dateStr || typeof dateStr !== "string") return null;
  const parts = dateStr.split("-");
  if (parts.length !== 3) {
    const fallback = new Date(dateStr);
    return isNaN(fallback.getTime()) ? null : fallback;
  }
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return null;
  const parsed = new Date(year, month - 1, day);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function isWithinRange(dateStr: string | undefined, start: Date, end: Date): boolean {
  const parsed = parseLocalDate(dateStr);
  if (!parsed) return false;
  return parsed.getTime() >= start.getTime() && parsed.getTime() <= end.getTime();
}

function formatMonthKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function getDefaultChartGranularity(
  start: Date,
  end: Date,
  filter: string
): ChartGranularity {
  if (filter === "1w" || filter === "1m") {
    return "daily";
  }
  if (
    filter === "3m" ||
    filter === "1y" ||
    filter === "18m" ||
    filter === "2y" ||
    filter === "3y"
  ) {
    return "monthly";
  }
  const spanDays = Math.ceil((end.getTime() - start.getTime()) / MS_PER_DAY);
  return spanDays <= 60 ? "daily" : "monthly";
}

export function formatPeriodBucketLabel(
  label: string,
  granularity: ChartGranularity,
  includeYear: boolean = false
): string {
  if (!label || typeof label !== "string") return "";

  if (granularity === "monthly" || label.length === 7) {
    const parts = label.split("-");
    if (parts.length < 2) return label;
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    if (!year || !month) return label;
    const date = new Date(year, month - 1, 1);
    if (isNaN(date.getTime())) return label;
    return date.toLocaleDateString("en-US", {
      month: "short",
      ...(includeYear ? { year: "2-digit" } : {}),
    });
  }

  const parsed = parseLocalDate(label);
  if (!parsed) return label;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function computeSalesBreakdown(
  sales: DashboardSaleLike[]
): SalesBreakdownSummary {
  const productMap = new Map<string, ProductBreakdownItem>();
  const serviceMap = new Map<string, ServiceBreakdownItem>();

  let totalProductOrders = 0;
  let totalProductQty = 0;
  let totalProductGross = 0;
  let totalProductDiscount = 0;
  let totalProductNet = 0;

  let totalServiceOrders = 0;
  let totalServiceCollected = 0;
  let totalServicePending = 0;
  let totalServiceContract = 0;

  for (const sale of sales) {
    if (sale.saleType === "service") {
      const name = (sale.serviceName || sale.serviceType || "Unknown Service").trim();
      const key = name.toLowerCase();
      const serviceType = sale.serviceType || "Service";

      let collected = 0;
      let pending = 0;
      if (sale.installments && sale.installments.length > 0) {
        for (const inst of sale.installments) {
          const amt = Number(inst.amount) || 0;
          if (inst.status === "Paid") {
            collected += amt;
          } else {
            pending += amt;
          }
        }
      } else {
        pending = Number(sale.total) || 0;
      }

      const contractTotal = Number(sale.total) || 0;

      const existing = serviceMap.get(key) || {
        key,
        name,
        serviceType,
        orders: 0,
        collected: 0,
        pending: 0,
        contractTotal: 0,
        paidOrders: 0,
        partialOrders: 0,
        unpaidOrders: 0,
      };

      existing.orders += 1;
      existing.collected += collected;
      existing.pending += pending;
      existing.contractTotal += contractTotal;

      if (pending <= 0 && collected > 0) {
        existing.paidOrders += 1;
      } else if (collected <= 0) {
        existing.unpaidOrders += 1;
      } else {
        existing.partialOrders += 1;
      }

      serviceMap.set(key, existing);

      totalServiceOrders += 1;
      totalServiceCollected += collected;
      totalServicePending += pending;
      totalServiceContract += contractTotal;
    } else {
      totalProductOrders += 1;
      totalProductDiscount += Number(sale.discountAmount) || 0;
      totalProductNet += Number(sale.total) || 0;

      if (sale.products && sale.products.length > 0) {
        for (const p of sale.products) {
          const key = p.productId || p.name.trim().toLowerCase();
          const qty = Number(p.quantity) || 0;
          const lineRevenue = (Number(p.price) || 0) * qty;

          const existing = productMap.get(key) || {
            key,
            name: p.name,
            quantity: 0,
            revenue: 0,
          };
          existing.quantity += qty;
          existing.revenue += lineRevenue;
          productMap.set(key, existing);

          totalProductQty += qty;
          totalProductGross += lineRevenue;
        }
      }
    }
  }

  const products = Array.from(productMap.values()).sort(
    (a, b) => b.revenue - a.revenue || b.quantity - a.quantity
  );

  const services = Array.from(serviceMap.values()).sort(
    (a, b) => b.collected - a.collected || b.orders - a.orders
  );

  return {
    products,
    totalProductOrders,
    totalProductQty,
    totalProductGross,
    totalProductDiscount,
    totalProductNet,
    services,
    totalServiceOrders,
    totalServiceCollected,
    totalServicePending,
    totalServiceContract,
  };
}

/**
 * Builds daily or zero-filled monthly cash-flow trend points.
 * Paid service installments are bucketed by `paidDate` (falling back to sale `date`)
 * and checked directly against `[start, end]` so cross-month payments land accurately.
 */
export function buildRevenueTrendData(
  sales: DashboardSaleLike[],
  expenses: DashboardExpenseLike[],
  incomes: DashboardIncomeLike[],
  start: Date,
  end: Date,
  granularity: ChartGranularity
): RevenueTrendPoint[] {
  const map = new Map<string, RevenueTrendPoint>();

  const ensureBucket = (key: string): RevenueTrendPoint => {
    let bucket = map.get(key);
    if (!bucket) {
      bucket = {
        date: key,
        sales: 0,
        expenses: 0,
        net: 0,
        sharedSales: 0,
        privateSales: 0,
        sharedExpenses: 0,
        privateExpenses: 0,
      };
      map.set(key, bucket);
    }
    return bucket;
  };

  const toBucketKey = (dateStr: string): string =>
    granularity === "monthly" ? dateStr.slice(0, 7) : dateStr;

  if (granularity === "monthly") {
    const startIsFinite = start.getTime() > 0;
    if (startIsFinite && start.getTime() <= end.getTime()) {
      const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
      const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
      let safety = 0;
      while (cursor.getTime() <= endMonth.getTime() && safety < 120) {
        ensureBucket(formatMonthKey(cursor));
        cursor.setMonth(cursor.getMonth() + 1);
        safety += 1;
      }
    }
  }

  for (const sale of sales) {
    const isShared = sale.shared === true;
    if (sale.saleType === "service" && sale.installments) {
      for (const inst of sale.installments) {
        if (inst.status !== "Paid") continue;
        const dateStr = inst.paidDate || sale.date;
        if (!dateStr || !isWithinRange(dateStr, start, end)) continue;
        const bucket = ensureBucket(toBucketKey(dateStr));
        const amt = Number(inst.amount) || 0;
        bucket.sales += amt;
        if (isShared) {
          bucket.sharedSales += amt;
        } else {
          bucket.privateSales += amt;
        }
      }
    } else if (sale.date && isWithinRange(sale.date, start, end)) {
      const bucket = ensureBucket(toBucketKey(sale.date));
      const amt = Number(sale.total) || 0;
      bucket.sales += amt;
      if (isShared) {
        bucket.sharedSales += amt;
      } else {
        bucket.privateSales += amt;
      }
    }
  }

  for (const inc of incomes) {
    if (!inc.date || !isWithinRange(inc.date, start, end)) continue;
    const bucket = ensureBucket(toBucketKey(inc.date));
    const amt = Number(inc.amount) || 0;
    bucket.sales += amt;
    if (inc.shared === true) {
      bucket.sharedSales += amt;
    } else {
      bucket.privateSales += amt;
    }
  }

  for (const exp of expenses) {
    if (!exp.date || !isWithinRange(exp.date, start, end)) continue;
    const bucket = ensureBucket(toBucketKey(exp.date));
    const amt = Number(exp.amount) || 0;
    bucket.expenses += amt;
    if (exp.shared === true) {
      bucket.sharedExpenses += amt;
    } else {
      bucket.privateExpenses += amt;
    }
  }

  return Array.from(map.values())
    .map((point) => ({
      ...point,
      net: point.sales - point.expenses,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function computePendingInstallments(
  sales: DashboardSaleLike[]
): PendingInstallmentRow[] {
  const rows: PendingInstallmentRow[] = [];

  for (const sale of sales) {
    if (sale.saleType !== "service") continue;

    let paid = 0;
    let pending = 0;
    let paidCount = 0;
    let totalCount = 0;

    if (sale.installments && sale.installments.length > 0) {
      totalCount = sale.installments.length;
      for (const inst of sale.installments) {
        const amt = Number(inst.amount) || 0;
        if (inst.status === "Paid") {
          paid += amt;
          paidCount += 1;
        } else {
          pending += amt;
        }
      }
    } else {
      pending = Number(sale.total) || 0;
      totalCount = 1;
    }

    if (pending <= 0) continue;

    rows.push({
      id: sale.id || `${sale.date || "unknown"}-${sale.transactionName || ""}`,
      date: sale.date || "",
      customer:
        (sale.customerSocialName || "").trim() ||
        (sale.transactionName || "").trim() ||
        "Unknown Customer",
      serviceName: (sale.serviceName || sale.serviceType || "Service").trim(),
      serviceType: sale.serviceType || "Service",
      paid,
      pending,
      contractTotal: Number(sale.total) || paid + pending,
      paidCount,
      totalCount,
    });
  }

  return rows.sort(
    (a, b) => a.date.localeCompare(b.date) || b.pending - a.pending
  );
}

export function computeChannelBreakdown(
  sales: DashboardSaleLike[]
): ChannelBreakdownItem[] {
  const map = new Map<string, { channel: string; label: string; orders: number; revenue: number }>();
  let totalRevenue = 0;

  for (const sale of sales) {
    const rawKey = (sale.customerChannel || "").trim().toLowerCase();
    const channel = rawKey || "other";
    const label = CHANNEL_LABELS[channel] || channel.charAt(0).toUpperCase() + channel.slice(1);

    let collected = 0;
    if (sale.saleType === "service") {
      if (sale.installments && sale.installments.length > 0) {
        for (const inst of sale.installments) {
          if (inst.status === "Paid") {
            collected += Number(inst.amount) || 0;
          }
        }
      }
    } else {
      collected = Number(sale.total) || 0;
    }

    const existing = map.get(channel) || { channel, label, orders: 0, revenue: 0 };
    existing.orders += 1;
    existing.revenue += collected;
    map.set(channel, existing);

    totalRevenue += collected;
  }

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      sharePercent: totalRevenue > 0 ? (item.revenue / totalRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue || b.orders - a.orders);
}

export function computeExpenseBreakdown(
  expenses: DashboardExpenseLike[],
  topLimit: number = 5
): ExpenseBreakdownSummary {
  let businessTotal = 0;
  let personalTotal = 0;
  const titleMap = new Map<string, TopExpenseItem>();

  for (const exp of expenses) {
    const amt = Number(exp.amount) || 0;
    if (exp.expenseType === "personal") {
      personalTotal += amt;
    } else {
      businessTotal += amt;
    }

    const displayTitle = (exp.title || "Untitled Expense").trim();
    const key = displayTitle.toLowerCase();
    const existing = titleMap.get(key) || {
      key,
      title: displayTitle,
      amount: 0,
      count: 0,
    };
    existing.amount += amt;
    existing.count += 1;
    titleMap.set(key, existing);
  }

  const topExpenses = Array.from(titleMap.values())
    .sort((a, b) => b.amount - a.amount || b.count - a.count)
    .slice(0, topLimit);

  return {
    businessTotal,
    personalTotal,
    total: businessTotal + personalTotal,
    topExpenses,
  };
}

export function buildRecentActivity(
  sales: DashboardSaleLike[],
  incomes: DashboardIncomeLike[],
  expenses: DashboardExpenseLike[],
  limit: number = 10
): ActivityFeedItem[] {
  const items: ActivityFeedItem[] = [];

  for (const sale of sales) {
    const customer =
      (sale.customerSocialName || "").trim() ||
      (sale.transactionName || "").trim() ||
      "Customer";

    if (sale.saleType === "service") {
      const svcName = (sale.serviceName || sale.serviceType || "Service").trim();
      if (sale.installments && sale.installments.length > 0) {
        sale.installments.forEach((inst, idx) => {
          if (inst.status !== "Paid") return;
          const isPartial = (sale.installments?.length || 0) > 1;
          items.push({
            id: `inst-${sale.id || "sale"}-${inst.id || idx}`,
            date: inst.paidDate || sale.date || "",
            createdAt: sale.createdAt || "",
            type: isPartial ? "installment" : "sale",
            title: svcName,
            subtitle: isPartial
              ? `${customer} · Payment #${idx + 1}`
              : customer,
            amount: Number(inst.amount) || 0,
            isInflow: true,
          });
        });
      }
    } else {
      const productLabel =
        sale.products && sale.products.length > 0
          ? sale.products.length > 1
            ? `${sale.products[0].name} +${sale.products.length - 1}`
            : sale.products[0].name
          : "Product Sale";

      items.push({
        id: `sale-${sale.id || sale.date || ""}`,
        date: sale.date || "",
        createdAt: sale.createdAt || "",
        type: "sale",
        title: productLabel,
        subtitle: customer,
        amount: Number(sale.total) || 0,
        isInflow: true,
      });
    }
  }

  for (const inc of incomes) {
    items.push({
      id: `inc-${inc.id || inc.date}`,
      date: inc.date || "",
      createdAt: inc.createdAt || "",
      type: "income",
      title: (inc.title || "Custom Income").trim(),
      subtitle: inc.incomeType
        ? inc.incomeType.charAt(0).toUpperCase() + inc.incomeType.slice(1)
        : "Income",
      amount: Number(inc.amount) || 0,
      isInflow: true,
    });
  }

  for (const exp of expenses) {
    items.push({
      id: `exp-${exp.id || exp.date}`,
      date: exp.date || "",
      createdAt: exp.createdAt || "",
      type: "expense",
      title: (exp.title || "Expense").trim(),
      subtitle: exp.expenseType === "personal" ? "Personal" : "Business",
      amount: Number(exp.amount) || 0,
      isInflow: false,
    });
  }

  return items
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .slice(0, limit);
}

export function computeQuickMetrics(
  sales: DashboardSaleLike[],
  breakdown: SalesBreakdownSummary
): QuickMetricsSummary {
  let pendingOrdersCount = 0;
  let totalDiscounts = 0;
  const customerSet = new Set<string>();

  for (const sale of sales) {
    if (sale.transactionName) {
      customerSet.add(sale.transactionName.trim().toLowerCase());
    }
    totalDiscounts += Number(sale.discountAmount) || 0;
    if (sale.saleType === "service") {
      const hasPending =
        sale.installments && sale.installments.length > 0
          ? sale.installments.some((inst) => inst.status !== "Paid")
          : (Number(sale.total) || 0) > 0;
      if (hasPending) {
        pendingOrdersCount += 1;
      }
    }
  }

  const totalOrders = breakdown.totalProductOrders + breakdown.totalServiceOrders;
  const totalCollectedSales =
    breakdown.totalProductNet + breakdown.totalServiceCollected;

  return {
    pendingReceivables: breakdown.totalServicePending,
    pendingOrdersCount,
    collectionRate:
      breakdown.totalServiceContract > 0
        ? (breakdown.totalServiceCollected / breakdown.totalServiceContract) * 100
        : null,
    activeCustomers: customerSet.size,
    averageOrderValue: totalOrders > 0 ? totalCollectedSales / totalOrders : 0,
    totalDiscounts,
    totalOrders,
  };
}
