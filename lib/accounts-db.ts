import { db } from "./firebase";
import {
  collection,
  doc,
  runTransaction,
  addDoc,
  getDocs,
  query,
  where,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
} from "firebase/firestore";

export interface Account {
  id: string;
  name: string;
  initialBalance: number;
  currentBalance: number;
  createdBy: string;
  createdAt: string;
  status?: "active" | "closed";
  closedAt?: string;
  closedBy?: string;
  closeReason?: string;
}

export interface AccountAdjustment {
  id: string;
  accountId: string;
  accountName: string;
  type: "in" | "out" | "initial_balance";
  amount: number;
  reason: string;
  createdBy: string;
  createdByEmail: string;
  createdAt: string;
  date: string;
  isTransfer?: boolean;
  transferGroupId?: string;
  counterpartyAccountId?: string;
  counterpartyAccountName?: string;
  transferFee?: number;
  transferFeeType?: "none" | "percent" | "fixed";
  transferFeeRate?: number;
  rawTransferAmount?: number;
}

export interface Installment {
  id: string;
  amount: number;
  status: "Paid" | "Pending";
  paidDate?: string;
  accountId?: string;
  transactionMethod?: string;
}

export interface SaleTransactionInput {
  saleType?: "product" | "service" | string;
  accountId?: string;
  transactionMethod?: string;
  total?: number;
  installments?: Installment[];
}

export interface ExpenseTransactionInput {
  title?: string;
  amount: number;
  date?: string;
  note?: string;
  expenseType?: string;
  accountId?: string;
  accountName?: string;
  shared?: boolean;
  createdBy?: string;
  createdByEmail?: string;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface IncomeTransactionInput {
  title?: string;
  amount: number;
  date?: string;
  note?: string;
  incomeType?: string;
  accountId?: string;
  accountName?: string;
  shared?: boolean;
  createdBy?: string;
  createdByEmail?: string;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface AdjustmentUpdateInput {
  accountId: string;
  type: "in" | "out" | "initial_balance";
  amount: number;
  reason: string;
}

export interface AdjustmentReferenceData {
  accountId?: string;
  type?: "in" | "out" | "initial_balance" | string;
  amount?: number;
  isTransfer?: boolean;
  transferGroupId?: string;
}

function assertAccountActive(
  accountData: DocumentData | undefined,
  actionLabel = "record transactions on"
) {
  if (accountData?.status === "closed") {
    const accountName =
      typeof accountData.name === "string" && accountData.name
        ? accountData.name
        : "Unknown";
    throw new Error(
      `Account "${accountName}" is closed and cannot be used to ${actionLabel}. Reopen it first if needed.`
    );
  }
}

function collectPaidMethods(installments: Installment[]): string {
  const paidMethods: string[] = [];
  for (const inst of installments) {
    if (
      inst.status === "Paid" &&
      inst.transactionMethod &&
      !paidMethods.includes(inst.transactionMethod)
    ) {
      paidMethods.push(inst.transactionMethod);
    }
  }
  return paidMethods.length > 0 ? paidMethods.join(", ") : "Installments";
}

function getNumericBalance(data: DocumentData | undefined): number {
  const bal = data?.currentBalance;
  return typeof bal === "number" && Number.isFinite(bal) ? bal : 0;
}

function getAccountName(data: DocumentData | undefined): string {
  return typeof data?.name === "string" ? data.name : "";
}

/**
 * Propagates an account rename across sales, adjustments, incomes, and expenses.
 */
async function propagateAccountRename(
  accountId: string,
  oldName: string,
  normalizedNewName: string,
  alsoUpdateAccountDoc: boolean
) {
  const salesQuery1 = query(
    collection(db, "sales"),
    where("accountId", "==", accountId)
  );
  const salesQuery2 = query(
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

  const [snap1, snap2, adjSnap, incomesSnap, expensesSnap] = await Promise.all([
    getDocs(salesQuery1),
    getDocs(salesQuery2),
    getDocs(adjustmentsQuery),
    getDocs(incomesQuery),
    getDocs(expensesQuery),
  ]);

  const saleDocsMap = new Map<string, QueryDocumentSnapshot<DocumentData>>();
  snap1.docs.forEach((d) => saleDocsMap.set(d.id, d));
  snap2.docs.forEach((d) => saleDocsMap.set(d.id, d));

  const batch = writeBatch(db);

  if (alsoUpdateAccountDoc) {
    batch.update(doc(db, "accounts", accountId), { name: normalizedNewName });
  }

  saleDocsMap.forEach((saleDoc) => {
    const saleData = saleDoc.data();
    const updates: Record<string, unknown> = {};
    let hasChanges = false;

    if (saleData.saleType === "service" && Array.isArray(saleData.installments)) {
      const installments = saleData.installments as Installment[];
      const updatedInstallments = installments.map((inst) => {
        if (
          inst.accountId === accountId ||
          (inst.transactionMethod &&
            inst.transactionMethod.toLowerCase() === oldName.toLowerCase())
        ) {
          hasChanges = true;
          return {
            ...inst,
            transactionMethod: normalizedNewName,
          };
        }
        return inst;
      });

      if (hasChanges) {
        updates.installments = updatedInstallments;
        updates.transactionMethod = collectPaidMethods(updatedInstallments);
      }
    } else {
      updates.transactionMethod = normalizedNewName;
      hasChanges = true;
    }

    if (hasChanges) {
      batch.update(saleDoc.ref, updates);
    }
  });

  adjSnap.docs.forEach((adjDoc) => {
    batch.update(adjDoc.ref, { accountName: normalizedNewName });
  });

  incomesSnap.docs.forEach((incDoc) => {
    batch.update(incDoc.ref, { accountName: normalizedNewName });
  });

  expensesSnap.docs.forEach((expDoc) => {
    batch.update(expDoc.ref, { accountName: normalizedNewName });
  });

  await batch.commit();
}

/**
 * Resolves an account ID by matching the name.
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
    console.warn("Error in getAccountIdByName:", err);
  }
  return null;
}

/**
 * Automatically creates default 'Kpay' and 'Aya' accounts if no accounts exist.
 */
export async function initializeDefaultAccounts(createdBy: string) {
  try {
    const accountsRef = collection(db, "accounts");
    const snap = await getDocs(accountsRef);
    if (snap.empty) {
      await addDoc(accountsRef, {
        name: "Kpay",
        initialBalance: 0,
        currentBalance: 0,
        status: "active",
        createdBy,
        createdAt: new Date().toISOString(),
      });
      await addDoc(accountsRef, {
        name: "Aya",
        initialBalance: 0,
        currentBalance: 0,
        status: "active",
        createdBy,
        createdAt: new Date().toISOString(),
      });
    }
  } catch (err) {
    console.warn("Failed to initialize default accounts:", err);
  }
}

/**
 * Creates a new account.
 */
export async function createAccount(
  name: string,
  initialBalance: number,
  createdBy: string
) {
  const normalizedName = name.trim();
  const q = query(
    collection(db, "accounts"),
    where("name", "==", normalizedName)
  );
  const snap = await getDocs(q);
  if (!snap.empty) {
    throw new Error(`Account with name "${normalizedName}" already exists.`);
  }

  const accountsRef = collection(db, "accounts");
  await addDoc(accountsRef, {
    name: normalizedName,
    initialBalance,
    currentBalance: initialBalance,
    status: "active",
    createdBy,
    createdAt: new Date().toISOString(),
  });
}

/**
 * Adjusts the balance of an account and logs the adjustment.
 */
export async function adjustAccountBalance(
  accountId: string,
  type: "in" | "out",
  amount: number,
  reason: string,
  createdBy: string,
  createdByEmail: string
) {
  await runTransaction(db, async (transaction) => {
    const accountRef = doc(db, "accounts", accountId);
    const accountSnap = await transaction.get(accountRef);
    if (!accountSnap.exists()) {
      throw new Error("Account does not exist.");
    }
    const accountData = accountSnap.data();
    assertAccountActive(accountData, "adjust balance");

    const currentBalance = getNumericBalance(accountData);
    const newBalance =
      type === "in" ? currentBalance + amount : currentBalance - amount;

    const adjustmentsCollectionRef = collection(db, "account_adjustments");
    const newAdjustmentRef = doc(adjustmentsCollectionRef);

    transaction.update(accountRef, {
      currentBalance: newBalance,
    });

    transaction.set(newAdjustmentRef, {
      accountId,
      accountName: getAccountName(accountData),
      type,
      amount,
      reason: reason.trim(),
      createdBy,
      createdByEmail,
      createdAt: new Date().toISOString(),
      date: new Date().toISOString().split("T")[0],
    });
  });
}

/**
 * Records a sale transaction and updates the account balance.
 */
export async function createSaleTransaction(
  saleData: SaleTransactionInput,
  accountId: string
) {
  await runTransaction(db, async (transaction) => {
    const accountUpdates: Record<string, number> = {};

    if (saleData.saleType === "service" && saleData.installments) {
      saleData.installments.forEach((inst) => {
        if (inst.status === "Paid" && inst.accountId) {
          accountUpdates[inst.accountId] =
            (accountUpdates[inst.accountId] || 0) + inst.amount;
        }
      });
    } else if (accountId) {
      accountUpdates[accountId] =
        (accountUpdates[accountId] || 0) + (saleData.total || 0);
    }

    const accountSnaps: Record<string, DocumentSnapshot<DocumentData>> = {};
    for (const accId of Object.keys(accountUpdates)) {
      const accountRef = doc(db, "accounts", accId);
      accountSnaps[accId] = await transaction.get(accountRef);
      if (!accountSnaps[accId].exists()) {
        throw new Error(`Account ${accId} does not exist.`);
      }
      assertAccountActive(accountSnaps[accId].data(), "record a new sale");
    }

    const salesCollectionRef = collection(db, "sales");
    const newSaleRef = doc(salesCollectionRef);

    let transactionMethodName = "";
    if (saleData.saleType === "service" && saleData.installments) {
      transactionMethodName = collectPaidMethods(saleData.installments);
    } else if (accountId && accountSnaps[accountId]) {
      transactionMethodName = getAccountName(accountSnaps[accountId].data());
    }

    transaction.set(newSaleRef, {
      ...(saleData as DocumentData),
      accountId: saleData.saleType === "service" ? "" : accountId,
      transactionMethod: transactionMethodName,
    });

    for (const accId of Object.keys(accountUpdates)) {
      const accountRef = doc(db, "accounts", accId);
      const currentBal = getNumericBalance(accountSnaps[accId].data());
      transaction.update(accountRef, {
        currentBalance: currentBal + accountUpdates[accId],
      });
    }
  });
}

/**
 * Updates a sale transaction and adjusts account balances accordingly.
 */
export async function updateSaleTransaction(
  saleId: string,
  updatedSaleData: SaleTransactionInput,
  oldSaleData: SaleTransactionInput
) {
  await runTransaction(db, async (transaction) => {
    const saleRef = doc(db, "sales", saleId);
    const accountChanges: Record<string, number> = {};

    // Deduct old payments
    if (oldSaleData.saleType === "service" && oldSaleData.installments) {
      oldSaleData.installments.forEach((inst) => {
        if (inst.status === "Paid" && inst.accountId) {
          accountChanges[inst.accountId] =
            (accountChanges[inst.accountId] || 0) - inst.amount;
        }
      });
    } else {
      const oldAccountId = oldSaleData.accountId;
      if (oldAccountId) {
        accountChanges[oldAccountId] =
          (accountChanges[oldAccountId] || 0) - (oldSaleData.total || 0);
      }
    }

    // Add updated payments
    if (
      updatedSaleData.saleType === "service" &&
      updatedSaleData.installments
    ) {
      updatedSaleData.installments.forEach((inst) => {
        if (inst.status === "Paid" && inst.accountId) {
          accountChanges[inst.accountId] =
            (accountChanges[inst.accountId] || 0) + inst.amount;
        }
      });
    } else {
      const newAccountId = updatedSaleData.accountId;
      if (newAccountId) {
        accountChanges[newAccountId] =
          (accountChanges[newAccountId] || 0) + (updatedSaleData.total || 0);
      }
    }

    const activeAccountIds = Object.keys(accountChanges).filter(
      (id) => accountChanges[id] !== 0
    );

    const accountSnaps: Record<string, DocumentSnapshot<DocumentData>> = {};
    for (const accId of activeAccountIds) {
      const accountRef = doc(db, "accounts", accId);
      accountSnaps[accId] = await transaction.get(accountRef);
      if (!accountSnaps[accId].exists()) {
        throw new Error(`Account ${accId} does not exist.`);
      }
      // Allow reducing/reverting older charges on a closed account,
      // while blocking new inflows into a closed account.
      if (accountChanges[accId] > 0) {
        assertAccountActive(
          accountSnaps[accId].data(),
          "receive new sale payments"
        );
      }
    }

    let transactionMethodName = updatedSaleData.transactionMethod || "";
    if (
      updatedSaleData.saleType === "service" &&
      updatedSaleData.installments
    ) {
      const resolvedInstallments = updatedSaleData.installments.map((inst) => {
        if (inst.status === "Paid" && inst.accountId && accountSnaps[inst.accountId]) {
          return {
            ...inst,
            transactionMethod: getAccountName(accountSnaps[inst.accountId].data()),
          };
        }
        return inst;
      });
      transactionMethodName = collectPaidMethods(resolvedInstallments);
    } else {
      const newAccountId = updatedSaleData.accountId;
      if (newAccountId && accountSnaps[newAccountId]) {
        transactionMethodName = getAccountName(accountSnaps[newAccountId].data());
      }
    }

    transaction.update(saleRef, {
      ...(updatedSaleData as DocumentData),
      transactionMethod: transactionMethodName,
    });

    for (const accId of activeAccountIds) {
      const accountRef = doc(db, "accounts", accId);
      const currentBal = getNumericBalance(accountSnaps[accId].data());
      transaction.update(accountRef, {
        currentBalance: currentBal + accountChanges[accId],
      });
    }
  });
}

/**
 * Deletes a sale transaction and removes its total from the associated account balance.
 */
export async function deleteSaleTransaction(
  saleId: string,
  saleData: SaleTransactionInput
) {
  await runTransaction(db, async (transaction) => {
    const saleRef = doc(db, "sales", saleId);
    const accountDeductions: Record<string, number> = {};

    if (saleData.saleType === "service" && saleData.installments) {
      saleData.installments.forEach((inst) => {
        if (inst.status === "Paid" && inst.accountId) {
          accountDeductions[inst.accountId] =
            (accountDeductions[inst.accountId] || 0) + inst.amount;
        }
      });
    } else {
      const accountId = saleData.accountId;
      if (accountId) {
        accountDeductions[accountId] =
          (accountDeductions[accountId] || 0) + (saleData.total || 0);
      }
    }

    const accountSnaps: Record<string, DocumentSnapshot<DocumentData>> = {};
    for (const accId of Object.keys(accountDeductions)) {
      const accountRef = doc(db, "accounts", accId);
      accountSnaps[accId] = await transaction.get(accountRef);
    }

    for (const accId of Object.keys(accountDeductions)) {
      if (accountSnaps[accId] && accountSnaps[accId].exists()) {
        const currentBal = getNumericBalance(accountSnaps[accId].data());
        const accountRef = doc(db, "accounts", accId);
        transaction.update(accountRef, {
          currentBalance: currentBal - accountDeductions[accId],
        });
      }
    }

    transaction.delete(saleRef);
  });
}

/**
 * Updates an account's name and synchronizes the change to all associated records.
 */
export async function updateAccountName(
  accountId: string,
  oldName: string,
  newName: string
) {
  const normalizedNewName = newName.trim();
  if (!normalizedNewName) {
    throw new Error("Account name cannot be empty.");
  }
  if (normalizedNewName.toLowerCase() === oldName.toLowerCase()) {
    if (normalizedNewName === oldName) return;
  } else {
    const q = query(
      collection(db, "accounts"),
      where("name", "==", normalizedNewName)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      throw new Error(
        `Account with name "${normalizedNewName}" already exists.`
      );
    }
  }

  await propagateAccountRename(accountId, oldName, normalizedNewName, true);
}

/**
 * Records an expense transaction and subtracts the amount from the account balance.
 */
export async function createExpenseTransaction(
  expenseData: ExpenseTransactionInput,
  accountId: string
) {
  await runTransaction(db, async (transaction) => {
    const accountRef = doc(db, "accounts", accountId);
    const accountSnap = await transaction.get(accountRef);
    if (!accountSnap.exists()) {
      throw new Error("Account does not exist.");
    }
    const accountData = accountSnap.data();
    assertAccountActive(accountData, "record a new expense");
    const newBalance = getNumericBalance(accountData) - expenseData.amount;

    const expensesCollectionRef = collection(db, "expenses");
    const newExpenseRef = doc(expensesCollectionRef);

    transaction.set(newExpenseRef, {
      ...(expenseData as DocumentData),
      accountId,
      accountName: getAccountName(accountData),
    });

    transaction.update(accountRef, {
      currentBalance: newBalance,
    });
  });
}

/**
 * Updates an expense transaction and adjusts account balances accordingly.
 */
export async function updateExpenseTransaction(
  expenseId: string,
  updatedExpenseData: Partial<ExpenseTransactionInput> & { amount: number },
  oldExpenseData: Partial<ExpenseTransactionInput>
) {
  await runTransaction(db, async (transaction) => {
    const expenseRef = doc(db, "expenses", expenseId);
    const oldAccountId = oldExpenseData.accountId;
    const newAccountId = updatedExpenseData.accountId;

    if (!newAccountId) {
      throw new Error("Please select an account.");
    }

    if (oldAccountId && oldAccountId === newAccountId) {
      const accountRef = doc(db, "accounts", newAccountId);
      const accountSnap = await transaction.get(accountRef);
      if (!accountSnap.exists()) {
        throw new Error("Account does not exist.");
      }
      const accountData = accountSnap.data();
      const difference = updatedExpenseData.amount - (oldExpenseData.amount || 0);
      const newBalance = getNumericBalance(accountData) - difference;

      transaction.update(expenseRef, {
        ...(updatedExpenseData as DocumentData),
        accountName: getAccountName(accountData),
      });
      transaction.update(accountRef, {
        currentBalance: newBalance,
      });
    } else {
      let oldAccountSnap: DocumentSnapshot<DocumentData> | null = null;
      if (oldAccountId) {
        oldAccountSnap = await transaction.get(doc(db, "accounts", oldAccountId));
      }

      const newAccountRef = doc(db, "accounts", newAccountId);
      const newAccountSnap = await transaction.get(newAccountRef);

      if (oldAccountId && oldAccountSnap && oldAccountSnap.exists()) {
        const oldAccountData = oldAccountSnap.data();
        const newOldBalance =
          getNumericBalance(oldAccountData) + (oldExpenseData.amount || 0);
        transaction.update(doc(db, "accounts", oldAccountId), {
          currentBalance: newOldBalance,
        });
      }

      if (!newAccountSnap.exists()) {
        throw new Error("New account does not exist.");
      }
      const newAccountData = newAccountSnap.data();
      assertAccountActive(newAccountData, "assign an expense");
      const newNewBalance =
        getNumericBalance(newAccountData) - updatedExpenseData.amount;

      transaction.update(expenseRef, {
        ...(updatedExpenseData as DocumentData),
        accountName: getAccountName(newAccountData),
      });
      transaction.update(newAccountRef, {
        currentBalance: newNewBalance,
      });
    }
  });
}

/**
 * Deletes an expense transaction and adds its amount back to the associated account balance.
 */
export async function deleteExpenseTransaction(
  expenseId: string,
  expenseData: Partial<ExpenseTransactionInput>
) {
  await runTransaction(db, async (transaction) => {
    const expenseRef = doc(db, "expenses", expenseId);
    const accountId = expenseData.accountId;

    if (accountId) {
      const accountRef = doc(db, "accounts", accountId);
      const accountSnap = await transaction.get(accountRef);
      if (accountSnap.exists()) {
        const accountData = accountSnap.data();
        const newBalance =
          getNumericBalance(accountData) + (expenseData.amount || 0);
        transaction.update(accountRef, {
          currentBalance: newBalance,
        });
      }
    }

    transaction.delete(expenseRef);
  });
}

/**
 * Records a custom income transaction and adds the amount to the account balance.
 */
export async function createIncomeTransaction(
  incomeData: IncomeTransactionInput,
  accountId: string
) {
  await runTransaction(db, async (transaction) => {
    const accountRef = doc(db, "accounts", accountId);
    const accountSnap = await transaction.get(accountRef);
    if (!accountSnap.exists()) {
      throw new Error("Account does not exist.");
    }
    const accountData = accountSnap.data();
    assertAccountActive(accountData, "record new income");
    const newBalance = getNumericBalance(accountData) + incomeData.amount;

    const incomesCollectionRef = collection(db, "incomes");
    const newIncomeRef = doc(incomesCollectionRef);

    transaction.set(newIncomeRef, {
      ...(incomeData as DocumentData),
      accountId,
      accountName: getAccountName(accountData),
    });

    transaction.update(accountRef, {
      currentBalance: newBalance,
    });
  });
}

/**
 * Updates an income transaction and adjusts account balances accordingly.
 */
export async function updateIncomeTransaction(
  incomeId: string,
  updatedIncomeData: Partial<IncomeTransactionInput> & { amount: number },
  oldIncomeData: Partial<IncomeTransactionInput>
) {
  await runTransaction(db, async (transaction) => {
    const incomeRef = doc(db, "incomes", incomeId);
    const oldAccountId = oldIncomeData.accountId;
    const newAccountId = updatedIncomeData.accountId;

    if (!newAccountId) {
      throw new Error("Please select an account.");
    }

    if (oldAccountId && oldAccountId === newAccountId) {
      const accountRef = doc(db, "accounts", newAccountId);
      const accountSnap = await transaction.get(accountRef);
      if (!accountSnap.exists()) {
        throw new Error("Account does not exist.");
      }
      const accountData = accountSnap.data();
      const difference = updatedIncomeData.amount - (oldIncomeData.amount || 0);
      const newBalance = getNumericBalance(accountData) + difference;

      transaction.update(incomeRef, {
        ...(updatedIncomeData as DocumentData),
        accountName: getAccountName(accountData),
      });
      transaction.update(accountRef, {
        currentBalance: newBalance,
      });
    } else {
      let oldAccountSnap: DocumentSnapshot<DocumentData> | null = null;
      if (oldAccountId) {
        oldAccountSnap = await transaction.get(doc(db, "accounts", oldAccountId));
      }

      const newAccountRef = doc(db, "accounts", newAccountId);
      const newAccountSnap = await transaction.get(newAccountRef);

      if (oldAccountId && oldAccountSnap && oldAccountSnap.exists()) {
        const oldAccountData = oldAccountSnap.data();
        const newOldBalance =
          getNumericBalance(oldAccountData) - (oldIncomeData.amount || 0);
        transaction.update(doc(db, "accounts", oldAccountId), {
          currentBalance: newOldBalance,
        });
      }

      if (!newAccountSnap.exists()) {
        throw new Error("New account does not exist.");
      }
      const newAccountData = newAccountSnap.data();
      assertAccountActive(newAccountData, "assign income");
      const newNewBalance =
        getNumericBalance(newAccountData) + updatedIncomeData.amount;

      transaction.update(incomeRef, {
        ...(updatedIncomeData as DocumentData),
        accountName: getAccountName(newAccountData),
      });
      transaction.update(newAccountRef, {
        currentBalance: newNewBalance,
      });
    }
  });
}

/**
 * Deletes an income transaction and subtracts its amount from the associated account balance.
 */
export async function deleteIncomeTransaction(
  incomeId: string,
  incomeData: Partial<IncomeTransactionInput>
) {
  await runTransaction(db, async (transaction) => {
    const incomeRef = doc(db, "incomes", incomeId);
    const accountId = incomeData.accountId;

    if (accountId) {
      const accountRef = doc(db, "accounts", accountId);
      const accountSnap = await transaction.get(accountRef);
      if (accountSnap.exists()) {
        const accountData = accountSnap.data();
        const newBalance =
          getNumericBalance(accountData) - (incomeData.amount || 0);
        transaction.update(accountRef, {
          currentBalance: newBalance,
        });
      }
    }

    transaction.delete(incomeRef);
  });
}

/**
 * Updates an account adjustment record and adjusts account balances accordingly.
 */
export async function updateAdjustmentTransaction(
  adjustmentId: string,
  updatedAdjData: AdjustmentUpdateInput,
  oldAdjData: AdjustmentReferenceData
) {
  await runTransaction(db, async (transaction) => {
    const adjRef = doc(db, "account_adjustments", adjustmentId);
    const oldAccountId = oldAdjData.accountId;
    const newAccountId = updatedAdjData.accountId;

    if (oldAccountId && oldAccountId === newAccountId) {
      const accountRef = doc(db, "accounts", newAccountId);
      const accountSnap = await transaction.get(accountRef);
      if (!accountSnap.exists()) {
        throw new Error("Account does not exist.");
      }
      const accountData = accountSnap.data();

      let balanceChange = 0;
      if (oldAdjData.type === "in") {
        balanceChange -= oldAdjData.amount || 0;
      } else {
        balanceChange += oldAdjData.amount || 0;
      }
      if (updatedAdjData.type === "in") {
        balanceChange += updatedAdjData.amount || 0;
      } else {
        balanceChange -= updatedAdjData.amount || 0;
      }

      const newBalance = getNumericBalance(accountData) + balanceChange;

      transaction.update(adjRef, {
        ...updatedAdjData,
        accountName: getAccountName(accountData),
      });
      transaction.update(accountRef, {
        currentBalance: newBalance,
      });
    } else {
      let oldAccountSnap: DocumentSnapshot<DocumentData> | null = null;
      if (oldAccountId) {
        oldAccountSnap = await transaction.get(doc(db, "accounts", oldAccountId));
      }

      const newAccountRef = doc(db, "accounts", newAccountId);
      const newAccountSnap = await transaction.get(newAccountRef);

      if (oldAccountId && oldAccountSnap && oldAccountSnap.exists()) {
        const oldAccountData = oldAccountSnap.data();
        let oldAccountNewBalance = getNumericBalance(oldAccountData);
        if (oldAdjData.type === "in") {
          oldAccountNewBalance -= oldAdjData.amount || 0;
        } else {
          oldAccountNewBalance += oldAdjData.amount || 0;
        }
        transaction.update(doc(db, "accounts", oldAccountId), {
          currentBalance: oldAccountNewBalance,
        });
      }

      if (!newAccountSnap.exists()) {
        throw new Error("New account does not exist.");
      }
      const newAccountData = newAccountSnap.data();
      assertAccountActive(newAccountData, "move an adjustment");
      let newAccountNewBalance = getNumericBalance(newAccountData);
      if (updatedAdjData.type === "in") {
        newAccountNewBalance += updatedAdjData.amount || 0;
      } else {
        newAccountNewBalance -= updatedAdjData.amount || 0;
      }

      transaction.update(adjRef, {
        ...updatedAdjData,
        accountName: getAccountName(newAccountData),
      });
      transaction.update(newAccountRef, {
        currentBalance: newAccountNewBalance,
      });
    }
  });
}

/**
 * Transfers funds from one account to another and logs the transaction as two adjustments.
 */
export async function transferAccountFunds(
  sourceAccountId: string,
  targetAccountId: string,
  amount: number,
  reason: string,
  createdBy: string,
  createdByEmail: string,
  transferFeeType: "none" | "percent" | "fixed" = "none",
  transferFeeRate: number = 0,
  transferFeeAmount: number = 0
) {
  if (sourceAccountId === targetAccountId) {
    throw new Error("Source and target accounts must be different.");
  }
  if (amount <= 0) {
    throw new Error("Transfer amount must be a positive number.");
  }
  if (transferFeeAmount < 0) {
    throw new Error("Transfer fee cannot be negative.");
  }

  const totalDeduction = amount + transferFeeAmount;

  await runTransaction(db, async (transaction) => {
    const sourceRef = doc(db, "accounts", sourceAccountId);
    const targetRef = doc(db, "accounts", targetAccountId);

    const sourceSnap = await transaction.get(sourceRef);
    const targetSnap = await transaction.get(targetRef);

    if (!sourceSnap.exists()) {
      throw new Error("Source account does not exist.");
    }
    if (!targetSnap.exists()) {
      throw new Error("Target account does not exist.");
    }

    const sourceData = sourceSnap.data();
    const targetData = targetSnap.data();
    assertAccountActive(sourceData, "transfer funds from");
    assertAccountActive(targetData, "transfer funds to");

    const sourceBalance = getNumericBalance(sourceData);
    const targetBalance = getNumericBalance(targetData);
    const sourceName = getAccountName(sourceData);
    const targetName = getAccountName(targetData);

    if (sourceBalance < totalDeduction) {
      throw new Error(
        `Insufficient funds in ${sourceName}. Available balance is Ks ${sourceBalance.toLocaleString()}. Required deduction (including fee) is Ks ${totalDeduction.toLocaleString()}.`
      );
    }

    const adjustmentsCollectionRef = collection(db, "account_adjustments");
    const sourceAdjRef = doc(adjustmentsCollectionRef);
    const targetAdjRef = doc(adjustmentsCollectionRef);
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split("T")[0];
    const transferGroupId = `tr_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

    transaction.update(sourceRef, {
      currentBalance: sourceBalance - totalDeduction,
    });
    transaction.update(targetRef, {
      currentBalance: targetBalance + amount,
    });

    const feeText =
      transferFeeAmount > 0
        ? ` (Fee: Ks ${transferFeeAmount.toLocaleString()})`
        : "";

    transaction.set(sourceAdjRef, {
      accountId: sourceAccountId,
      accountName: sourceName,
      type: "out",
      amount: totalDeduction,
      reason: `Transfer to ${targetName}: ${reason.trim()}${feeText}`,
      createdBy,
      createdByEmail,
      createdAt: nowIso,
      date: todayDate,
      transferGroupId,
      isTransfer: true,
      counterpartyAccountId: targetAccountId,
      counterpartyAccountName: targetName,
      transferFee: transferFeeAmount,
      transferFeeType,
      transferFeeRate,
      rawTransferAmount: amount,
    });

    transaction.set(targetAdjRef, {
      accountId: targetAccountId,
      accountName: targetName,
      type: "in",
      amount,
      reason: `Transfer from ${sourceName}: ${reason.trim()}${feeText}`,
      createdBy,
      createdByEmail,
      createdAt: nowIso,
      date: todayDate,
      transferGroupId,
      isTransfer: true,
      counterpartyAccountId: sourceAccountId,
      counterpartyAccountName: sourceName,
      transferFee: transferFeeAmount,
      transferFeeType,
      transferFeeRate,
      rawTransferAmount: amount,
    });
  });
}

/**
 * Deletes an account adjustment record and reverts its effect on the account balance.
 * If it is a transfer adjustment, it deletes both linked adjustments.
 */
export async function deleteAdjustmentTransaction(
  adjustmentId: string,
  adjData: AdjustmentReferenceData
) {
  let partnerAdjustments: Array<AdjustmentReferenceData & { id: string }> = [];
  if (adjData.isTransfer && adjData.transferGroupId) {
    const q = query(
      collection(db, "account_adjustments"),
      where("transferGroupId", "==", adjData.transferGroupId)
    );
    const snap = await getDocs(q);
    partnerAdjustments = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as AdjustmentReferenceData),
    }));
  } else {
    partnerAdjustments = [{ id: adjustmentId, ...adjData }];
  }

  await runTransaction(db, async (transaction) => {
    for (const adj of partnerAdjustments) {
      const adjRef = doc(db, "account_adjustments", adj.id);
      const accountId = adj.accountId;

      if (accountId) {
        const accountRef = doc(db, "accounts", accountId);
        const accountSnap = await transaction.get(accountRef);
        if (accountSnap.exists()) {
          const accountData = accountSnap.data();
          let newBalance = getNumericBalance(accountData);
          if (adj.type === "in") {
            newBalance -= adj.amount || 0;
          } else {
            newBalance += adj.amount || 0;
          }
          transaction.update(accountRef, {
            currentBalance: newBalance,
          });
        }
      }
      transaction.delete(adjRef);
    }
  });
}

/**
 * Updates an account's name and/or initial balance, adjusting current balance accordingly,
 * and records an adjustment log if the initial balance is edited.
 */
export async function updateAccountDetails(
  accountId: string,
  oldName: string,
  newName: string,
  oldInitialBalance: number,
  newInitialBalance: number,
  createdBy: string,
  createdByEmail: string
) {
  const normalizedNewName = newName.trim();
  if (!normalizedNewName) {
    throw new Error("Account name cannot be empty.");
  }

  if (normalizedNewName.toLowerCase() !== oldName.toLowerCase()) {
    const q = query(
      collection(db, "accounts"),
      where("name", "==", normalizedNewName)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      throw new Error(
        `Account with name "${normalizedNewName}" already exists.`
      );
    }
  }

  await runTransaction(db, async (transaction) => {
    const accountRef = doc(db, "accounts", accountId);
    const accountSnap = await transaction.get(accountRef);
    if (!accountSnap.exists()) {
      throw new Error("Account does not exist.");
    }
    const accountData = accountSnap.data();

    const initialBalanceDiff = newInitialBalance - oldInitialBalance;
    const newCurrentBalance =
      getNumericBalance(accountData) + initialBalanceDiff;

    transaction.update(accountRef, {
      name: normalizedNewName,
      initialBalance: newInitialBalance,
      currentBalance: newCurrentBalance,
    });

    if (initialBalanceDiff !== 0) {
      const adjustmentsCollectionRef = collection(db, "account_adjustments");
      const newAdjustmentRef = doc(adjustmentsCollectionRef);
      const nowIso = new Date().toISOString();
      transaction.set(newAdjustmentRef, {
        accountId,
        accountName: normalizedNewName,
        type: "initial_balance",
        amount: newInitialBalance,
        reason: `Initial balance updated from Ks ${oldInitialBalance.toLocaleString()} to Ks ${newInitialBalance.toLocaleString()}`,
        createdBy,
        createdByEmail,
        createdAt: nowIso,
        date: nowIso.split("T")[0],
      });
    }
  });

  if (normalizedNewName.toLowerCase() !== oldName.toLowerCase()) {
    await propagateAccountRename(accountId, oldName, normalizedNewName, false);
  }
}

export interface CloseAccountParams {
  accountId: string;
  mode: "transfer" | "freeze";
  targetAccountId?: string;
  transferFeeType?: "none" | "percent" | "fixed";
  transferFeeRate?: number;
  transferFeeAmount?: number;
  reason?: string;
  closedBy: string;
  closedByEmail: string;
}

/**
 * Atomically closes (archives) an account so no new money can move in or out.
 */
export async function closeAccountTransaction(params: CloseAccountParams) {
  const {
    accountId,
    mode,
    targetAccountId,
    transferFeeType = "none",
    transferFeeRate = 0,
    transferFeeAmount = 0,
    reason = "",
    closedBy,
    closedByEmail,
  } = params;

  const trimmedReason = reason.trim();

  await runTransaction(db, async (transaction) => {
    const sourceRef = doc(db, "accounts", accountId);
    const sourceSnap = await transaction.get(sourceRef);
    if (!sourceSnap.exists()) {
      throw new Error("Account does not exist.");
    }
    const sourceData = sourceSnap.data();
    const sourceName = getAccountName(sourceData);
    if (sourceData.status === "closed") {
      throw new Error(`Account "${sourceName}" is already closed.`);
    }

    const currentBalance = getNumericBalance(sourceData);
    if (currentBalance < 0) {
      throw new Error(
        `Cannot close "${sourceName}" with a negative balance (Ks ${currentBalance.toLocaleString()}). Settle or adjust it to Ks 0 or above first.`
      );
    }

    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split("T")[0];

    if (currentBalance > 0 && mode === "transfer") {
      if (!targetAccountId) {
        throw new Error("Please select an active destination account.");
      }
      if (targetAccountId === accountId) {
        throw new Error("Destination account must be different.");
      }
      if (transferFeeAmount < 0) {
        throw new Error("Transfer fee cannot be negative.");
      }
      if (transferFeeAmount > currentBalance) {
        throw new Error("Transfer fee cannot exceed the available balance.");
      }

      const targetRef = doc(db, "accounts", targetAccountId);
      const targetSnap = await transaction.get(targetRef);
      if (!targetSnap.exists()) {
        throw new Error("Destination account does not exist.");
      }
      const targetData = targetSnap.data();
      const targetName = getAccountName(targetData);
      assertAccountActive(targetData, "receive closing balance");

      const netTransferAmount = currentBalance - transferFeeAmount;
      const transferGroupId = `tr_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
      const adjustmentsRef = collection(db, "account_adjustments");
      const sourceAdjRef = doc(adjustmentsRef);
      const targetAdjRef = doc(adjustmentsRef);

      const feeText =
        transferFeeAmount > 0
          ? ` (Fee: Ks ${transferFeeAmount.toLocaleString()})`
          : "";
      const noteText = trimmedReason ? ` - ${trimmedReason}` : "";

      transaction.update(targetRef, {
        currentBalance: getNumericBalance(targetData) + netTransferAmount,
      });

      transaction.update(sourceRef, {
        currentBalance: 0,
        status: "closed",
        closedAt: nowIso,
        closedBy,
        closeReason: trimmedReason || `Balance transferred to ${targetName}`,
      });

      transaction.set(sourceAdjRef, {
        accountId,
        accountName: sourceName,
        type: "out",
        amount: currentBalance,
        reason: `Account closing transfer to ${targetName}${noteText}${feeText}`,
        createdBy: closedBy,
        createdByEmail: closedByEmail,
        createdAt: nowIso,
        date: todayDate,
        transferGroupId,
        isTransfer: true,
        counterpartyAccountId: targetAccountId,
        counterpartyAccountName: targetName,
        transferFee: transferFeeAmount,
        transferFeeType,
        transferFeeRate,
        rawTransferAmount: netTransferAmount,
      });

      transaction.set(targetAdjRef, {
        accountId: targetAccountId,
        accountName: targetName,
        type: "in",
        amount: netTransferAmount,
        reason: `Closing balance from ${sourceName}${noteText}${feeText}`,
        createdBy: closedBy,
        createdByEmail: closedByEmail,
        createdAt: nowIso,
        date: todayDate,
        transferGroupId,
        isTransfer: true,
        counterpartyAccountId: accountId,
        counterpartyAccountName: sourceName,
        transferFee: transferFeeAmount,
        transferFeeType,
        transferFeeRate,
        rawTransferAmount: netTransferAmount,
      });
      return;
    }

    transaction.update(sourceRef, {
      status: "closed",
      closedAt: nowIso,
      closedBy,
      closeReason:
        trimmedReason ||
        (currentBalance > 0 ? "Closed with balance frozen" : "Account closed"),
    });
  });
}

/**
 * Reopens a previously closed account so it can be used for transactions again.
 */
export async function reopenAccount(accountId: string) {
  await runTransaction(db, async (transaction) => {
    const accountRef = doc(db, "accounts", accountId);
    const accountSnap = await transaction.get(accountRef);
    if (!accountSnap.exists()) {
      throw new Error("Account does not exist.");
    }
    transaction.update(accountRef, {
      status: "active",
      closedAt: "",
      closedBy: "",
      closeReason: "",
    });
  });
}
