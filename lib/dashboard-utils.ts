import type { Expense, Income, Sale } from "../types/transaction.ts";

export type DashboardFilterType =
  | "1w"
  | "1m"
  | "3m"
  | "1y"
  | "18m"
  | "2y"
  | "3y"
  | "custom";

export interface DateRange {
  start: Date;
  end: Date;
}

export interface TopProductMetric {
  name: string;
  quantity: number;
  revenue: number;
  category: "product" | "service";
}

export interface DashboardMetrics {
  customerCount: number;
  sharedCustomerCount: number;
  privateCustomerCount: number;
  totalSales: number;
  sharedSales: number;
  privateSales: number;
  totalCustomIncome: number;
  sharedCustomIncome: number;
  privateCustomIncome: number;
  totalInflow: number;
  sharedInflow: number;
  privateInflow: number;
  totalExpenses: number;
  sharedExpenses: number;
  privateExpenses: number;
  businessExpenses: number;
  personalExpenses: number;
  sharedBusinessExpenses: number;
  sharedPersonalExpenses: number;
  privateBusinessExpenses: number;
  privatePersonalExpenses: number;
  revenues: number;
  sharedRevenues: number;
  privateRevenues: number;
  topProducts: TopProductMetric[];
}

export interface DailyChartPoint {
  date: string;
  sales: number;
  expenses: number;
  sharedSales: number;
  privateSales: number;
  sharedExpenses: number;
  privateExpenses: number;
}

const FILTER_DAY_OFFSETS: Record<Exclude<DashboardFilterType, "custom">, number> = {
  "1w": 7,
  "1m": 30,
  "3m": 90,
  "1y": 365,
  "18m": 540,
  "2y": 730,
  "3y": 1095,
};

export function computeDateRange(
  filter: DashboardFilterType,
  startDate: string,
  endDate: string,
  now: Date = new Date()
): DateRange {
  if (filter === "custom") {
    const startBound = startDate ? new Date(startDate) : new Date(0);
    const endBound = endDate ? new Date(endDate) : new Date(now);
    startBound.setHours(0, 0, 0, 0);
    endBound.setHours(23, 59, 59, 999);
    return { start: startBound, end: endBound };
  }

  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  const start = new Date(now);
  start.setDate(end.getDate() - FILTER_DAY_OFFSETS[filter]);
  start.setHours(0, 0, 0, 0);

  return { start, end };
}

export function computePreviousDateRange(range: DateRange): DateRange {
  const durationMs = range.end.getTime() - range.start.getTime() + 1;
  const end = new Date(range.start.getTime() - 1);
  const start = new Date(end.getTime() - durationMs + 1);
  return { start, end };
}

export function filterByDateRange<T extends { date: string }>(
  items: T[],
  range: DateRange
): T[] {
  const startMs = range.start.getTime();
  const endMs = range.end.getTime();
  return items.filter((item) => {
    const itemMs = new Date(item.date).getTime();
    return itemMs >= startMs && itemMs <= endMs;
  });
}

export function computeDashboardMetrics(
  filteredSales: Sale[],
  filteredExpenses: Expense[],
  filteredIncomes: Income[] = []
): DashboardMetrics {
  const customerSet = new Set<string>();
  const sharedCustomerSet = new Set<string>();
  const privateCustomerSet = new Set<string>();

  let totalSales = 0;
  let sharedSales = 0;
  let privateSales = 0;

  const itemCounts = new Map<string, TopProductMetric>();

  for (const sale of filteredSales) {
    if (sale.transactionName) {
      const normalized = sale.transactionName.trim().toLowerCase();
      customerSet.add(normalized);
      if (sale.shared === true) {
        sharedCustomerSet.add(normalized);
      } else {
        privateCustomerSet.add(normalized);
      }
    }

    const saleAmt =
      sale.saleType === "service"
        ? (sale.installments || [])
            .filter((inst) => inst.status === "Paid")
            .reduce((sum, inst) => sum + inst.amount, 0)
        : sale.total;

    totalSales += saleAmt;
    if (sale.shared === true) {
      sharedSales += saleAmt;
    } else {
      privateSales += saleAmt;
    }

    // Aggregate top offerings
    if (sale.saleType === "service") {
      const name = sale.serviceName || sale.serviceType || "Unknown Service";
      const key = `service-${name}`;
      const existing = itemCounts.get(key);
      if (existing) {
        existing.quantity += 1;
        existing.revenue += sale.total;
      } else {
        itemCounts.set(key, { name, quantity: 1, revenue: sale.total, category: "service" });
      }
    } else if (sale.products) {
      for (const product of sale.products) {
        const key = `product-${product.productId}`;
        const existing = itemCounts.get(key);
        if (existing) {
          existing.quantity += product.quantity;
          existing.revenue += product.price * product.quantity;
        } else {
          itemCounts.set(key, {
            name: product.name,
            quantity: product.quantity,
            revenue: product.price * product.quantity,
            category: "product",
          });
        }
      }
    }
  }

  let totalCustomIncome = 0;
  let sharedCustomIncome = 0;
  let privateCustomIncome = 0;
  for (const inc of filteredIncomes) {
    totalCustomIncome += inc.amount;
    if (inc.shared === true) {
      sharedCustomIncome += inc.amount;
    } else {
      privateCustomIncome += inc.amount;
    }
  }

  const totalInflow = totalSales + totalCustomIncome;
  const sharedInflow = sharedSales + sharedCustomIncome;
  const privateInflow = privateSales + privateCustomIncome;

  let totalExpenses = 0;
  let sharedExpenses = 0;
  let privateExpenses = 0;
  let businessExpenses = 0;
  let personalExpenses = 0;
  let sharedBusinessExpenses = 0;
  let sharedPersonalExpenses = 0;
  let privateBusinessExpenses = 0;
  let privatePersonalExpenses = 0;

  for (const exp of filteredExpenses) {
    totalExpenses += exp.amount;
    const isBusiness = exp.expenseType !== "personal";
    if (isBusiness) {
      businessExpenses += exp.amount;
    } else {
      personalExpenses += exp.amount;
    }

    if (exp.shared === true) {
      sharedExpenses += exp.amount;
      if (isBusiness) {
        sharedBusinessExpenses += exp.amount;
      } else {
        sharedPersonalExpenses += exp.amount;
      }
    } else {
      privateExpenses += exp.amount;
      if (isBusiness) {
        privateBusinessExpenses += exp.amount;
      } else {
        privatePersonalExpenses += exp.amount;
      }
    }
  }

  const topProducts = Array.from(itemCounts.values())
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  return {
    customerCount: customerSet.size,
    sharedCustomerCount: sharedCustomerSet.size,
    privateCustomerCount: privateCustomerSet.size,
    totalSales,
    sharedSales,
    privateSales,
    totalCustomIncome,
    sharedCustomIncome,
    privateCustomIncome,
    totalInflow,
    sharedInflow,
    privateInflow,
    totalExpenses,
    sharedExpenses,
    privateExpenses,
    businessExpenses,
    personalExpenses,
    sharedBusinessExpenses,
    sharedPersonalExpenses,
    privateBusinessExpenses,
    privatePersonalExpenses,
    revenues: totalInflow - totalExpenses,
    sharedRevenues: sharedInflow - sharedExpenses,
    privateRevenues: privateInflow - privateExpenses,
    topProducts,
  };
}

function getOrCreateDailyPoint(
  dailyMap: Map<string, DailyChartPoint>,
  date: string
): DailyChartPoint {
  let point = dailyMap.get(date);
  if (!point) {
    point = {
      date,
      sales: 0,
      expenses: 0,
      sharedSales: 0,
      privateSales: 0,
      sharedExpenses: 0,
      privateExpenses: 0,
    };
    dailyMap.set(date, point);
  }
  return point;
}

export function buildDailyChartData(
  filteredSales: Sale[],
  filteredExpenses: Expense[],
  filteredIncomes: Income[]
): DailyChartPoint[] {
  const dailyMap = new Map<string, DailyChartPoint>();

  for (const sale of filteredSales) {
    if (sale.saleType === "service" && sale.installments) {
      for (const inst of sale.installments) {
        if (inst.status === "Paid") {
          const point = getOrCreateDailyPoint(
            dailyMap,
            inst.paidDate || sale.date
          );
          point.sales += inst.amount;
          if (sale.shared === true) {
            point.sharedSales += inst.amount;
          } else {
            point.privateSales += inst.amount;
          }
        }
      }
    } else {
      const point = getOrCreateDailyPoint(dailyMap, sale.date);
      point.sales += sale.total;
      if (sale.shared === true) {
        point.sharedSales += sale.total;
      } else {
        point.privateSales += sale.total;
      }
    }
  }

  for (const inc of filteredIncomes) {
    const point = getOrCreateDailyPoint(dailyMap, inc.date);
    point.sales += inc.amount;
    if (inc.shared === true) {
      point.sharedSales += inc.amount;
    } else {
      point.privateSales += inc.amount;
    }
  }

  for (const exp of filteredExpenses) {
    const point = getOrCreateDailyPoint(dailyMap, exp.date);
    point.expenses += exp.amount;
    if (exp.shared === true) {
      point.sharedExpenses += exp.amount;
    } else {
      point.privateExpenses += exp.amount;
    }
  }

  return Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}
