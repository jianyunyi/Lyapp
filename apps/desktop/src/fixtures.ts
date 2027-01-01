import type { DestinationSummary, PoiSummary, Trip } from "@travelverse/contracts";
const capturedAt = "2026-12-20T00:00:00Z";
const sourceMeta = { sourceType: "fixture" as const, capturedAt, freshnessStatus: "unknown" as const, isEstimate: true };
export const destinations: DestinationSummary[] = [
 { id: "dest_kyoto", name: "京都", countryName: "日本", budgetRange: { currency: "CNY", minMinor: 180000, maxMinor: 420000, isEstimate: true }, recommendationReason: "春季适配，步行与公共交通覆盖较好", sourceMeta },
 { id: "dest_taipei", name: "台北", countryName: "中国台湾", budgetRange: { currency: "CNY", minMinor: 120000, maxMinor: 300000, isEstimate: true }, recommendationReason: "适合用夜市、茶馆和城市漫步串起周末", sourceMeta },
 { id: "dest_chiang_mai", name: "清迈", countryName: "泰国", budgetRange: { currency: "CNY", minMinor: 150000, maxMinor: 360000, isEstimate: true }, recommendationReason: "节奏舒缓，古城与自然体验距离适中", sourceMeta },
];
export const pois: PoiSummary[] = [
 { id: "poi_kyoto_001", destinationId: "dest_kyoto", name: "清水寺", category: "寺庙", coordinates: { lat: 34.9949, lng: 135.785 }, sourceMeta },
 { id: "poi_kyoto_002", destinationId: "dest_kyoto", name: "祇园白川", category: "街区", coordinates: { lat: 35.0037, lng: 135.775 }, sourceMeta },
 { id: "poi_taipei_001", destinationId: "dest_taipei", name: "大稻埕", category: "街区", coordinates: { lat: 25.0554, lng: 121.508 }, sourceMeta },
 { id: "poi_taipei_002", destinationId: "dest_taipei", name: "台北101", category: "地标", coordinates: { lat: 25.0339, lng: 121.5645 }, sourceMeta },
 { id: "poi_chiang_mai_001", destinationId: "dest_chiang_mai", name: "契迪龙寺", category: "寺庙", coordinates: { lat: 18.7877, lng: 98.9868 }, sourceMeta },
 { id: "poi_chiang_mai_002", destinationId: "dest_chiang_mai", name: "宁曼路", category: "街区", coordinates: { lat: 18.7994, lng: 98.967 }, sourceMeta },
];
export function fixtureTrip(input: { title: string; destinationId: string; durationDays: number; memberCount: number; budgetTotalMinor: number; poiIds: string[] }, id = "demo_1"): Trip {
 const now = new Date().toISOString();
 return { id, title: input.title, destinationId: input.destinationId, durationDays: input.durationDays, version: 1, memberCount: input.memberCount, currency: "CNY", budgetTotalMinor: input.budgetTotalMinor, items: input.poiIds.map((poiId, index) => ({ id: id + "_" + index, poiId, dayIndex: 1 })), createdAt: now, updatedAt: now };
}
