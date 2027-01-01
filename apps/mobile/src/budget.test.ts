import assert from "node:assert/strict";
import test from "node:test";
import { parseExpenseAmount, summarizeExpenses } from "@travelverse/contracts";

test("parses decimal expense amounts into bounded integer minor units", () => {
  assert.equal(parseExpenseAmount(" 0.29 "), 29);
  assert.equal(parseExpenseAmount("18.5"), 1850);
  assert.equal(parseExpenseAmount("10000000000"), 1_000_000_000_000);
  for (const invalid of ["", "0", "-10", "1e3", "12.345", "10000000000.01", "1,000"]) {
    assert.equal(parseExpenseAmount(invalid), null, invalid);
  }
});

test("sums estimates, actual expenses and categories and shows a negative remainder", () => {
  const result = summarizeExpenses([
    { title: "车票", category: "transport", amount_minor: 111, is_estimate: true },
    { title: "地铁", category: "transport", amount_minor: 123, is_estimate: false },
    { title: "住宿", category: "lodging", amount_minor: 456, is_estimate: false },
  ], 500);
  assert.equal(result.estimated, 111);
  assert.equal(result.actual, 579);
  assert.equal(result.total, 690);
  assert.equal(result.remaining, -190);
  assert.equal(result.byCategory.get("transport"), 234);
  assert.equal(result.byCategory.get("lodging"), 456);
});
