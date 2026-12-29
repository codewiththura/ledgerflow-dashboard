import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_DATE_FORMAT,
  formatDisplayDate,
  formatDisplayDateTime,
  isValidDateFormat,
} from "../lib/date-format.ts";

describe("Date Format Utilities", () => {
  it("validates supported date format options", () => {
    assert.equal(isValidDateFormat(DEFAULT_DATE_FORMAT), true);
    assert.equal(isValidDateFormat("DD/MM/YYYY"), true);
    assert.equal(isValidDateFormat("MM/DD/YYYY"), true);
    assert.equal(isValidDateFormat("DD MMM YYYY"), true);
    assert.equal(isValidDateFormat("MMM DD, YYYY"), true);
    assert.equal(isValidDateFormat("INVALID"), false);
    assert.equal(isValidDateFormat(null), false);
  });

  it("formats YYYY-MM-DD strings across all supported formats without UTC shift", () => {
    const iso = "2026-12-29";
    assert.equal(formatDisplayDate(iso, "YYYY-MM-DD"), "2026-12-29");
    assert.equal(formatDisplayDate(iso, "DD/MM/YYYY"), "29/12/2026");
    assert.equal(formatDisplayDate(iso, "MM/DD/YYYY"), "12/29/2026");
    assert.equal(formatDisplayDate(iso, "DD MMM YYYY"), "29 Dec 2026");
    assert.equal(formatDisplayDate(iso, "MMM DD, YYYY"), "Dec 29, 2026");
  });

  it("formats Date instances and ISO timestamps including time", () => {
    const dateObj = new Date(2026, 0, 5, 14, 30);
    assert.equal(formatDisplayDate(dateObj, "DD MMM YYYY"), "05 Jan 2026");
    const dt = formatDisplayDateTime(dateObj, "DD/MM/YYYY");
    assert.match(dt, /^05\/01\/2026, /);
  });

  it("handles empty or invalid values safely", () => {
    assert.equal(formatDisplayDate(""), "—");
    assert.equal(formatDisplayDate(null), "—");
    assert.equal(formatDisplayDateTime(undefined), "—");
  });
});
