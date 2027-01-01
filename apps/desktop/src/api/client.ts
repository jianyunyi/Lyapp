import { invoke } from "@tauri-apps/api/core";
import type { DestinationSummary, Expense, MapConfigWire, PlaceSearchResult, PoiSummary, RouteStopInput, Trip, TripBudget } from "@travelverse/contracts";
type ApiResponse<T> = { status: number; body: T | { error?: { message?: string } } };
interface SourceMetaWire { source_type: DestinationSummary["sourceMeta"]["sourceType"]; source_url?: string; provider_attribution?: string; captured_at: string; freshness_status: DestinationSummary["sourceMeta"]["freshnessStatus"]; is_estimate?: boolean }
interface BudgetRangeWire { currency: string; min_minor: number; max_minor: number; is_estimate: boolean }
interface DestinationWire { id: string; name: string; country_name: string; budget_range?: BudgetRangeWire; recommendation_reason?: string; source_meta: SourceMetaWire }
interface PoiWire { id: string; destination_id: string; name: string; address?: string; category: string; coordinates: { lat: number; lng: number }; source_meta: SourceMetaWire }
interface TripItemWire { id: string; day_index: number; poi_id: string; planned_start?: string; planned_end?: string; transport_mode?: string; note?: string }
interface TripWire { id: string; title: string; destination_id: string; duration_days: number; version: number; member_count: number; currency: string; budget_total_minor: number; items: TripItemWire[]; created_at: string; updated_at: string }
export interface DestinationDetail { destination: DestinationSummary; pois: PoiSummary[] }
export interface CreateTripInput { title: string; destination_id: string; duration_days: number; member_count: number; currency: "CNY"; budget_total_minor: number; initial_poi_ids: string[] }
export const isNativeDesktop = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
export const serviceUnavailable = "travelverse:service-unavailable";

export class RequestError extends Error {
 constructor(message: string, public readonly status: number) { super(message); }
}

async function request<T>(method: "GET" | "POST" | "PUT", path: string, body?: unknown, additionalHeaders?: Record<string, string>, timeout = 5000): Promise<T> {
 const result = isNativeDesktop()
  ? await invoke<ApiResponse<T>>("api_request", { method, path, body: body ?? null, ...(additionalHeaders ? { headers: additionalHeaders } : {}) }).catch(() => {
     window.dispatchEvent(new Event(serviceUnavailable));
     throw new RequestError("本地旅行服务未连接，请重新启动服务", 0);
    })
  : await fetch(`${import.meta.env.VITE_TRAVELVERSE_API_URL || ""}${path}`, {
     method,
     headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...additionalHeaders },
     body: body === undefined ? undefined : JSON.stringify(body),
     signal: AbortSignal.timeout(timeout),
    }).then(async (response): Promise<ApiResponse<T>> => ({ status: response.status, body: await response.json().catch(() => null) }));
 if (result.status < 200 || result.status >= 300 || !result.body) { const message = (result.body as {error?:{message?:string}})?.error?.message; throw new RequestError(message || "旅行服务暂不可用", result.status); }
 return result.body as T;
}
function sourceMeta(value: SourceMetaWire): DestinationSummary["sourceMeta"] { return { sourceType:value.source_type, sourceUrl:value.source_url, capturedAt:value.captured_at, freshnessStatus:value.freshness_status, isEstimate:value.is_estimate, providerAttribution:value.provider_attribution }; }
function mapDestination(value: DestinationWire): DestinationSummary { return { id:value.id, name:value.name, countryName:value.country_name, budgetRange:value.budget_range ? { currency:value.budget_range.currency, minMinor:value.budget_range.min_minor, maxMinor:value.budget_range.max_minor, isEstimate:value.budget_range.is_estimate } : undefined, recommendationReason:value.recommendation_reason, sourceMeta:sourceMeta(value.source_meta) }; }
function mapPoi(value: PoiWire): PoiSummary { return { id:value.id, destinationId:value.destination_id, name:value.name, address:value.address, category:value.category, coordinates:value.coordinates, sourceMeta:sourceMeta(value.source_meta) }; }
function mapTrip(value: TripWire): Trip { return { id:value.id, title:value.title, destinationId:value.destination_id, durationDays:value.duration_days, version:value.version, memberCount:value.member_count, currency:value.currency, budgetTotalMinor:value.budget_total_minor, items:value.items.map((item)=>({id:item.id,dayIndex:item.day_index,poiId:item.poi_id,plannedStart:item.planned_start,plannedEnd:item.planned_end,transportMode:item.transport_mode,note:item.note})), createdAt:value.created_at, updatedAt:value.updated_at }; }
const journey = (id?: string) => id ? { "X-Trace-Id": id } : undefined;
export async function searchDestinations(query:string, traceId?: string) { const result=await request<{items:DestinationWire[]}>("GET","/api/v1/destinations?query="+encodeURIComponent(query), undefined, journey(traceId)); return result.items.map(mapDestination); }
export async function getMapTileUrl() {
 const config = await request<MapConfigWire>("GET", "/api/v1/config/map");
 if (config.provider === "geoapify") {
  const origin = (import.meta.env.VITE_TRAVELVERSE_API_URL || "").replace(/\/+$/, "");
  return origin + config.tile_url;
 }
}
export async function searchPlaces(query: string): Promise<PlaceSearchResult> {
 const result = await request<{ items: PoiWire[]; provider: string; attribution: string }>("GET", `/api/v1/places/search?query=${encodeURIComponent(query.trim())}`, undefined, undefined, 8000);
 return { ...result, items: result.items.map(mapPoi) };
}
export async function getDestination(id:string, traceId?: string):Promise<DestinationDetail> { const result=await request<{destination:DestinationWire;pois:PoiWire[]}>("GET","/api/v1/destinations/"+encodeURIComponent(id), undefined, journey(traceId)); return {destination:mapDestination(result.destination),pois:result.pois.map(mapPoi)}; }
export async function listFavoritePOIs(): Promise<PoiSummary[]> {
 return (await request<{ items: PoiWire[] }>("GET", "/api/v1/favorites/pois")).items.map(mapPoi);
}
export const setFavoritePOI = (id: string, saved: boolean) =>
 request<{ saved: boolean }>("PUT", `/api/v1/favorites/pois/${encodeURIComponent(id)}`, { saved });
export async function listTrips():Promise<Trip[]> { const result=await request<{items:TripWire[]}>("GET","/api/v1/trips"); return result.items.map(mapTrip); }
export async function createTrip(input:CreateTripInput, traceId?: string):Promise<Trip> { return mapTrip(await request<TripWire>("POST","/api/v1/trips",input, journey(traceId))); }
export async function getTrip(id: string): Promise<Trip> { return mapTrip(await request<TripWire>("GET", `/api/v1/trips/${encodeURIComponent(id)}`)); }
export async function replaceTripRoute(trip: Trip, items: RouteStopInput[]): Promise<Trip> {
 return mapTrip(await request<TripWire>("PUT", `/api/v1/trips/${encodeURIComponent(trip.id)}/route`, { items }, { "If-Match": String(trip.version) }));
}
export const getBudget = (id: string) => request<TripBudget>("GET", `/api/v1/trips/${encodeURIComponent(id)}/budget`);
export const replaceExpenses = (id: string, version: number, expenses: Expense[]) =>
 request<TripBudget>("PUT", `/api/v1/trips/${encodeURIComponent(id)}/budget`, { expenses }, { "If-Match": String(version) });
export async function getApiStatus():Promise<{status:string}> { return isNativeDesktop() ? invoke("api_status") : request("GET","/api/v1/health"); }
export async function restartApi():Promise<{status:string}> { return invoke("restart_api"); }
