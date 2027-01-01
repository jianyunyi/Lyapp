import type { DestinationSummary, Expense, MapConfigWire, PlaceSearchResult, PoiSummary, RouteStopInput, Trip, TripBudget, TripItem } from "@travelverse/contracts";
import { mapStyleFor } from "./mapStyle";
import type { CreateTripInput } from "./tripFlow";
import { Platform } from "react-native";

const baseUrl = (process.env.EXPO_PUBLIC_API_URL?.trim() || (Platform.OS === "android" ? "http://10.0.2.2:8080" : "http://localhost:8080")).replace(/\/+$/, "");

export class ApiRequestError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      credentials: "include",
      ...init,
      signal: controller.signal,
      headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    });
    const traceId = response.headers.get("x-trace-id");
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const message = body?.error?.message ?? `请求失败（${response.status}）`;
      throw new ApiRequestError(traceId ? `${message} · ${traceId}` : message, response.status);
    }
    return await response.json() as T;
  } catch (cause) {
    if (controller.signal.aborted) throw new ApiRequestError("连接旅行服务超时，请重试", 0);
    if (cause instanceof ApiRequestError) throw cause;
    throw new ApiRequestError("无法连接旅行服务，请检查网络后重试", 0);
  } finally {
    clearTimeout(timeout);
  }
}

interface SourceMetaWire {
  source_type: DestinationSummary["sourceMeta"]["sourceType"];
  source_url?: string;
  provider_attribution?: string;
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
  id: string; destination_id: string; name: string; address?: string; category: string;
  coordinates: { lat: number; lng: number }; source_meta: SourceMetaWire;
}
interface TripItemWire {
  id: string; day_index: number; poi_id: string; planned_start?: string;
  planned_end?: string; transport_mode?: string; note?: string;
}
interface TripWire {
  id: string; title: string; destination_id: string; duration_days: number; version: number; member_count: number; currency: string;
  budget_total_minor: number; items: TripItemWire[]; created_at: string; updated_at: string;
}
export interface DestinationDetail { destination: DestinationSummary; pois: PoiSummary[] }
export interface TripDetail extends Trip {}

function mapSource(source: SourceMetaWire): DestinationSummary["sourceMeta"] {
  return { sourceType: source.source_type, sourceUrl: source.source_url, capturedAt: source.captured_at, freshnessStatus: source.freshness_status, isEstimate: source.is_estimate, providerAttribution: source.provider_attribution };
}
function mapDestination(value: DestinationWire): DestinationSummary {
  return {
    id: value.id, name: value.name, countryName: value.country_name,
    budgetRange: value.budget_range ? { currency: value.budget_range.currency, minMinor: value.budget_range.min_minor, maxMinor: value.budget_range.max_minor, isEstimate: value.budget_range.is_estimate } : undefined,
    recommendationReason: value.recommendation_reason, sourceMeta: mapSource(value.source_meta),
  };
}
function mapPoi(value: PoiWire): PoiSummary {
  return { id: value.id, destinationId: value.destination_id, name: value.name, address: value.address, category: value.category, coordinates: value.coordinates, sourceMeta: mapSource(value.source_meta) };
}
function mapTripItem(value: TripItemWire): TripItem {
  return { id: value.id, dayIndex: value.day_index, poiId: value.poi_id, plannedStart: value.planned_start, plannedEnd: value.planned_end, transportMode: value.transport_mode, note: value.note };
}
function mapTrip(value: TripWire): TripDetail {
  return { id: value.id, title: value.title, destinationId: value.destination_id, durationDays: value.duration_days, version: value.version, memberCount: value.member_count, currency: value.currency, budgetTotalMinor: value.budget_total_minor, items: value.items.map(mapTripItem), createdAt: value.created_at, updatedAt: value.updated_at };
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
  listFavoritePOIs: async () => (await request<{ items: PoiWire[] }>("/api/v1/favorites/pois")).items.map(mapPoi),
  setFavoritePOI: (id: string, saved: boolean) =>
    request<{ saved: boolean }>(`/api/v1/favorites/pois/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify({ saved }) }),
  createTrip: async (input: CreateTripInput) =>
    mapTrip(await request<TripWire>("/api/v1/trips", { method: "POST", body: JSON.stringify(input) })),
  getTrip: async (id: string) => mapTrip(await request<TripWire>(`/api/v1/trips/${encodeURIComponent(id)}`)),
  listTrips: async () => (await request<{ items: TripWire[] }>("/api/v1/trips")).items.map(mapTrip),
  getBudget: (id: string) => request<TripBudget>(`/api/v1/trips/${encodeURIComponent(id)}/budget`),
  replaceExpenses: (id: string, version: number, expenses: Expense[]) =>
    request<TripBudget>(`/api/v1/trips/${encodeURIComponent(id)}/budget`, {
      method: "PUT", headers: { "If-Match": String(version) }, body: JSON.stringify({ expenses }),
    }),
  replaceTripRoute: (trip: Trip, items: RouteStopInput[]) =>
    request<TripWire>(`/api/v1/trips/${encodeURIComponent(trip.id)}/route`, {
      method: "PUT",
      headers: { "If-Match": String(trip.version) },
      body: JSON.stringify({ items }),
    }).then(mapTrip),
  addTripItem: (tripId: string, version: number, input: { day_index: number; poi_id: string }) =>
    request<TripWire>(`/api/v1/trips/${encodeURIComponent(tripId)}/items`, {
      method: "POST",
      headers: { "If-Match": String(version) },
      body: JSON.stringify(input),
    }).then(mapTrip),
};

export interface MapConfig {
  provider: string;
  mapStyle: ReturnType<typeof mapStyleFor>;
  attribution: string;
  searchProvider: string;
}

const mapFallback: MapConfig = {
  provider: "openfreemap",
  mapStyle: "https://tiles.openfreemap.org/styles/liberty",
  attribution: "OpenFreeMap © OpenMapTiles · Data from OpenStreetMap",
  searchProvider: "off",
};

export const mapApi = {
  async getConfig(): Promise<MapConfig> {
    try {
      const wire = await request<MapConfigWire>("/api/v1/config/map");
      return { provider: wire.provider, mapStyle: mapStyleFor(wire, baseUrl), attribution: wire.attribution, searchProvider: wire.search_provider };
    } catch {
      return mapFallback;
    }
  },
  async searchPlaces(query: string): Promise<PlaceSearchResult> {
    const wire = await request<{ items: PoiWire[]; provider: string; attribution: string }>(`/api/v1/places/search?query=${encodeURIComponent(query.trim())}`);
    return { items: wire.items.map(mapPoi), provider: wire.provider, attribution: wire.attribution };
  },
  async nearby(destinationId: string, lat: number, lng: number): Promise<PlaceSearchResult> {
    const query = new URLSearchParams({ destination_id: destinationId, lat: String(lat), lng: String(lng), radius: "3000" });
    const wire = await request<{ items: PoiWire[]; provider: string; attribution: string }>(`/api/v1/places/nearby?${query}`);
    return { items: wire.items.map(mapPoi), provider: wire.provider, attribution: wire.attribution };
  },
};
