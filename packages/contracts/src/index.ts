export type FreshnessStatus = "fresh" | "stale" | "unknown";
export type SourceType = "official" | "provider" | "user_submitted" | "estimated" | "fixture";

export interface SourceMeta {
  sourceType: SourceType;
  sourceUrl?: string;
  capturedAt: string;
  freshnessStatus: FreshnessStatus;
  isEstimate?: boolean;
  providerAttribution?: string;
}

export interface DestinationSummary {
  id: string;
  name: string;
  countryName: string;
  budgetRange?: { currency: string; minMinor: number; maxMinor: number; isEstimate: boolean };
  recommendationReason?: string;
  sourceMeta: SourceMeta;
}

export interface PoiSummary {
  id: string;
  destinationId: string;
  name: string;
  address?: string;
  category: string;
  coordinates: { lat: number; lng: number };
  sourceMeta: SourceMeta;
}

export interface PlaceSearchResult {
  items: PoiSummary[];
  provider: string;
  attribution: string;
}

export interface Trip {
  id: string;
  title: string;
  destinationId: string;
  durationDays: number;
  version: number;
  memberCount: number;
  currency: string;
  budgetTotalMinor: number;
  items: TripItem[];
  createdAt: string;
  updatedAt: string;
  localBudget?: TripBudget;
}

export interface TripItem {
  id: string;
  dayIndex: number;
  poiId: string;
  plannedStart?: string;
  plannedEnd?: string;
  transportMode?: string;
  note?: string;
}

export interface ApiError {
  error: { code: string; message: string; traceId: string; details?: Record<string, unknown> };
}

export { kyotoTrip, travelColors } from "./kyotoDemo";
export { maxRouteStops, moveRouteStop, moveRouteStopToDay, routeDraft, routeInput, type DraftStop, type RouteStopInput } from "./route";
export { capturedDate, freshnessLabel, geoapifyMapCredits, hasMapCoordinates, isPlaceQuery, placeMapUrl, sourceLabel, sourceLink, type MapConfigWire } from "./places";
import type { TripBudget } from "./budget";
export { expenseCategories, maxExpenseMinor, maxExpenses, parseExpenseAmount, summarizeExpenses, type Expense, type ExpenseCategory, type TripBudget } from "./budget";
