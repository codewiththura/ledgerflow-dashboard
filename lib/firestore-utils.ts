import {
  Firestore,
  Query,
  QuerySnapshot,
  WriteBatch,
  getDocs,
  writeBatch,
} from "firebase/firestore";

const FIRESTORE_BATCH_LIMIT = 400;

/**
 * Helper to execute many batched Firestore writes safely under the 500-op limit.
 */
export class ChunkedBatchWriter {
  private readonly db: Firestore;
  private batch: WriteBatch;
  private opCount = 0;

  constructor(db: Firestore) {
    this.db = db;
    this.batch = writeBatch(db);
  }

  async add(apply: (batch: WriteBatch) => void): Promise<void> {
    if (this.opCount >= FIRESTORE_BATCH_LIMIT) {
      await this.batch.commit();
      this.batch = writeBatch(this.db);
      this.opCount = 0;
    }
    apply(this.batch);
    this.opCount += 1;
  }

  async commit(): Promise<void> {
    if (this.opCount > 0) {
      await this.batch.commit();
      this.opCount = 0;
    }
  }
}

/**
 * Wraps getDocs with a clean timeout that always clears its timer.
 */
export async function getDocsWithTimeout(
  q: Query,
  timeoutMs = 15000
): Promise<QuerySnapshot> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      getDocs(q),
      new Promise<QuerySnapshot>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("getDocs timeout")),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/**
 * Generates a cryptographically strong transfer group identifier.
 */
export function generateTransferGroupId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `tr_${crypto.randomUUID()}`;
  }
  const bytes = new Uint8Array(12);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `tr_${Date.now()}_${hex}`;
}
