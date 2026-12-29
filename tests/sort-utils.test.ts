import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  cycleSortState,
  formatSortLabel,
  sortRecords,
  type SortState,
} from "../lib/sort-utils.ts";

interface MockRecord {
  id: string;
  date: string;
  amount: number;
  createdAt: string;
}

const SAMPLE_RECORDS: MockRecord[] = [
  { id: "a", date: "2026-03-05", amount: 5000, createdAt: "2026-03-05T08:00:00Z" },
  { id: "b", date: "2026-03-01", amount: 25000, createdAt: "2026-03-01T10:00:00Z" },
  { id: "c", date: "2026-03-05", amount: 15000, createdAt: "2026-03-05T12:00:00Z" },
  { id: "d", date: "2026-02-28", amount: 5000, createdAt: "2026-02-28T09:00:00Z" },
];

describe("Sort Utilities", () => {
  it("cycles sort state through asc -> desc -> null (clear)", () => {
    const s1 = cycleSortState(null, "date");
    assert.deepEqual(s1, { field: "date", direction: "asc" });

    const s2 = cycleSortState(s1, "date");
    assert.deepEqual(s2, { field: "date", direction: "desc" });

    const s3 = cycleSortState(s2, "date");
    assert.equal(s3, null);

    // Switching field starts at ascending
    const switched = cycleSortState(s1, "amount");
    assert.deepEqual(switched, { field: "amount", direction: "asc" });
  });

  it("sorts by default (newest date then newest createdAt) when sort is null", () => {
    const sorted = sortRecords(
      SAMPLE_RECORDS,
      null,
      (r) => r.date,
      (r) => r.amount,
      (r) => r.createdAt
    );
    assert.deepEqual(
      sorted.map((r) => r.id),
      ["c", "a", "b", "d"]
    );
    // Does not mutate input
    assert.equal(SAMPLE_RECORDS[0].id, "a");
  });

  it("sorts by date ascending and descending across records", () => {
    const asc = sortRecords(
      SAMPLE_RECORDS,
      { field: "date", direction: "asc" },
      (r) => r.date,
      (r) => r.amount,
      (r) => r.createdAt
    );
    assert.deepEqual(
      asc.map((r) => r.id),
      ["d", "b", "a", "c"]
    );

    const desc = sortRecords(
      SAMPLE_RECORDS,
      { field: "date", direction: "desc" },
      (r) => r.date,
      (r) => r.amount,
      (r) => r.createdAt
    );
    assert.deepEqual(
      desc.map((r) => r.id),
      ["c", "a", "b", "d"]
    );
  });

  it("sorts by amount ascending and descending with deterministic date tie-breaker", () => {
    const asc: SortState = { field: "amount", direction: "asc" };
    const sortedAsc = sortRecords(
      SAMPLE_RECORDS,
      asc,
      (r) => r.date,
      (r) => r.amount,
      (r) => r.createdAt
    );
    // Ties at 5000 broken by newest date first ("a" before "d")
    assert.deepEqual(
      sortedAsc.map((r) => r.id),
      ["a", "d", "c", "b"]
    );

    const desc: SortState = { field: "amount", direction: "desc" };
    const sortedDesc = sortRecords(
      SAMPLE_RECORDS,
      desc,
      (r) => r.date,
      (r) => r.amount,
      (r) => r.createdAt
    );
    assert.deepEqual(
      sortedDesc.map((r) => r.id),
      ["b", "c", "a", "d"]
    );
  });

  it("formats readable sort labels for toolbar chips", () => {
    assert.equal(
      formatSortLabel({ field: "date", direction: "asc" }),
      "Date (Old → New)"
    );
    assert.equal(
      formatSortLabel({ field: "date", direction: "desc" }),
      "Date (New → Old)"
    );
    assert.equal(
      formatSortLabel({ field: "amount", direction: "asc" }, "Total"),
      "Total (Low → High)"
    );
    assert.equal(
      formatSortLabel({ field: "amount", direction: "desc" }, "Amount"),
      "Amount (High → Low)"
    );
  });
});
