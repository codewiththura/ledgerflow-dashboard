import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatCurrency,
  formatDateLabel,
  formatSignedCurrency,
  getErrorMessage,
  sortByDateDescThenCreatedAtDesc,
} from "../lib/format.ts";

describe("Format Utilities", () => {
  it("formats currency and signed currency values", () => {
    assert.equal(formatCurrency(1500), "Ks 1,500");
    assert.equal(formatSignedCurrency(1500), "+Ks 1,500");
    assert.equal(formatSignedCurrency(-1500), "-Ks 1,500");
  });

  it("formats ISO date labels safely", () => {
    assert.equal(formatDateLabel("2026-10-05"), "Oct 5");
    assert.equal(formatDateLabel("invalid"), "invalid");
    assert.equal(formatDateLabel(""), "");
  });

  it("extracts readable messages from unknown errors", () => {
    assert.equal(getErrorMessage(new Error("Boom"), "Fallback"), "Boom");
    assert.equal(getErrorMessage({ message: "Obj err" }, "Fallback"), "Obj err");
    assert.equal(getErrorMessage(null, "Fallback"), "Fallback");
  });

  it("sorts records by date descending then createdAt descending", () => {
    const sorted = sortByDateDescThenCreatedAtDesc([
      { id: "1", date: "2026-10-01", createdAt: "2026-10-01T08:00:00Z" },
      { id: "2", date: "2026-10-02", createdAt: "2026-10-02T08:00:00Z" },
      { id: "3", date: "2026-10-01", createdAt: "2026-10-01T10:00:00Z" },
    ]);
    assert.deepEqual(
      sorted.map((s) => s.id),
      ["2", "3", "1"]
    );
  });
});
