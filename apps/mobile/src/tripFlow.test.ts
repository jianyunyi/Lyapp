import assert from "node:assert/strict";
import test from "node:test";
import { createTripWithPois } from "./tripFlow";
import type { Trip } from "@travelverse/contracts";

function trip(version: number, items: Trip["items"] = []): Trip {
  return {
    id: "trip_001",
    title: "京都周末",
    version,
    memberCount: 1,
    currency: "CNY",
    budgetTotalMinor: 300000,
    items,
    createdAt: "2026-12-20T00:00:00Z",
    updatedAt: "2026-12-20T00:00:00Z",
  };
}

test("creates a trip with all selected POIs in one atomic request", async () => {
  let captured: { title: string; destination_id: string; member_count: number; currency: string; budget_total_minor: number; initial_poi_ids: string[] } | undefined;
  const result = await createTripWithPois(
    {
      createTrip: async (input) => { captured = input; return trip(1); },
    },
    { title: "京都周末", destination_id: "dest_kyoto", member_count: 1, currency: "CNY", budget_total_minor: 300000 },
    ["poi_1", "poi_2"],
  );

  assert.deepEqual(captured?.initial_poi_ids, ["poi_1", "poi_2"]);
  assert.equal(result.id, "trip_001");
});

test("rejects an empty selection before creating a trip", async () => {
  let createCalls = 0;
  await assert.rejects(
    createTripWithPois({ createTrip: async () => { createCalls += 1; return trip(1); } },
      { title: "京都周末", destination_id: "dest_kyoto", member_count: 1, currency: "CNY", budget_total_minor: 300000 }, []),
    /至少选择一个地点/,
  );
  assert.equal(createCalls, 0);
});

