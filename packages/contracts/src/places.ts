import type { PoiSummary, SourceMeta } from "./index";

export type MapConfigWire = { attribution: string; search_provider: "geoapify" | "off" } & (
  | { provider: "geoapify"; tile_url: string }
  | { provider: "openfreemap"; style_url: string }
);

// Both renderers accept HTML credits. Keep the links static, outside provider data.
export const geoapifyMapCredits = [
  'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a>',
  '<a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a>',
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>',
].join(" · ");

const sources: Record<SourceMeta["sourceType"], string> = {
  official: "官方来源",
  provider: "地点供应商",
  user_submitted: "用户提交",
  estimated: "估算",
  fixture: "样本数据",
};

export function sourceLabel(source: SourceMeta) {
  return source.providerAttribution || sources[source.sourceType] || "来源未知";
}

export function freshnessLabel(status: SourceMeta["freshnessStatus"]) {
  if (status === "fresh") return "近期核验";
  if (status === "stale") return "需要复核";
  return "时效未知";
}

export function capturedDate(value: string) {
  if (!value || value.startsWith("0001-01-01")) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString().slice(0, 10);
}

export function sourceLink(value?: string) {
  try {
    const url = new URL(value ?? "");
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    return undefined;
  }
}

export function hasMapCoordinates({ lat, lng }: PoiSummary["coordinates"]) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0);
}

export function isPlaceQuery(value: string) {
  return [...value.trim()].length >= 2;
}

export function placeMapUrl({ lat, lng }: PoiSummary["coordinates"]) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
