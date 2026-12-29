import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  matchesAnyField,
  matchesExpenseSearch,
  matchesIncomeSearch,
  matchesProductSearch,
  matchesSaleSearch,
  normalizeSearchQuery,
  paginateItems,
} from "../lib/search-utils.ts";

describe("Search Utilities", () => {
  it("normalizes whitespace and casing", () => {
    assert.equal(normalizeSearchQuery("  Aung   Batch  4 "), "aung batch 4");
    assert.equal(normalizeSearchQuery(""), "");
  });

  it("performs multi-token case-insensitive matching across fields", () => {
    assert.equal(matchesAnyField("", ["Hello"]), true);
    assert.equal(matchesAnyField("aung batch", ["Aung Aung", "Batch 4"]), true);
    assert.equal(matchesAnyField("aung batch 5", ["Aung Aung", "Batch 4"]), false);
    assert.equal(matchesAnyField("45000", ["Item", 45000, null, undefined]), true);
  });

  it("matches sales across customer, email, channel, service, products, note, and date", () => {
    const sale = {
      customerSocialName: "Su Su",
      customerEmail: "susu@example.com",
      customerChannel: "telegram",
      transactionName: "INV-042",
      transactionMethod: "Moe's Account",
      serviceName: "A-Z Fullstack Batch 4",
      serviceType: "Zoom Class",
      products: [{ name: "Docker Guide" }, { name: "Python Book" }],
      note: "installment reminder",
      date: "2026-12-15",
    };

    assert.equal(matchesSaleSearch(sale, "su telegram"), true);
    assert.equal(matchesSaleSearch(sale, "susu@example.com"), true);
    assert.equal(matchesSaleSearch(sale, "docker"), true);
    assert.equal(matchesSaleSearch(sale, "fullstack reminder"), true);
    assert.equal(matchesSaleSearch(sale, "2026-12-15"), true);
    assert.equal(matchesSaleSearch(sale, "moe's account"), true);
    assert.equal(matchesSaleSearch(sale, "nonexistent"), false);
  });

  it("matches expenses across title, note, account, type, and date", () => {
    const exp = {
      title: "Office Internet",
      note: "Fiber monthly bill",
      accountName: "Kpay",
      expenseType: "business",
      date: "2026-11-20",
    };

    assert.equal(matchesExpenseSearch(exp, "internet kpay"), true);
    assert.equal(matchesExpenseSearch(exp, "fiber business"), true);
    assert.equal(matchesExpenseSearch(exp, "2026-11"), true);
    assert.equal(matchesExpenseSearch(exp, "personal"), false);
  });

  it("matches income across title, note, account, type, and date", () => {
    const inc = {
      title: "Consulting Fee",
      note: "API architecture review",
      accountName: "Moe's Account",
      incomeType: "business",
      date: "2026-12-05",
    };

    assert.equal(matchesIncomeSearch(inc, "consulting moe"), true);
    assert.equal(matchesIncomeSearch(inc, "architecture business"), true);
    assert.equal(matchesIncomeSearch(inc, "2026-12"), true);
    assert.equal(matchesIncomeSearch(inc, "personal"), false);
  });

  it("matches products across name, category, and price", () => {
    const product = { name: "Python Starter", category: "Books", price: 30000 };
    assert.equal(matchesProductSearch(product, "python books"), true);
    assert.equal(matchesProductSearch(product, "30000"), true);
    assert.equal(matchesProductSearch(product, "video"), false);
  });

  it("paginates items safely and clamps out-of-range pages", () => {
    const data = [1, 2, 3, 4, 5, 6, 7];

    const page1 = paginateItems(data, 1, 3);
    assert.deepEqual(page1.pageItems, [1, 2, 3]);
    assert.equal(page1.totalCount, 7);
    assert.equal(page1.hasMore, true);
    assert.equal(page1.safePage, 1);

    const clamped = paginateItems(data, 99, 3);
    assert.deepEqual(clamped.pageItems, [7]);
    assert.equal(clamped.hasMore, false);
    assert.equal(clamped.safePage, 3);

    const empty = paginateItems([], 2, 10);
    assert.deepEqual(empty.pageItems, []);
    assert.equal(empty.safePage, 1);
    assert.equal(empty.hasMore, false);
  });
});
