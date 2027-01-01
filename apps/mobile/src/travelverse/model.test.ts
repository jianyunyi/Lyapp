import assert from "node:assert/strict";
import test from "node:test";
import { collectionCount, collect, collectionCards } from "./collection";
import { features, matchesDestination, nextFeature } from "./discovery";
import { saveIdea, buildTravelIdea, createTripForm, decodeCatalogFavorites, decodeTravelState, emptyTravelState, pickNextPlace, setCatalogFavorite, updateBudget } from "./model";

test("keeps the two budget controls within their range", () => {
  assert.deepEqual(updateBudget([5000, 10000], "min", 10700), [9500, 10000]);
  assert.deepEqual(updateBudget([5000, 10000], "max", 300), [5000, 5500]);
  assert.deepEqual(updateBudget([5000, 10000], "max", 19800), [5000, 20000]);
});

test("validates dates and only presents a price where a supported sample exists", () => {
  const valid = { origin: "北京", destination: "东京", departure: "2026-01-01", returnDate: "2026-01-07", budget: [5000, 10000] as const };
  assert.equal(buildTravelIdea(valid).idea?.duration, 7);
  assert.equal(buildTravelIdea(valid).idea?.samplePrice, 6980);
  assert.equal(buildTravelIdea({ ...valid, destination: "巴黎" }).idea?.samplePrice, undefined);
  assert.equal(buildTravelIdea({ ...valid, budget: [5000, 6000] }).idea?.samplePrice, undefined);
  assert.ok(buildTravelIdea({ ...valid, departure: "2026-02-30" }).error);
  assert.ok(buildTravelIdea({ ...valid, returnDate: "2025-12-31" }).error);
  assert.ok(buildTravelIdea({ ...valid, destination: "北京 " }).error);
});

test("uses the local calendar for default ranges across a year boundary", () => {
  const now = new Date(2026, 11, 29, 23, 30);
  const week = createTripForm("上海", "东京", 7, now);
  assert.equal(week.departure, "2026-12-29");
  assert.equal(week.returnDate, "2027-01-04");
  assert.equal(buildTravelIdea(week).idea?.duration, 7);
  const detail = createTripForm("北京", "巴黎", 3, now);
  assert.equal(detail.returnDate, "2026-12-31");
  assert.equal(buildTravelIdea(detail).idea?.duration, 3);
});

test("draws a different discovery when a result is already shown", () => {
  const ids = ["kyoto", "fuji", "santorini"] as const;
  assert.equal(pickNextPlace(ids, "kyoto", 0), "fuji");
  assert.equal(pickNextPlace(ids, "kyoto", 0.9), "santorini");
  assert.equal(pickNextPlace(ids.slice(0, 1), "kyoto", 0), "kyoto");
});

test("featured destinations wrap in both directions and match their displayed names offline", () => {
  const last = features.length - 1;
  assert.equal(nextFeature(0, -1), last);
  assert.equal(nextFeature(last, 1), 0);
  for (const item of features) {
    assert.ok(matchesDestination(`${item.region} · ${item.title.toLowerCase()}`, item.id, []));
  }
  assert.ok(matchesDestination("KYOTO 清水寺", "dest_kyoto", ["清水寺"]));
  assert.ok(matchesDestination("河口湖、山梨县", "fuji", ["河口湖"]));
  assert.equal(matchesDestination("京都 山梨县", "kyoto", ["京都"]), false);
});

test("loads supported preferences and rejects malformed saved trips", () => {
  assert.deepEqual(decodeTravelState(JSON.stringify(emptyTravelState)), emptyTravelState);
  assert.throws(() => decodeTravelState(JSON.stringify({ ...emptyTravelState, favorites: ["invalid"] })), /收藏/);
  assert.throws(() => decodeTravelState(JSON.stringify({ ...emptyTravelState, savedTrips: [{}] })), /行程/);
});

test("keeps directory favorites unique across explicit saves, reloads and removals", () => {
  const kyoto = { id: "dest_kyoto", name: "京都", countryName: "日本" };
  const taipei = { id: "dest_taipei", name: "台北", countryName: "中国台湾" };
  const saved = setCatalogFavorite([taipei, kyoto], kyoto, true);
  assert.deepEqual(saved, [kyoto, taipei]);
  assert.deepEqual(decodeCatalogFavorites(JSON.stringify([...saved, kyoto])), saved);
  assert.deepEqual(setCatalogFavorite(saved, kyoto, false), [taipei]);
  assert.deepEqual(setCatalogFavorite([taipei], kyoto, false), [taipei]);
  assert.throws(() => decodeCatalogFavorites('[{"id":"dest_kyoto"}]'), /目录收藏/);
});

test('collection counts each card once, including the three initial landmarks', () => {
  let ids: string[] = [];
  assert.equal(collectionCount(ids), 3);
  for (const id of ['paris', 'rome', 'tokyo', 'fuji', 'fuji', 'matcha']) ids = collect(ids, id);
  assert.equal(collectionCount(ids), 5);
  assert.equal(collectionCount(collectionCards.map(card => card.id)), collectionCards.length);
});

test('the six-day Tokyo example respects departure city and budget', () => {
  const form = createTripForm();
  assert.equal(buildTravelIdea(form).idea?.duration, 6);
  assert.equal(buildTravelIdea(form).idea?.samplePrice, 6980);
  assert.equal(buildTravelIdea({...form, origin: '成都'}).idea?.samplePrice, undefined);
  assert.equal(buildTravelIdea({...form, budget: [2000, 4000]}).idea?.samplePrice, undefined);
});

test('saving the same plan replaces it, editing dates does not duplicate it', () => {
  const initial = buildTravelIdea(createTripForm()).idea!;
  const updated = buildTravelIdea({...initial, budget: [4000,8000]}).idea!;
  const changed = buildTravelIdea(createTripForm('成都','京都',3)).idea!;
  assert.deepEqual(saveIdea([initial],updated),[updated]);
  assert.deepEqual(saveIdea([initial],changed),[changed,initial]);
  assert.deepEqual(saveIdea([initial],changed,initial),[changed]);
  assert.deepEqual(decodeTravelState(JSON.stringify({...emptyTravelState,city:'成都',savedTrips:[changed]})).city,'成都');
});
