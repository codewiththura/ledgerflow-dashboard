export interface ProductItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface SaleInstallment {
  id?: string;
  amount: number;
  status: string;
  paidDate?: string;
  accountId?: string;
  transactionMethod?: string;
}

export interface Sale {
  id: string;
  customerSocialName: string;
  customerChannel?: string;
  transactionName: string;
  transactionMethod: string;
  date: string;
  products: ProductItem[];
  subtotal: number;
  total: number;
  approved?: boolean;
  shared?: boolean;
  createdAt: string;
  discountName?: string;
  discountAmount?: number;
  saleType?: "product" | "service";
  serviceType?: string;
  serviceName?: string;
  paymentType?: "Full" | "Partial";
  installmentPlan?: "2" | "3" | "custom";
  installments?: SaleInstallment[];
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  date: string;
  approved?: boolean;
  shared?: boolean;
  createdAt: string;
  expenseType?: "business" | "personal";
  note?: string;
}

export interface IncomeItem {
  id: string;
  title: string;
  amount: number;
  date: string;
  approved?: boolean;
  shared?: boolean;
  createdAt: string;
  incomeType?: "business" | "personal" | "other";
  note?: string;
}

export type FilterType =
  | "1w"
  | "1m"
  | "3m"
  | "1y"
  | "18m"
  | "2y"
  | "3y"
  | "custom";
