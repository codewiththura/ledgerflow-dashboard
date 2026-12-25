import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  where,
  type DocumentData,
  type DocumentSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  ChunkedBatchWriter,
  generateTransferGroupId,
} from "@/lib/firestore-utils";
import { getTodayIsoDate } from "@/lib/format";
import type {
  Account,
  AccountAdjustment,
  AdjustmentType,
  TransferFeeType,
} from "@/types/account";
import type { Expense, Income, Installment, Sale } from "@/types/transaction";

const DEFAULT_ACCOUNT_NAMES = ["Kpay", "Aya"] as const;

/**
 * Resolves an account ID by matching its name.
 * Used for backward compatibility with historical sales.
 */
export async function getAccountIdByName(name: string): Promise<string | null> {
  try {
    const q = query(collection(db, "accounts"), where("name", "==", name));
    const snap = await getDocs(q);
    if (!snap.empty) {
      return snap.docs[0].id;
    }
  } catch (err) {
    console.error("Error in getAccountIdByName:", err);
  }
  return null;
}

/**
 * Automatically creates default 'Kpay' and 'Aya' accounts if no accounts exist.
 */
export async function initializeDefaultAccounts(
  createdBy: string
): Promise<void> {
  try {
    const accountsRef = collection(db, "accounts");
    const snap = await getDocs(accountsRef);
    if (snap.empty) {
      const createdAt = new Date().toISOString();
      await Promise.all(
        DEFAULT_ACCOUNT_NAMES.map((name) =>
          addDoc(accountsRef, {
            name,
            initialBalance: 0,
            currentBalance: 0,
            createdBy,
            createdAt,
          })
        )
      );
    }
  } catch (err) {
    console.error("Failed to initialize default accounts:", err);
  }
}

/**
 * Ensures no other account already uses the provided name.
 */
async function assertAccountNameAvailable(name: string): Promise<void> {
  const q = query(collection(db, "accounts"), where("name", "==", name));
  const snap = await getDocs(q);
  if (!snap.empty) {
    throw new Error(`Account with name "${name}" already exists.`);
  }
}

/**
 * Propagates an account rename across sales, adjustments, incomes, and expenses
 * using chunked batches to stay safely within Firestore's 500-op batch limit.
 */
async function syncAccountNameAcrossCollections(
  accountId: string,
  oldName: string,
  normalizedNewName: string,
  includeAccountDocUpdate: boolean
): Promise<void> {
  const salesByIdQuery = query(
    collection(db, "sales"),
    where("accountId", "==", accountId)
  );
  const salesByMethodQuery = query(
    collection(db, "sales"),
    where("transactionMethod", "==", oldName)
  );
  const adjustmentsQuery = query(
    collection(db, "account_adjustments"),
    where("accountId", "==", accountId)
  );
  const incomesQuery = query(
    collection(db, "incomes"),
    where("accountId", "==", accountId)
  );
  const expensesQuery = query(
    collection(db, "expenses"),
    where("accountId", "==", accountId)
  );

  const [snapById, snapByMethod, adjSnap, incomesSnap, expensesSnap] =
    await Promise.all([
      getDocs(salesByIdQuery),
      getDocs(salesByMethodQuery),
      getDocs(adjustmentsQuery),
      getDocs(incomesQuery),
      getDocs(expensesQuery),
    ]);

  const saleDocsMap = new Map<string, DocumentSnapshot<DocumentData>>();
  snapById.docs.forEach((d) => saleDocsMap.set(d.id, d));
  snapByMethod.docs.forEach((d) => saleDocsMap.set(d.id, d));

  const writer = new ChunkedBatchWriter(db);

  if (includeAccountDocUpdate) {
    const accountRef = doc(db, "accounts", accountId);
    await writer.add((batch) =>
      batch.update(accountRef, { name: normalizedNewName })
    );
  }

  for (const saleDoc of saleDocsMap.values()) {
    const saleData = saleDoc.data() as Partial<Sale>;
    const updates: Partial<Pick<Sale, "installments" | "transactionMethod">> =
      {};
    let hasChanges = false;

    if (saleData.saleType === "service" && saleData.installments) {
      const updatedInstallments: Installment[] = saleData.installments.map(
        (inst) => {
          if (
            inst.accountId === accountId ||
            (inst.transactionMethod &&
              inst.transactionMethod.toLowerCase() === oldName.toLowerCase())
          ) {
            hasChanges = true;
            return { ...inst, transactionMethod: normalizedNewName };
          }
          return inst;
        }
      );

      if (hasChanges) {
        updates.installments = updatedInstallments;
        const paidMethods: string[] = [];
        for (const inst of updatedInstallments) {
          if (
            inst.status === "Paid" &&
            inst.transactionMethod &&
            !paidMethods.includes(inst.transactionMethod)
          ) {
            paidMethods.push(inst.transactionMethod);
          }
        }
        updates.transactionMethod =
          paidMethods.length > 0 ? paidMethods.join(", ") : "Installments";
      }
    } else {
      updates.transactionMethod = normalizedNewName;
      hasChanges = true;
    }

    if (hasChanges) {
      await writer.add((batch) => batch.update(saleDoc.ref, updates));
    }
  }

  for (const adjDoc of adjSnap.docs) {
    await writer.add((batch) =>
      batch.update(adjDoc.ref, { accountName: normalizedNewName })
    );
  }

  for (const incDoc of incomesSnap.docs) {
    await writer.add((batch) =>
      batch.update(incDoc.ref, { accountName: normalizedNewName })
    );
  }

  for (const expDoc of expensesSnap.docs) {
    await writer.add((batch) =>
      batch.update(expDoc.ref, { accountName: normalizedNewName })
    );
  }

  await writer.commit();
}

/**
 * Creates a new account.
 */
export async function createAccount(
  name: string,
  initialBalance: number,
  createdBy: string
): Promise<void> {
  const normalizedName = name.trim();
  if (!normalizedName) {
    throw new Error("Account name cannot be empty.");
  }
  if (!Number.isFinite(initialBalance) || initialBalance < 0) {
    throw new Error("Initial balance must be 0 or a positive number.");
  }

  await assertAccountNameAvailable(normalizedName);

  await addDoc(collection(db, "accounts"), {
    name: normalizedName,
    initialBalance,
    currentBalance: initialBalance,
    createdBy,
    createdAt: new Date().toISOString(),
  });
}

/**
 * Adjusts the balance of an account and logs the adjustment atomically.
 */
export async function adjustAccountBalance(
  accountId: string,
  type: "in" | "out",
  amount: number,
  reason: string,
  createdBy: string,
  createdByEmail: string
): Promise<void> {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Adjustment amount must be a positive number.");
  }

  await runTransaction(db, async (transaction) => {
    const accountRef = doc(db, "accounts", accountId);
    const accountSnap = await transaction.get(accountRef);
    if (!accountSnap.exists()) {
      throw new Error("Account does not exist.");
    }
    const accountData = accountSnap.data() as Omit<Account, "id">;
    const currentBalance = accountData.currentBalance || 0;
    const newBalance =
      type === "in" ? currentBalance + amount : currentBalance - amount;

    const newAdjustmentRef = doc(collection(db, "account_adjustments"));

    transaction.update(accountRef, { currentBalance: newBalance });
    transaction.set(newAdjustmentRef, {
      accountId,
      accountName: accountData.name,
      type,
      amount,
      reason: reason.trim(),
      createdBy,
      createdByEmail,
      createdAt: new Date().toISOString(),
      date: getTodayIsoDate(),
    });
  });
}

/**
 * Updates an account's name and synchronizes all linked records.
 */
export async function updateAccountName(
  accountId: string,
  oldName: string,
  newName: string
): Promise<void> {
  const normalizedNewName = newName.trim();
  if (!normalizedNewName) {
    throw new Error("Account name cannot be empty.");
  }
  if (normalizedNewName.toLowerCase() === oldName.toLowerCase()) {
    if (normalizedNewName === oldName) return;
  } else {
    await assertAccountNameAvailable(normalizedNewName);
  }

  await syncAccountNameAcrossCollections(
    accountId,
    oldName,
    normalizedNewName,
    true
  );
}

/**
 * Updates an account's name and/or initial balance, logging an adjustment if initial balance changed.
 */
export async function updateAccountDetails(
  accountId: string,
  oldName: string,
  newName: string,
  oldInitialBalance: number,
  newInitialBalance: number,
  createdBy: string,
  createdByEmail: string
): Promise<void> {
  const normalizedNewName = newName.trim();
  if (!normalizedNewName) {
    throw new Error("Account name cannot be empty.");
  }
  if (!Number.isFinite(newInitialBalance) || newInitialBalance < 0) {
    throw new Error("Initial balance must be 0 or a positive number.");
  }

  if (normalizedNewName.toLowerCase() !== oldName.toLowerCase()) {
    await assertAccountNameAvailable(normalizedNewName);
  }

  await runTransaction(db, async (transaction) => {
    const accountRef = doc(db, "accounts", accountId);
    const accountSnap = await transaction.get(accountRef);
    if (!accountSnap.exists()) {
      throw new Error("Account does not exist.");
    }
    const accountData = accountSnap.data() as Omit<Account, "id">;
    const authoritativeOldInitial =
      accountData.initialBalance ?? oldInitialBalance;
    const initialBalanceDiff = newInitialBalance - authoritativeOldInitial;
    const newCurrentBalance =
      (accountData.currentBalance || 0) + initialBalanceDiff;

    transaction.update(accountRef, {
      name: normalizedNewName,
      initialBalance: newInitialBalance,
      currentBalance: newCurrentBalance,
    });

    if (initialBalanceDiff !== 0) {
      const newAdjustmentRef = doc(collection(db, "account_adjustments"));
      transaction.set(newAdjustmentRef, {
        accountId,
        accountName: normalizedNewName,
        type: "initial_balance",
        amount: newInitialBalance,
        reason: `Initial balance updated from Ks ${authoritativeOldInitial.toLocaleString()} to Ks ${newInitialBalance.toLocaleString()}`,
        createdBy,
        createdByEmail,
        createdAt: new Date().toISOString(),
        date: getTodayIsoDate(),
      });
    }
  });

  if (normalizedNewName.toLowerCase() !== oldName.toLowerCase()) {
    await syncAccountNameAcrossCollections(
      accountId,
      oldName,
      normalizedNewName,
      false
    );
  }
}

/**
 * Computes the signed balance impact of an adjustment entry.
 */
function getAdjustmentDelta(type: AdjustmentType, amount: number): number {
  return type === "in" ? amount : type === "out" ? -amount : 0;
}

export interface AdjustmentUpdateInput {
  accountId: string;
  type: "in" | "out";
  amount: number;
  reason: string;
}

/**
 * Updates an account adjustment record and adjusts account balances atomically.
 */
export async function updateAdjustmentTransaction(
  adjustmentId: string,
  updatedAdjData: AdjustmentUpdateInput,
  oldAdjData?: Partial<AccountAdjustment>
): Promise<void> {
  await runTransaction(db, async (transaction) => {
    const adjRef = doc(db, "account_adjustments", adjustmentId);
    const liveAdjSnap = await transaction.get(adjRef);
    const authoritativeOld = liveAdjSnap.exists()
      ? (liveAdjSnap.data() as AccountAdjustment)
      : (oldAdjData as AccountAdjustment);

    const oldAccountId = authoritativeOld.accountId;
    const newAccountId = updatedAdjData.accountId;

    if (oldAccountId && oldAccountId === newAccountId) {
      const accountRef = doc(db, "accounts", newAccountId);
      const accountSnap = await transaction.get(accountRef);
      if (!accountSnap.exists()) {
        throw new Error("Account does not exist.");
      }
      const accountData = accountSnap.data() as Omit<Account, "id">;
      const balanceChange =
        getAdjustmentDelta(updatedAdjData.type, updatedAdjData.amount || 0) -
        getAdjustmentDelta(authoritativeOld.type, authoritativeOld.amount || 0);

      transaction.update(adjRef, {
        ...updatedAdjData,
        accountName: accountData.name,
      });
      transaction.update(accountRef, {
        currentBalance: (accountData.currentBalance || 0) + balanceChange,
      });
    } else {
      const oldAccountRef = oldAccountId
        ? doc(db, "accounts", oldAccountId)
        : null;
      const oldAccountSnap = oldAccountRef
        ? await transaction.get(oldAccountRef)
        : null;

      const newAccountRef = doc(db, "accounts", newAccountId);
      const newAccountSnap = await transaction.get(newAccountRef);

      if (oldAccountRef && oldAccountSnap && oldAccountSnap.exists()) {
        const oldAccountData = oldAccountSnap.data() as Omit<Account, "id">;
        const revertedBalance =
          (oldAccountData.currentBalance || 0) -
          getAdjustmentDelta(
            authoritativeOld.type,
            authoritativeOld.amount || 0
          );
        transaction.update(oldAccountRef, { currentBalance: revertedBalance });
      }

      if (!newAccountSnap.exists()) {
        throw new Error("New account does not exist.");
      }
      const newAccountData = newAccountSnap.data() as Omit<Account, "id">;
      const newAccountBalance =
        (newAccountData.currentBalance || 0) +
        getAdjustmentDelta(updatedAdjData.type, updatedAdjData.amount || 0);

      transaction.update(adjRef, {
        ...updatedAdjData,
        accountName: newAccountData.name,
      });
      transaction.update(newAccountRef, { currentBalance: newAccountBalance });
    }
  });
}

/**
 * Transfers funds between accounts atomically and logs both linked adjustments.
 */
export async function transferAccountFunds(
  sourceAccountId: string,
  targetAccountId: string,
  amount: number,
  reason: string,
  createdBy: string,
  createdByEmail: string,
  transferFeeType: TransferFeeType = "none",
  transferFeeRate = 0,
  transferFeeAmount = 0
): Promise<void> {
  if (sourceAccountId === targetAccountId) {
    throw new Error("Source and target accounts must be different.");
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Transfer amount must be a positive number.");
  }
  if (!Number.isFinite(transferFeeAmount) || transferFeeAmount < 0) {
    throw new Error("Transfer fee cannot be negative.");
  }

  const totalDeduction = amount + transferFeeAmount;

  await runTransaction(db, async (transaction) => {
    const sourceRef = doc(db, "accounts", sourceAccountId);
    const targetRef = doc(db, "accounts", targetAccountId);

    const [sourceSnap, targetSnap] = await Promise.all([
      transaction.get(sourceRef),
      transaction.get(targetRef),
    ]);

    if (!sourceSnap.exists()) {
      throw new Error("Source account does not exist.");
    }
    if (!targetSnap.exists()) {
      throw new Error("Target account does not exist.");
    }

    const sourceData = sourceSnap.data() as Omit<Account, "id">;
    const targetData = targetSnap.data() as Omit<Account, "id">;
    const sourceBalance = sourceData.currentBalance || 0;

    if (sourceBalance < totalDeduction) {
      throw new Error(
        `Insufficient funds in ${sourceData.name}. Available balance is Ks ${sourceBalance.toLocaleString()}. Required deduction (including fee) is Ks ${totalDeduction.toLocaleString()}.`
      );
    }

    const adjustmentsRef = collection(db, "account_adjustments");
    const sourceAdjRef = doc(adjustmentsRef);
    const targetAdjRef = doc(adjustmentsRef);
    const transferGroupId = generateTransferGroupId();
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split("T")[0];
    const trimmedReason = reason.trim();
    const feeText =
      transferFeeAmount > 0
        ? ` (Fee: Ks ${transferFeeAmount.toLocaleString()})`
        : "";

    transaction.update(sourceRef, {
      currentBalance: sourceBalance - totalDeduction,
    });
    transaction.update(targetRef, {
      currentBalance: (targetData.currentBalance || 0) + amount,
    });

    const sharedTransferFields = {
      createdBy,
      createdByEmail,
      createdAt: nowIso,
      date: todayDate,
      transferGroupId,
      isTransfer: true,
      transferFee: transferFeeAmount,
      transferFeeType,
      transferFeeRate,
      rawTransferAmount: amount,
    };

    transaction.set(sourceAdjRef, {
      ...sharedTransferFields,
      accountId: sourceAccountId,
      accountName: sourceData.name,
      type: "out",
      amount: totalDeduction,
      reason: `Transfer to ${targetData.name}: ${trimmedReason}${feeText}`,
      counterpartyAccountId: targetAccountId,
      counterpartyAccountName: targetData.name,
    });

    transaction.set(targetAdjRef, {
      ...sharedTransferFields,
      accountId: targetAccountId,
      accountName: targetData.name,
      type: "in",
      amount,
      reason: `Transfer from ${sourceData.name}: ${trimmedReason}${feeText}`,
      counterpartyAccountId: sourceAccountId,
      counterpartyAccountName: sourceData.name,
    });
  });
}

/**
 * Deletes an account adjustment (or both entries of a linked transfer) and reverts balance changes.
 */
export async function deleteAdjustmentTransaction(
  adjustmentId: string,
  adjData: Partial<AccountAdjustment>
): Promise<void> {
  let partnerAdjustments: AccountAdjustment[] = [];

  if (adjData.isTransfer && adjData.transferGroupId) {
    const q = query(
      collection(db, "account_adjustments"),
      where("transferGroupId", "==", adjData.transferGroupId)
    );
    const snap = await getDocs(q);
    partnerAdjustments = snap.docs.map(
      (d) => ({ id: d.id, ...d.data() } as AccountAdjustment)
    );
  } else {
    partnerAdjustments = [{ id: adjustmentId, ...adjData } as AccountAdjustment];
  }

  await runTransaction(db, async (transaction) => {
    const accountIds = Array.from(
      new Set(
        partnerAdjustments
          .map((adj) => adj.accountId)
          .filter((id): id is string => Boolean(id))
      )
    );

    // Read all accounts first to satisfy Firestore transaction read-before-write rule
    const accountSnaps = new Map<string, DocumentSnapshot<DocumentData>>();
    for (const accId of accountIds) {
      accountSnaps.set(accId, await transaction.get(doc(db, "accounts", accId)));
    }

    const deltas = new Map<string, number>();
    for (const adj of partnerAdjustments) {
      if (adj.accountId) {
        const revertDelta = -getAdjustmentDelta(adj.type, adj.amount || 0);
        deltas.set(
          adj.accountId,
          (deltas.get(adj.accountId) || 0) + revertDelta
        );
      }
      transaction.delete(doc(db, "account_adjustments", adj.id));
    }

    for (const [accId, delta] of deltas.entries()) {
      const snap = accountSnaps.get(accId);
      if (snap && snap.exists()) {
        const data = snap.data() as Omit<Account, "id">;
        transaction.update(doc(db, "accounts", accId), {
          currentBalance: (data.currentBalance || 0) + delta,
        });
      }
    }
  });
}

/**
 * Recalculates all account balances from initial balances + sales + incomes + adjustments - expenses,
 * and backfills missing accountId fields on legacy product sales.
 */
export async function recalculateAccountBalances(): Promise<void> {
  const [accountsSnap, salesSnap, adjustmentsSnap, expensesSnap, incomesSnap] =
    await Promise.all([
      getDocs(collection(db, "accounts")),
      getDocs(collection(db, "sales")),
      getDocs(collection(db, "account_adjustments")),
      getDocs(collection(db, "expenses")),
      getDocs(collection(db, "incomes")),
    ]);

  const accounts = accountsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() } as Account)
  );
  const sales = salesSnap.docs.map((d) => ({
    id: d.id,
    ref: d.ref,
    ...(d.data() as Omit<Sale, "id">),
  }));
  const adjustments = adjustmentsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() } as AccountAdjustment)
  );
  const expenses = expensesSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() } as Expense)
  );
  const incomes = incomesSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() } as Income)
  );

  const accountBalances: Record<string, number> = {};
  const accountNamesToIds: Record<string, string> = {};

  for (const acc of accounts) {
    accountBalances[acc.id] = acc.initialBalance || 0;
    accountNamesToIds[acc.name.toLowerCase()] = acc.id;
  }

  const salesToBackfill: { ref: DocumentSnapshot["ref"]; accountId: string }[] =
    [];

  for (const sale of sales) {
    if (sale.saleType === "service" && sale.installments) {
      for (const inst of sale.installments) {
        if (inst.status === "Paid") {
          const instAccountId =
            inst.accountId ||
            (inst.transactionMethod
              ? accountNamesToIds[inst.transactionMethod.toLowerCase()]
              : undefined);
          if (instAccountId && accountBalances[instAccountId] !== undefined) {
            accountBalances[instAccountId] += inst.amount || 0;
          }
        }
      }
    } else {
      let targetAccountId = sale.accountId;
      if (!targetAccountId && sale.transactionMethod) {
        targetAccountId =
          accountNamesToIds[sale.transactionMethod.toLowerCase()];
        if (targetAccountId) {
          salesToBackfill.push({ ref: sale.ref, accountId: targetAccountId });
        }
      }
      if (targetAccountId && accountBalances[targetAccountId] !== undefined) {
        accountBalances[targetAccountId] += sale.total || 0;
      }
    }
  }

  for (const inc of incomes) {
    const targetAccountId =
      inc.accountId ||
      (inc.accountName
        ? accountNamesToIds[inc.accountName.toLowerCase()]
        : undefined);
    if (targetAccountId && accountBalances[targetAccountId] !== undefined) {
      accountBalances[targetAccountId] += inc.amount || 0;
    }
  }

  for (const adj of adjustments) {
    if (adj.accountId && accountBalances[adj.accountId] !== undefined) {
      accountBalances[adj.accountId] += getAdjustmentDelta(
        adj.type,
        adj.amount || 0
      );
    }
  }

  for (const exp of expenses) {
    if (exp.accountId && accountBalances[exp.accountId] !== undefined) {
      accountBalances[exp.accountId] -= exp.amount || 0;
    }
  }

  const writer = new ChunkedBatchWriter(db);

  for (const [accId, balance] of Object.entries(accountBalances)) {
    const accRef = doc(db, "accounts", accId);
    await writer.add((batch) =>
      batch.update(accRef, { currentBalance: balance })
    );
  }

  for (const item of salesToBackfill) {
    await writer.add((batch) =>
      batch.update(item.ref, { accountId: item.accountId })
    );
  }

  await writer.commit();
}
