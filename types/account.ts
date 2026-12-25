export type AdjustmentType = "in" | "out" | "initial_balance";
export type TransferFeeType = "none" | "percent" | "fixed";

export interface Account {
  id: string;
  name: string;
  initialBalance: number;
  currentBalance: number;
  createdBy: string;
  createdAt: string;
}

export interface AccountAdjustment {
  id: string;
  accountId: string;
  accountName: string;
  type: AdjustmentType;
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
  transferFeeType?: TransferFeeType;
  transferFeeRate?: number;
  rawTransferAmount?: number;
}
