import type { DestinationSummary, PoiSummary } from "@travelverse/contracts";

const baseUrl = typeof import.meta.env === "undefined" ? "" : (import.meta.env.VITE_API_URL ?? "");

interface SourceMetaWire {
  source_type: DestinationSummary["sourceMeta"]["sourceType"];
  source_url?: string;
  provider_attribution?: string;
  captured_at: string;
  freshness_status: DestinationSummary["sourceMeta"]["freshnessStatus"];
  is_estimate?: boolean;
}
interface DestinationWire {
  id: string;
  name: string;
  country_name: string;
  budget_range?: { currency: string; min_minor: number; max_minor: number; is_estimate: boolean };
  recommendation_reason?: string;
  source_meta: SourceMetaWire;
}
interface PoiWire {
  id: string;
  destination_id: string;
  name: string;
  category: string;
  coordinates: { lat: number; lng: number };
  source_meta: SourceMetaWire;
}

export interface DestinationDetail {
  destination: DestinationSummary;
  pois: PoiSummary[];
}

function mapSource(value: SourceMetaWire): DestinationSummary["sourceMeta"] {
  return {
    sourceType: value.source_type,
    sourceUrl: value.source_url,
    providerAttribution: value.provider_attribution,
    capturedAt: value.captured_at,
    freshnessStatus: value.freshness_status,
    isEstimate: value.is_estimate,
  };
}

function mapDestination(value: DestinationWire): DestinationSummary {
  return {
    id: value.id,
    name: value.name,
    countryName: value.country_name,
    budgetRange: value.budget_range ? {
      currency: value.budget_range.currency,
      minMinor: value.budget_range.min_minor,
      maxMinor: value.budget_range.max_minor,
      isEstimate: value.budget_range.is_estimate,
    } : undefined,
    recommendationReason: value.recommendation_reason,
    sourceMeta: mapSource(value.source_meta),
  };
}

function mapPoi(value: PoiWire): PoiSummary {
  return {
    id: value.id,
    destinationId: value.destination_id,
    name: value.name,
    category: value.category,
    coordinates: value.coordinates,
    sourceMeta: mapSource(value.source_meta),
  };
}

async function request<T>(url: string, fetcher: typeof fetch): Promise<T> {
  const response = await fetcher(url);
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const message = payload?.error?.message ?? `请求失败（${response.status}）`;
    const traceId = response.headers.get("x-trace-id");
    throw new Error(traceId ? `${message} · ${traceId}` : message);
  }
  return response.json() as Promise<T>;
}

export async function loadDestination(id: string, fetcher: typeof fetch = fetch, apiBase = baseUrl): Promise<DestinationDetail> {
  const payload = await request<{ destination: DestinationWire; pois: PoiWire[] }>(
    `${apiBase}/api/v1/destinations/${encodeURIComponent(id)}`,
    fetcher,
  );
  return { destination: mapDestination(payload.destination), pois: payload.pois.map(mapPoi) };
}

export async function searchDestinations(query: string, fetcher: typeof fetch = fetch, apiBase = baseUrl): Promise<DestinationSummary[]> {
  const payload = await request<{ items: DestinationWire[] }>(
    `${apiBase}/api/v1/destinations?query=${encodeURIComponent(query)}`,
    fetcher,
  );
  return payload.items.map(mapDestination);
}
