import assert from "node:assert/strict";
import test from "node:test";
import { calculatePerPersonBudget, formatCnyMinorUnits } from "../src/lib/budget";
import { validateTrip } from "../src/lib/tripForm";
import { readTrips, readStrings } from "../src/lib/savedData";
import { fixtureTrip } from "../src/fixtures";

test("a CNY budget is split in integer fen without exceeding the total", () => {
  assert.equal(calculatePerPersonBudget(300000, 2), 150000);
  assert.equal(calculatePerPersonBudget(100, 3), 33);
  assert.equal(calculatePerPersonBudget(0, 1), 0);
  assert.throws(() => calculatePerPersonBudget(-1, 2));
  assert.throws(() => calculatePerPersonBudget(100, 0));
  assert.throws(() => formatCnyMinorUnits(0.5));
});

const valid = { title: "  京都  ", days: "3", people: "2", total: "3000.01" };
test("trip form accepts zero and exact decimal yuan without float rounding", () => {
  assert.deepEqual(validateTrip(valid), { errors: {}, amount: 300001 });
  for (const [total, amount] of [["0", 0], ["0.29", 29], ["123.4", 12340], ["90071992547409.91", Number.MAX_SAFE_INTEGER]] as const) {
    assert.deepEqual(validateTrip({ ...valid, total }), { errors: {}, amount });
  }
});

test("trip form identifies each invalid field and rejects out-of-bounds values", () => {
  for (const [key, values] of Object.entries({
    title: ["  ", "x".repeat(101)], days: ["", "0", "1.1", "15", "1e1"],
    people: ["0", "-2", "1001", "0.1"], total: ["", "-1", "0.001", "1e9", "90071992547409.92"],
  })) {
    for (const value of values) {
      assert.deepEqual(Object.keys(validateTrip({ ...valid, [key]: value }).errors), [key], `${key} ${value}`);
    }
  }
});

test("corrupt local data cannot hide valid trips or crash the desktop", () => {
  const trip = fixtureTrip({ title: "周末", destinationId: "dest_kyoto", durationDays: 3, memberCount: 2, budgetTotalMinor: 0, poiIds: [] }, "local_ok");
  assert.deepEqual(readTrips({}), []);
  assert.deepEqual(readTrips([null, {}, trip, { ...trip, id: "local_bad", currency: "bad-code" },
    { ...trip, id: "local_wrong", items: [null] }, { ...trip, id: "local_budget", localBudget: { expenses: [null] } }]), [trip]);
  assert.deepEqual(readStrings(["京都", null, 12, "京都", "大阪"]), ["京都", "大阪"]);
  assert.deepEqual(readStrings({}), []);
});
