import assert from "node:assert/strict";
import test from "node:test";
import { createTripWithPois, parseTripInputs } from "./tripFlow";
import { mapStyleFor } from "./mapStyle";
import { capturedDate, freshnessLabel, hasMapCoordinates, moveRouteStop, moveRouteStopToDay, routeDraft, routeInput, sourceLabel, sourceLink, type Trip } from "@travelverse/contracts";

function trip(version: number, items: Trip["items"] = []): Trip {
  return {
    id: "trip_001",
    title: "京都周末",
    destinationId: "dest_kyoto",
    durationDays: 3,
    version,
    memberCount: 1,
    currency: "CNY",
    budgetTotalMinor: 300000,
    items,
    createdAt: "2026-12-20T00:00:00Z",
    updatedAt: "2026-12-20T00:00:00Z",
  };
}

test("displays attribution without accepting invalid data or unsafe source URLs", () => {
  assert.equal(sourceLabel({ sourceType: "provider", freshnessStatus: "unknown", capturedAt: "", providerAttribution: "Geoapify" }), "Geoapify");
  assert.equal(freshnessLabel("stale"), "需要复核");
  assert.equal(capturedDate("2026-12-20T12:00:00Z"), "2026-12-20");
  assert.equal(capturedDate("0001-01-01T00:00:00Z"), undefined);
  assert.equal(sourceLink("javascript:alert(1)"), undefined);
  assert.equal(sourceLink("https://example.org/source"), "https://example.org/source");
  assert.equal(hasMapCoordinates({ lat: 0, lng: 12 }), true);
  assert.equal(hasMapCoordinates({ lat: 0, lng: 0 }), false);
  assert.equal(hasMapCoordinates({ lat: 91, lng: 12 }), false);
});

test("native maps resolve Geoapify tiles against the API origin and retain the keyless fallback", () => {
  const origin = "http://10.0.2.2:8080";
  const style = mapStyleFor({
    provider: "geoapify", tile_url: "/api/v1/map/tiles/{z}/{x}/{y}.png", search_provider: "off", attribution: "Powered by Geoapify",
  }, origin);
  assert.equal(typeof style, "object");
  if (typeof style === "string") return;
  assert.equal(style.version, 8);
  assert.equal(style.layers[0].type, "raster");
  const source = style.sources.geoapify;
  assert.equal(source.type, "raster");
  if (source.type !== "raster") return;
  assert.deepEqual(source.tiles, [origin + "/api/v1/map/tiles/{z}/{x}/{y}.png"]);
  assert.equal(source.tileSize, 256);
  assert.equal(source.maxzoom, 20);
  assert.match(source.attribution ?? "", /Geoapify.*OpenMapTiles.*OpenStreetMap/);
  assert.equal(mapStyleFor({
    provider: "openfreemap", style_url: "https://tiles.openfreemap.org/styles/liberty", search_provider: "off", attribution: "OpenFreeMap",
  }, origin), "https://tiles.openfreemap.org/styles/liberty");
});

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

test("creates an empty route when no POIs are selected", async () => {
  const blank = await createTripWithPois(
    { createTrip: async (input) => { assert.deepEqual(input.initial_poi_ids, []); return trip(1); } },
    { title: "京都周末", destination_id: "dest_kyoto", member_count: 1, currency: "CNY", budget_total_minor: 300000 }, [],
  );
  assert.deepEqual(blank.items, []);
});

test("validates trip duration, party size, and exact budget minor units", () => {
  assert.deepEqual(parseTripInputs("14", "3", "100.29"), { duration_days: 14, member_count: 3, budget_total_minor: 10029 });
  assert.equal(parseTripInputs("1", "1", "0").budget_total_minor, 0);
  assert.throws(() => parseTripInputs("15", "3", "100"), /1 至 14/);
  assert.throws(() => parseTripInputs("3", "2.5", "100"), /正整数/);
  for (const budget of ["", "-1", "1.999", "1e3", "90071992547410"]) {
    assert.throws(() => parseTripInputs("3", "3", budget), /预算/);
  }
});

test("reorders stops within their day and moves stops to the end of another day", () => {
  const source = routeDraft([
    { id: "one", dayIndex: 1, poiId: "a", note: "预约" },
    { id: "two", dayIndex: 2, poiId: "b" },
    { id: "three", dayIndex: 1, poiId: "c" },
  ]);
  assert.equal(moveRouteStop(source, "two", 1), source);
  const reordered = moveRouteStop(source, "three", -1);
  assert.deepEqual(reordered.map((stop) => stop.key), ["three", "two", "one"]);
  const moved = moveRouteStopToDay(reordered, "one", 2);
  assert.deepEqual(routeInput(moved), [
    { id: "three", day_index: 1, poi_id: "c" },
    { id: "two", day_index: 2, poi_id: "b" },
    { id: "one", day_index: 2, poi_id: "a" },
  ]);
  assert.equal(moved[2].item.note, "预约");
  assert.equal(source[0].item.dayIndex, 1);
});

