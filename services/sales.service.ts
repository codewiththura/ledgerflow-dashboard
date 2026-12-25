import {
  collection,
  deleteDoc,
  doc,
  runTransaction,
  updateDoc,
  type DocumentData,
  type DocumentSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { computeSaleAccountDeltas } from "@/lib/sales-utils";
import type { Account } from "@/types/account";
import type { Sale, SaleInput } from "@/types/transaction";

function deriveTransactionMethodName(
  saleData: Partial<Sale>,
  accountSnaps: Record<string, DocumentSnapshot<DocumentData>>,
  fallbackAccountId?: string
): string {
  if (saleData.saleType === "service" && saleData.installments) {
    const paidMethods: string[] = [];
    for (const inst of saleData.installments) {
      if (inst.status === "Paid") {
        let name = inst.transactionMethod;
        if (inst.accountId && accountSnaps[inst.accountId]?.exists()) {
          name = (accountSnaps[inst.accountId].data() as Omit<Account, "id">)
            .name;
        }
        if (name && !paidMethods.includes(name)) {
          paidMethods.push(name);
        }
      }
    }
    return paidMethods.length > 0 ? paidMethods.join(", ") : "Installments";
  }

  const resolvedAccountId = fallbackAccountId ?? saleData.accountId;
  if (resolvedAccountId && accountSnaps[resolvedAccountId]?.exists()) {
    return (accountSnaps[resolvedAccountId].data() as Omit<Account, "id">).name;
  }
  return saleData.transactionMethod || "";
}

/**
 * Records a sale transaction and updates associated account balance(s) atomically.
 */
export async function createSaleTransaction(
  saleData: Omit<SaleInput, "transactionMethod"> & {
    transactionMethod?: string;
  },
  accountId: string
): Promise<void> {
  await runTransaction(db, async (transaction) => {
    const accountUpdates = computeSaleAccountDeltas(
      { ...saleData, accountId: saleData.saleType === "service" ? "" : accountId },
      1
    );

    const accountSnaps: Record<string, DocumentSnapshot<DocumentData>> = {};
    for (const accId of Object.keys(accountUpdates)) {
      const snap = await transaction.get(doc(db, "accounts", accId));
      if (!snap.exists()) {
        throw new Error(`Account ${accId} does not exist.`);
      }
      accountSnaps[accId] = snap;
    }

    const transactionMethodName = deriveTransactionMethodName(
      saleData,
      accountSnaps,
      saleData.saleType === "service" ? undefined : accountId
    );

    const newSaleRef = doc(collection(db, "sales"));
    transaction.set(newSaleRef, {
      ...saleData,
      accountId: saleData.saleType === "service" ? "" : accountId,
      transactionMethod: transactionMethodName,
    });

    for (const [accId, delta] of Object.entries(accountUpdates)) {
      const currentBal =
        (accountSnaps[accId].data() as Omit<Account, "id">).currentBalance || 0;
      transaction.update(doc(db, "accounts", accId), {
        currentBalance: currentBal + delta,
      });
    }
  });
}

/**
 * Updates a sale transaction and reconciles account balance deltas atomically.
 * Reads the live sale record inside the transaction to prevent stale-write drift.
 */
export async function updateSaleTransaction(
  saleId: string,
  updatedSaleData: Partial<Sale>,
  oldSaleData: Partial<Sale>
): Promise<void> {
  await runTransaction(db, async (transaction) => {
    const saleRef = doc(db, "sales", saleId);
    const liveSaleSnap = await transaction.get(saleRef);
    const authoritativeOld: Partial<Sale> = liveSaleSnap.exists()
      ? {
          ...(liveSaleSnap.data() as Partial<Sale>),
          accountId:
            (liveSaleSnap.data() as Partial<Sale>).accountId ||
            oldSaleData.accountId,
        }
      : oldSaleData;

    const accountChanges: Record<string, number> = {};
    computeSaleAccountDeltas(authoritativeOld, -1, accountChanges);
    computeSaleAccountDeltas(updatedSaleData, 1, accountChanges);

    const activeAccountIds = Object.keys(accountChanges).filter(
      (id) => accountChanges[id] !== 0
    );

    const accountSnaps: Record<string, DocumentSnapshot<DocumentData>> = {};
    for (const accId of activeAccountIds) {
      const snap = await transaction.get(doc(db, "accounts", accId));
      if (!snap.exists()) {
        throw new Error(`Account ${accId} does not exist.`);
      }
      accountSnaps[accId] = snap;
    }

    const transactionMethodName = deriveTransactionMethodName(
      updatedSaleData,
      accountSnaps
    );

    transaction.update(saleRef, {
      ...updatedSaleData,
      transactionMethod: transactionMethodName,
    });

    for (const accId of activeAccountIds) {
      const currentBal =
        (accountSnaps[accId].data() as Omit<Account, "id">).currentBalance || 0;
      transaction.update(doc(db, "accounts", accId), {
        currentBalance: currentBal + accountChanges[accId],
      });
    }
  });
}

/**
 * Deletes a sale transaction and reverts its balance effect atomically.
 */
export async function deleteSaleTransaction(
  saleId: string,
  saleData: Partial<Sale>
): Promise<void> {
  await runTransaction(db, async (transaction) => {
    const saleRef = doc(db, "sales", saleId);
    const liveSaleSnap = await transaction.get(saleRef);
    const authoritativeSale: Partial<Sale> = liveSaleSnap.exists()
      ? {
          ...(liveSaleSnap.data() as Partial<Sale>),
          accountId:
            (liveSaleSnap.data() as Partial<Sale>).accountId ||
            saleData.accountId,
        }
      : saleData;

    const accountDeductions = computeSaleAccountDeltas(authoritativeSale, 1);

    const accountSnaps: Record<string, DocumentSnapshot<DocumentData>> = {};
    for (const accId of Object.keys(accountDeductions)) {
      accountSnaps[accId] = await transaction.get(doc(db, "accounts", accId));
    }

    for (const [accId, deduction] of Object.entries(accountDeductions)) {
      const snap = accountSnaps[accId];
      if (snap?.exists()) {
        const currentBal =
          (snap.data() as Omit<Account, "id">).currentBalance || 0;
        transaction.update(doc(db, "accounts", accId), {
          currentBalance: currentBal - deduction,
        });
      }
    }

    transaction.delete(saleRef);
  });
}

export async function toggleSaleVisibility(
  saleId: string,
  currentShared: boolean
): Promise<void> {
  await updateDoc(doc(db, "sales", saleId), { shared: !currentShared });
}

export async function deleteSaleDocumentOnly(saleId: string): Promise<void> {
  await deleteDoc(doc(db, "sales", saleId));
}
