import { collection, doc, runTransaction } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Account } from "@/types/account";

/**
 * Shared atomic balance helper for single-account ledger entries (incomes & expenses).
 * `balanceSign` is -1 for expenses (deducts from balance) and +1 for incomes (adds to balance).
 */
export async function createSingleAccountEntry(
  collectionName: "expenses" | "incomes",
  entryData: Record<string, unknown> & { amount: number },
  accountId: string,
  balanceSign: 1 | -1
): Promise<void> {
  await runTransaction(db, async (transaction) => {
    const accountRef = doc(db, "accounts", accountId);
    const accountSnap = await transaction.get(accountRef);
    if (!accountSnap.exists()) {
      throw new Error("Account does not exist.");
    }
    const accountData = accountSnap.data() as Omit<Account, "id">;
    const newBalance =
      (accountData.currentBalance || 0) + balanceSign * entryData.amount;

    const newEntryRef = doc(collection(db, collectionName));
    transaction.set(newEntryRef, {
      ...entryData,
      accountId,
      accountName: accountData.name,
    });
    transaction.update(accountRef, { currentBalance: newBalance });
  });
}

export async function updateSingleAccountEntry<
  T extends { accountId?: string; amount: number }
>(
  collectionName: "expenses" | "incomes",
  entryId: string,
  updatedData: Partial<T> & { accountId: string; amount: number },
  oldData: Partial<T>,
  balanceSign: 1 | -1
): Promise<void> {
  await runTransaction(db, async (transaction) => {
    const entryRef = doc(db, collectionName, entryId);
    const liveSnap = await transaction.get(entryRef);
    const authoritativeOld = liveSnap.exists()
      ? (liveSnap.data() as Partial<T>)
      : oldData;

    const oldAccountId = authoritativeOld.accountId;
    const newAccountId = updatedData.accountId;

    if (oldAccountId && oldAccountId === newAccountId) {
      const accountRef = doc(db, "accounts", newAccountId);
      const accountSnap = await transaction.get(accountRef);
      if (!accountSnap.exists()) {
        throw new Error("Account does not exist.");
      }
      const accountData = accountSnap.data() as Omit<Account, "id">;
      const difference = updatedData.amount - (authoritativeOld.amount || 0);
      const newBalance =
        (accountData.currentBalance || 0) + balanceSign * difference;

      transaction.update(entryRef, {
        ...updatedData,
        accountName: accountData.name,
      });
      transaction.update(accountRef, { currentBalance: newBalance });
    } else {
      const oldAccountRef = oldAccountId
        ? doc(db, "accounts", oldAccountId)
        : null;
      const oldAccountSnap = oldAccountRef
        ? await transaction.get(oldAccountRef)
        : null;

      const newAccountRef = doc(db, "accounts", newAccountId);
      const newAccountSnap = await transaction.get(newAccountRef);

      if (oldAccountRef && oldAccountSnap?.exists()) {
        const oldAccountData = oldAccountSnap.data() as Omit<Account, "id">;
        const revertedBalance =
          (oldAccountData.currentBalance || 0) -
          balanceSign * (authoritativeOld.amount || 0);
        transaction.update(oldAccountRef, { currentBalance: revertedBalance });
      }

      if (!newAccountSnap.exists()) {
        throw new Error("New account does not exist.");
      }
      const newAccountData = newAccountSnap.data() as Omit<Account, "id">;
      const newAccountBalance =
        (newAccountData.currentBalance || 0) + balanceSign * updatedData.amount;

      transaction.update(entryRef, {
        ...updatedData,
        accountName: newAccountData.name,
      });
      transaction.update(newAccountRef, { currentBalance: newAccountBalance });
    }
  });
}

export async function deleteSingleAccountEntry<
  T extends { accountId?: string; amount: number }
>(
  collectionName: "expenses" | "incomes",
  entryId: string,
  entryData: Partial<T>,
  balanceSign: 1 | -1
): Promise<void> {
  await runTransaction(db, async (transaction) => {
    const entryRef = doc(db, collectionName, entryId);
    const liveSnap = await transaction.get(entryRef);
    const authoritative = liveSnap.exists()
      ? (liveSnap.data() as Partial<T>)
      : entryData;

    const accountId = authoritative.accountId;
    if (accountId) {
      const accountRef = doc(db, "accounts", accountId);
      const accountSnap = await transaction.get(accountRef);
      if (accountSnap.exists()) {
        const accountData = accountSnap.data() as Omit<Account, "id">;
        const newBalance =
          (accountData.currentBalance || 0) -
          balanceSign * (authoritative.amount || 0);
        transaction.update(accountRef, { currentBalance: newBalance });
      }
    }

    transaction.delete(entryRef);
  });
}
