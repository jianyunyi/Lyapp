import assert from "node:assert/strict";
import test from "node:test";
import { loadDestination } from "./api";

test("loads a destination and maps source metadata for operations", async () => {
  let requestedUrl = "";
  const detail = await loadDestination("dest_kyoto", async (input) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify({
      destination: {
        id: "dest_kyoto", name: "京都", country_name: "日本",
        budget_range: { currency: "CNY", min_minor: 180000, max_minor: 420000, is_estimate: true },
        recommendation_reason: "春季适配", source_meta: { source_type: "fixture", captured_at: "2026-12-20T00:00:00Z", freshness_status: "unknown" },
      },
      pois: [{ id: "poi_1", destination_id: "dest_kyoto", name: "清水寺", category: "景点", coordinates: { lat: 34.99, lng: 135.78 }, source_meta: { source_type: "fixture", captured_at: "2026-12-20T00:00:00Z", freshness_status: "unknown" } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  }, "http://localhost:8080");

  assert.equal(requestedUrl, "http://localhost:8080/api/v1/destinations/dest_kyoto");
  assert.equal(detail.destination.name, "京都");
  assert.equal(detail.destination.sourceMeta.freshnessStatus, "unknown");
  assert.equal(detail.pois[0]?.destinationId, "dest_kyoto");
});

test("includes trace id when a destination request fails", async () => {
  await assert.rejects(
    loadDestination("missing", async () => new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "目的地不存在" } }), { status: 404, headers: { "X-Trace-Id": "trace-test" } }), "http://localhost:8080"),
    /目的地不存在.*trace-test/,
  );
});
