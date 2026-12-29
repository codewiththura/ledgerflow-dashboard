import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatLocalISODate,
  isDateFilterActive,
  resolveDateRange,
} from "../lib/date-filter-utils.ts";

describe("Date Filter Utilities", () => {
  const refNow = new Date(2026, 11, 29); // Dec 29, 2026

  it("formats local dates as YYYY-MM-DD", () => {
    assert.equal(formatLocalISODate(new Date(2026, 0, 5)), "2026-01-05");
    assert.equal(formatLocalISODate(refNow), "2026-12-29");
  });

  it("returns null for all-time and empty custom filters", () => {
    assert.equal(
      resolveDateRange({ preset: "all", startDate: "", endDate: "" }, refNow),
      null
    );
    assert.equal(
      resolveDateRange({ preset: "custom", startDate: "", endDate: "" }, refNow),
      null
    );
    assert.equal(
      isDateFilterActive({ preset: "all", startDate: "", endDate: "" }),
      false
    );
  });

  it("resolves today, 7d, and 30d presets accurately", () => {
    assert.deepEqual(
      resolveDateRange({ preset: "today", startDate: "", endDate: "" }, refNow),
      { start: "2026-12-29", end: "2026-12-29" }
    );
    assert.deepEqual(
      resolveDateRange({ preset: "7d", startDate: "", endDate: "" }, refNow),
      { start: "2026-12-23", end: "2026-12-29" }
    );
    assert.deepEqual(
      resolveDateRange({ preset: "30d", startDate: "", endDate: "" }, refNow),
      { start: "2026-11-30", end: "2026-12-29" }
    );
  });

  it("resolves this_month, last_month, and this_year accurately", () => {
    assert.deepEqual(
      resolveDateRange(
        { preset: "this_month", startDate: "", endDate: "" },
        refNow
      ),
      { start: "2026-12-01", end: "2026-12-31" }
    );
    assert.deepEqual(
      resolveDateRange(
        { preset: "last_month", startDate: "", endDate: "" },
        refNow
      ),
      { start: "2026-11-01", end: "2026-11-30" }
    );
    assert.deepEqual(
      resolveDateRange(
        { preset: "this_year", startDate: "", endDate: "" },
        refNow
      ),
      { start: "2026-01-01", end: "2026-12-31" }
    );
  });

  it("handles year rollover on January last_month preset", () => {
    const jan = new Date(2027, 0, 10);
    assert.deepEqual(
      resolveDateRange({ preset: "last_month", startDate: "", endDate: "" }, jan),
      { start: "2026-12-01", end: "2026-12-31" }
    );
  });

  it("supports full and open-ended custom date ranges", () => {
    assert.deepEqual(
      resolveDateRange(
        { preset: "custom", startDate: "2026-10-01", endDate: "2026-10-15" },
        refNow
      ),
      { start: "2026-10-01", end: "2026-10-15" }
    );
    assert.deepEqual(
      resolveDateRange(
        { preset: "custom", startDate: "2026-10-01", endDate: "" },
        refNow
      ),
      { start: "2026-10-01", end: "" }
    );
    assert.equal(
      isDateFilterActive({
        preset: "custom",
        startDate: "",
        endDate: "2026-12-01",
      }),
      true
    );
  });
});
