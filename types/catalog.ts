export interface Product {
  id: string;
  name: string;
  price: number;
  category: string;
  createdBy: string;
  createdAt: string;
}

export interface ProductCatalogItem {
  id: string;
  name: string;
  price: number;
}

export interface Category {
  id: string;
  name: string;
  createdBy?: string;
  createdAt?: string;
}

export interface Discount {
  id: string;
  name: string;
  value: number;
  createdBy?: string;
  createdAt?: string;
}

export interface ServiceTemplate {
  id: string;
  name: string;
  serviceType: string;
  basePrice: number;
  createdBy?: string;
  createdAt?: string;
}
