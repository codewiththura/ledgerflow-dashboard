export type VisibilityOption = "Shared" | "Only Me";
export type SaleType = "product" | "service";
export type PaymentType = "Full" | "Partial";
export type InstallmentPlan = "2" | "3" | "custom";
export type CustomerChannel = "facebook" | "tiktok" | "telegram" | "web" | "person";
export type ExpenseType = "business" | "personal";
export type IncomeType = "business" | "personal" | "other";

export interface ProductItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Installment {
  id: string;
  amount: number;
  status: "Paid" | "Pending";
  paidDate?: string;
  accountId?: string;
  transactionMethod?: string;
}

export interface Sale {
  id: string;
  customerSocialName: string;
  customerEmail: string;
  customerChannel?: CustomerChannel | string;
  transactionName: string;
  transactionMethod: string;
  accountId?: string;
  date: string;
  products: ProductItem[];
  subtotal: number;
  total: number;
  shared: boolean;
  approved?: boolean;
  createdBy: string;
  createdAt: string;
  discountName?: string;
  discountAmount?: number;
  note?: string;
  // Service sales fields
  saleType?: SaleType;
  serviceType?: string;
  serviceName?: string;
  paymentType?: PaymentType;
  installmentPlan?: InstallmentPlan;
  installments?: Installment[];
}

export type SaleInput = Omit<Sale, "id">;

export interface Expense {
  id: string;
  title: string;
  amount: number;
  date: string;
  note: string;
  shared: boolean;
  approved?: boolean;
  createdBy: string;
  createdAt: string;
  expenseType?: ExpenseType;
  accountId?: string;
  accountName?: string;
}

export type ExpenseInput = Omit<Expense, "id">;

export interface Income {
  id: string;
  title: string;
  amount: number;
  accountId: string;
  accountName?: string;
  date: string;
  note?: string;
  incomeType?: IncomeType;
  shared: boolean;
  approved?: boolean;
  createdBy: string;
  createdByEmail?: string;
  createdAt: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type IncomeInput = Omit<Income, "id">;
