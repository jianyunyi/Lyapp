import type { DestinationSummary, PoiSummary, Trip, TripItem } from "@travelverse/contracts";
import type { CreateTripInput } from "./tripFlow";

const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8080";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const traceId = response.headers.get("x-trace-id");
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const message = body?.error?.message ?? `请求失败（${response.status}）`;
    throw new Error(traceId ? `${message} · ${traceId}` : message);
  }
  return response.json() as Promise<T>;
}

interface SourceMetaWire {
  source_type: DestinationSummary["sourceMeta"]["sourceType"];
  source_url?: string;
  captured_at: string;
  freshness_status: DestinationSummary["sourceMeta"]["freshnessStatus"];
  is_estimate?: boolean;
}
interface BudgetRangeWire { currency: string; min_minor: number; max_minor: number; is_estimate: boolean }
interface DestinationWire {
  id: string; name: string; country_name: string; budget_range?: BudgetRangeWire;
  recommendation_reason?: string; source_meta: SourceMetaWire;
}
interface PoiWire {
  id: string; destination_id: string; name: string; category: string;
  coordinates: { lat: number; lng: number }; source_meta: SourceMetaWire;
}
interface TripItemWire {
  id: string; day_index: number; poi_id: string; planned_start?: string;
  planned_end?: string; transport_mode?: string; note?: string;
}
interface TripWire {
  id: string; title: string; destination_id: string; version: number; member_count: number; currency: string;
  budget_total_minor: number; items: TripItemWire[]; created_at: string; updated_at: string;
}
export interface DestinationDetail { destination: DestinationSummary; pois: PoiSummary[] }
export interface TripDetail extends Trip {}

function mapSource(source: SourceMetaWire): DestinationSummary["sourceMeta"] {
  return { sourceType: source.source_type, sourceUrl: source.source_url, capturedAt: source.captured_at, freshnessStatus: source.freshness_status, isEstimate: source.is_estimate };
}
function mapDestination(value: DestinationWire): DestinationSummary {
  return {
    id: value.id, name: value.name, countryName: value.country_name,
    budgetRange: value.budget_range ? { currency: value.budget_range.currency, minMinor: value.budget_range.min_minor, maxMinor: value.budget_range.max_minor, isEstimate: value.budget_range.is_estimate } : undefined,
    recommendationReason: value.recommendation_reason, sourceMeta: mapSource(value.source_meta),
  };
}
function mapPoi(value: PoiWire): PoiSummary {
  return { id: value.id, destinationId: value.destination_id, name: value.name, category: value.category, coordinates: value.coordinates, sourceMeta: mapSource(value.source_meta) };
}
function mapTripItem(value: TripItemWire): TripItem {
  return { id: value.id, dayIndex: value.day_index, poiId: value.poi_id, plannedStart: value.planned_start, plannedEnd: value.planned_end, transportMode: value.transport_mode, note: value.note };
}
function mapTrip(value: TripWire): TripDetail {
  return { id: value.id, title: value.title, destinationId: value.destination_id, version: value.version, memberCount: value.member_count, currency: value.currency, budgetTotalMinor: value.budget_total_minor, items: value.items.map(mapTripItem), createdAt: value.created_at, updatedAt: value.updated_at };
}

export const api = {
  searchDestinations: async (query: string) => {
    const result = await request<{ items: DestinationWire[] }>(`/api/v1/destinations?query=${encodeURIComponent(query)}`);
    return { items: result.items.map(mapDestination) };
  },
  getDestination: async (id: string) => {
    const result = await request<{ destination: DestinationWire; pois: PoiWire[] }>(`/api/v1/destinations/${encodeURIComponent(id)}`);
    return { destination: mapDestination(result.destination), pois: result.pois.map(mapPoi) };
  },
  createTrip: async (input: CreateTripInput) =>
    mapTrip(await request<TripWire>("/api/v1/trips", { method: "POST", body: JSON.stringify(input) })),
  getTrip: async (id: string) => mapTrip(await request<TripWire>(`/api/v1/trips/${encodeURIComponent(id)}`)),
  addTripItem: (tripId: string, version: number, input: { day_index: number; poi_id: string }) =>
    request<TripWire>(`/api/v1/trips/${encodeURIComponent(tripId)}/items`, {
      method: "POST",
      headers: { "If-Match": String(version) },
      body: JSON.stringify(input),
    }).then(mapTrip),
};

export interface MapConfig {
  provider: string;
  styleUrl: string;
  attribution: string;
  searchProvider: string;
}

export interface PlaceSearchResult {
  items: PoiSummary[];
  provider: string;
  attribution: string;
}

const mapFallback: MapConfig = {
  provider: "openfreemap",
  styleUrl: "https://tiles.openfreemap.org/styles/liberty",
  attribution: "OpenFreeMap © OpenMapTiles · Data from OpenStreetMap",
  searchProvider: "geoapify",
};

export const mapApi = {
  async getConfig(): Promise<MapConfig> {
    try {
      const wire = await request<{ provider: string; style_url: string; attribution: string; search_provider: string }>("/api/v1/config/map");
      return { provider: wire.provider, styleUrl: wire.style_url, attribution: wire.attribution, searchProvider: wire.search_provider };
    } catch {
      return mapFallback;
    }
  },
  async searchPlaces(query: string): Promise<PlaceSearchResult | null> {
    if (query.trim().length < 2) return null;
    try {
      const wire = await request<{ items: PoiWire[]; provider: string; attribution: string }>(`/api/v1/places/search?query=${encodeURIComponent(query)}`);
      return { items: wire.items.map(mapPoi), provider: wire.provider, attribution: wire.attribution };
    } catch {
      // Provider outage or missing key: callers fall back to local destinations.
      return null;
    }
  },
};

export const mapFallbackConfig = mapFallback;