import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateSaleTotals,
  computeSaleAccountDeltas,
  getInitialDiscountSelection,
  getInstallmentSummary,
  mergeProductItems,
  prepareAndValidateProductItems,
  syncInstallments,
} from "../lib/sales-utils.ts";

describe("Sales Utilities", () => {
  const discounts = [
    { id: "d1", name: "Bundle", value: 9000 },
    { id: "d2", name: "VIP", value: 20000 },
  ];

  it("calculates product sale totals with predefined discount", () => {
    const result = calculateSaleTotals({
      saleType: "product",
      servicePrice: "",
      saleItems: [
        { productId: "p1", price: "10000", quantity: "2" },
        { productId: "p2", price: "5000", quantity: "1" },
      ],
      discountType: "d1",
      discountAmount: "0",
      predefinedDiscounts: discounts,
    });
    assert.equal(result.subtotal, 25000);
    assert.equal(result.discountVal, 9000);
    assert.equal(result.discountName, "Bundle");
    assert.equal(result.total, 16000);
  });

  it("clamps total at zero when discount exceeds subtotal", () => {
    const result = calculateSaleTotals({
      saleType: "service",
      servicePrice: "5000",
      saleItems: [],
      discountType: "Custom",
      discountAmount: "8000",
      predefinedDiscounts: discounts,
    });
    assert.equal(result.total, 0);
  });

  it("syncs installments with remainder on final payment and preserves existing state", () => {
    const insts = syncInstallments(100000, "3", "", [
      { id: "1", amount: 0, status: "Paid", accountId: "acc1" },
    ]);
    assert.equal(insts.length, 3);
    assert.equal(insts[0].amount, 33333);
    assert.equal(insts[0].status, "Paid");
    assert.equal(insts[1].amount, 33333);
    assert.equal(insts[2].amount, 33334);
    assert.equal(insts[0].amount + insts[1].amount + insts[2].amount, 100000);
  });

  it("merges duplicate product items by productId", () => {
    const merged = mergeProductItems([
      { productId: "p1", name: "Item A", price: 100, quantity: 2 },
      { productId: "p2", name: "Item B", price: 200, quantity: 1 },
      { productId: "p1", name: "Item A", price: 100, quantity: 3 },
    ]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].quantity, 5);
  });

  it("validates and merges product form rows", () => {
    const catalog = [{ id: "p1", name: "Item A", price: 100 }];
    const ok = prepareAndValidateProductItems(
      [
        { productId: "p1", price: "100", quantity: "2" },
        { productId: "p1", price: "120", quantity: "1" },
      ],
      catalog
    );
    assert.equal(ok.error, null);
    assert.equal(ok.items[0].quantity, 3);
    assert.equal(ok.items[0].price, 120);

    const missing = prepareAndValidateProductItems(
      [{ productId: "", price: "100", quantity: "1" }],
      catalog
    );
    assert.ok(missing.error);
  });

  it("summarizes installment statuses correctly", () => {
    assert.equal(
      getInstallmentSummary([
        { id: "1", amount: 50, status: "Paid" },
        { id: "2", amount: 50, status: "Paid" },
      ]).status,
      "paid"
    );
    assert.equal(
      getInstallmentSummary([
        { id: "1", amount: 50, status: "Paid" },
        { id: "2", amount: 50, status: "Pending" },
      ]).status,
      "partial"
    );
    assert.equal(
      getInstallmentSummary([{ id: "1", amount: 50, status: "Pending" }])
        .status,
      "unpaid"
    );
  });

  it("maps historical discounts back to selector options", () => {
    assert.deepEqual(
      getInitialDiscountSelection({ discountAmount: 0 }, discounts),
      { discountType: "None", discountAmount: "0" }
    );
    assert.deepEqual(
      getInitialDiscountSelection(
        { discountAmount: 9000, discountName: "Bundle" },
        discounts
      ),
      { discountType: "d1", discountAmount: "9000" }
    );
    assert.deepEqual(
      getInitialDiscountSelection(
        { discountAmount: 5000, discountName: "Old Promo" },
        discounts
      ),
      { discountType: "Custom", discountAmount: "5000" }
    );
  });

  it("computes account deltas for product and service sales", () => {
    const deltas = computeSaleAccountDeltas(
      {
        saleType: "service",
        installments: [
          { id: "1", amount: 500, status: "Paid", accountId: "a1" },
          { id: "2", amount: 500, status: "Pending", accountId: "a1" },
          { id: "3", amount: 300, status: "Paid", accountId: "a2" },
        ],
      },
      1
    );
    assert.deepEqual(deltas, { a1: 500, a2: 300 });
  });
});
