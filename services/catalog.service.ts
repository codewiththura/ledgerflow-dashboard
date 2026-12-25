import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { ProductCatalogItem } from "@/types/catalog";

// Products
export async function createProduct(data: {
  name: string;
  price: number;
  category: string;
  createdBy: string;
}): Promise<void> {
  await addDoc(collection(db, "products"), {
    ...data,
    createdAt: new Date().toISOString(),
  });
}

export async function updateProduct(
  productId: string,
  data: { name: string; price: number; category: string }
): Promise<void> {
  await updateDoc(doc(db, "products", productId), data);
}

export async function deleteProduct(productId: string): Promise<void> {
  await deleteDoc(doc(db, "products", productId));
}

export async function fetchProductsCatalog(): Promise<ProductCatalogItem[]> {
  const q = query(collection(db, "products"), orderBy("name", "asc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      name: String(data.name || ""),
      price: Number(data.price || 0),
    };
  });
}

// Categories
export async function createCategory(
  name: string,
  createdBy: string
): Promise<void> {
  await addDoc(collection(db, "categories"), {
    name: name.trim(),
    createdBy,
    createdAt: new Date().toISOString(),
  });
}

export async function deleteCategory(categoryId: string): Promise<void> {
  await deleteDoc(doc(db, "categories", categoryId));
}

// Discounts
export async function createDiscount(
  name: string,
  value: number,
  createdBy: string
): Promise<void> {
  await addDoc(collection(db, "discounts"), {
    name: name.trim(),
    value,
    createdBy,
    createdAt: new Date().toISOString(),
  });
}

export async function deleteDiscount(discountId: string): Promise<void> {
  await deleteDoc(doc(db, "discounts", discountId));
}

// Service templates
export async function createServiceTemplate(
  name: string,
  serviceType: string,
  basePrice: number,
  createdBy: string
): Promise<void> {
  await addDoc(collection(db, "services"), {
    name: name.trim(),
    serviceType,
    basePrice,
    createdBy,
    createdAt: new Date().toISOString(),
  });
}

export async function deleteServiceTemplate(serviceId: string): Promise<void> {
  await deleteDoc(doc(db, "services", serviceId));
}
