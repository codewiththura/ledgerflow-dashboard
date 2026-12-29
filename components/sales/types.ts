import type { Installment } from "@/lib/accounts-db";

export interface ProductItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Sale {
  id: string;
  customerSocialName: string;
  customerEmail: string;
  customerChannel?: string;
  transactionName: string;
  transactionMethod: string;
  accountId?: string;
  date: string;
  products: ProductItem[];
  subtotal: number;
  total: number;
  shared: boolean;
  createdBy: string;
  createdAt: string;
  discountName?: string;
  discountAmount?: number;
  note?: string;
  saleType?: "product" | "service";
  serviceType?: string;
  serviceName?: string;
  paymentType?: "Full" | "Partial";
  installmentPlan?: "2" | "3" | "custom";
  installments?: Installment[];
}

export interface ProductCatalogItem {
  id: string;
  name: string;
  price: number;
}

export interface ServiceCatalogItem {
  id: string;
  name: string;
  serviceType: string;
  basePrice: number;
}

export interface DiscountItem {
  id: string;
  name: string;
  value: number;
}

export interface AccountOption {
  id: string;
  name: string;
  status?: "active" | "closed";
}

export interface SalePayload {
  customerSocialName: string;
  customerEmail: string;
  customerChannel: string;
  transactionName: string;
  date: string;
  products: ProductItem[];
  subtotal: number;
  total: number;
  shared?: boolean;
  createdBy?: string;
  createdAt?: string;
  discountName: string;
  discountAmount: number;
  note: string;
  saleType: "product" | "service";
  accountId?: string;
  transactionMethod?: string;
  serviceType?: string;
  serviceName?: string;
  paymentType?: "Full" | "Partial";
  installmentPlan?: "2" | "3" | "custom";
  installments?: Installment[];
}

export const SERVICE_TYPES = [
  "Mentorship",
  "Zoom Class",
  "Support",
  "1 on 1 Class",
  "Custom",
] as const;

export const CUSTOMER_CHANNELS = [
  { value: "facebook", label: "Facebook" },
  { value: "tiktok", label: "TikTok" },
  { value: "telegram", label: "Telegram" },
  { value: "web", label: "Web" },
  { value: "person", label: "Person" },
] as const;
