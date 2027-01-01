import assert from "node:assert/strict";
import test from "node:test";
import { decodeLocalData, defaultPlan, initialData, moveStop, placeStop, totals } from "./plan";

test("reorders stops only within the same day", () => {
  const reordered = moveStop(defaultPlan, "temple", 1);
  assert.deepEqual(reordered.stops.map(stop => stop.id), ["canal", "temple"]);
  const split = placeStop(reordered, "canal", 29);
  assert.deepEqual(split.stops, [{ id: "temple", day: 28 }, { id: "canal", day: 29 }]);
  assert.equal(moveStop(split, "temple", 1), split);
  assert.equal(defaultPlan.stops[0].id, "temple");
});

test("calculates remaining and over-budget sample amounts", () => {
  assert.deepEqual(totals(defaultPlan), { planned: 2250, percent: 75, remaining: 750 });
  assert.deepEqual(totals({ ...defaultPlan, budget: 2000 }), { planned: 2250, percent: 113, remaining: -250 });
});

test("decodes saved drafts and rejects invalid persisted data", () => {
  const draft = placeStop(defaultPlan, "temple", 30);
  const data = { draft, saved: defaultPlan, favorites: ["dali"] };
  assert.deepEqual(decodeLocalData(JSON.stringify(data)), data);
  assert.throws(() => decodeLocalData(JSON.stringify({ ...initialData, draft: { ...draft, budget: 0 } })), /Invalid plan/);
  assert.throws(() => decodeLocalData(JSON.stringify({ ...initialData, draft: { ...draft, stops: [draft.stops[0], draft.stops[0]] } })), /Duplicate stop/);
});
