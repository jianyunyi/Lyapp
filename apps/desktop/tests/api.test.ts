import assert from "node:assert/strict";
import test from "node:test";
import { createTrip, getDestination, replaceExpenses, replaceTripRoute, RequestError, searchDestinations, setFavoritePOI } from "../src/api/client";

const meta = { source_type: "fixture", captured_at: "2026-12-20T00:00:00Z", freshness_status: "unknown" };
const destination = { id: "dest_kyoto", name: "京都", country_name: "日本", recommendation_reason: "步行游览", source_meta: meta };
const trip = { id: "trip_1", title: "周末", destination_id: destination.id, duration_days: 3, member_count: 2,
  budget_total_minor: 10000, currency: "CNY" as const, initial_poi_ids: [], version: 3, items: [] };

function native(invoke: (name: string, args: any) => Promise<unknown>) {
  Object.assign(globalThis, { window: { __TAURI_INTERNALS__: { invoke } } });
}

test("one discovery journey retains its trace across native search, detail and save", async () => {
  const calls: any[] = [];
  native(async (command, args) => {
    assert.equal(command, "api_request");
    calls.push(args);
    return { status: 200, body: args.method === "POST" ? trip : args.path.includes("?") ? { items: [destination] } :
      { destination, pois: [{ id: "poi_1", name: "清水寺", destination_id: destination.id, source_meta: meta }] } };
  });
  const trace = crypto.randomUUID();
  const [city] = await searchDestinations("京都 & Japan", trace);
  assert.equal(city.recommendationReason, "步行游览");
  assert.equal(city.sourceMeta.sourceType, "fixture");
  assert.equal(calls[0].path, `/api/v1/destinations?query=${encodeURIComponent("京都 & Japan")}`);
  const detail = await getDestination(city.id, trace);
  assert.equal(detail.pois[0].destinationId, destination.id);
  assert.equal((await createTrip(trip, trace)).durationDays, 3);
  assert.deepEqual(calls.map(call => call.headers?.["X-Trace-Id"]), [trace, trace, trace]);
});

test("native PUTs preserve optimistic versions and server errors", async () => {
  const calls: any[] = [];
  native(async (_, args) => {
    calls.push(args);
    return args.path.endsWith("/budget")
      ? { status: 409, body: { error: { message: "费用版本过期" } } }
      : { status: 200, body: trip };
  });
  const saved = await createTrip(trip);
  await replaceTripRoute(saved, []);
  await assert.rejects(replaceExpenses(saved.id, 7, []), (e: unknown) => e instanceof RequestError && e.status === 409 && e.message === "费用版本过期");
  await setFavoritePOI("poi_1", true);
  assert.equal(calls[1].headers["If-Match"], "3");
  assert.equal(calls[2].headers["If-Match"], "7");
  assert.deepEqual(calls[3].body, { saved: true });
  assert.equal(calls[3].method, "PUT");
});
