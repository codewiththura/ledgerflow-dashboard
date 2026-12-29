import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatFirestoreError } from "../lib/firestore-error.ts";

describe("Firestore Error Formatter Utility", () => {
  it("reports offline state clearly when browser is offline", () => {
    const res = formatFirestoreError(new Error("getDocs timeout"), "sales", false);
    assert.equal(res.title, "You're offline");
    assert.equal(res.isRetryable, true);
    assert.match(res.message, /sales/);
  });

  it("formats timeout and deadline-exceeded errors as retryable", () => {
    const timeoutRes = formatFirestoreError(new Error("getDocs timeout"), "sales", true);
    assert.equal(timeoutRes.title, "Request timed out");
    assert.equal(timeoutRes.isRetryable, true);

    const deadlineRes = formatFirestoreError(
      { code: "deadline-exceeded", message: "Deadline exceeded" },
      "expenses",
      true
    );
    assert.equal(deadlineRes.title, "Request timed out");
    assert.equal(deadlineRes.isRetryable, true);
  });

  it("formats unavailable and network errors cleanly", () => {
    const res = formatFirestoreError({ code: "unavailable" }, "products", true);
    assert.equal(res.title, "Connection unavailable");
    assert.equal(res.isRetryable, true);
  });

  it("marks permission-denied, unauthenticated, and missing-index errors as non-retryable", () => {
    const perm = formatFirestoreError({ code: "permission-denied" }, "accounts", true);
    assert.equal(perm.title, "Access denied");
    assert.equal(perm.isRetryable, false);

    const auth = formatFirestoreError({ code: "unauthenticated" }, "sales", true);
    assert.equal(auth.title, "Session expired");
    assert.equal(auth.isRetryable, false);

    const index = formatFirestoreError({ code: "failed-precondition" }, "sales", true);
    assert.equal(index.title, "Database setup required");
    assert.equal(index.isRetryable, false);
  });

  it("falls back cleanly for unknown errors", () => {
    const res = formatFirestoreError(new Error("Custom boom"), "users", true);
    assert.equal(res.title, "Failed to load users");
    assert.equal(res.message, "Custom boom");
    assert.equal(res.isRetryable, true);

    const emptyRes = formatFirestoreError(null, "users", true);
    assert.equal(emptyRes.title, "Failed to load users");
    assert.equal(emptyRes.isRetryable, true);
  });
});
