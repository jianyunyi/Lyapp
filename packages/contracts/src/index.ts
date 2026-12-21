export type FreshnessStatus = "fresh" | "stale" | "unknown";
export type SourceType = "official" | "provider" | "user_submitted" | "estimated" | "fixture";

export interface SourceMeta {
  sourceType: SourceType;
  sourceUrl?: string;
  capturedAt: string;
  freshnessStatus: FreshnessStatus;
  isEstimate?: boolean;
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
  category: string;
  coordinates: { lat: number; lng: number };
  sourceMeta: SourceMeta;
}

export interface Trip {
  id: string;
  title: string;
  destinationId: string;
  version: number;
  memberCount: number;
  currency: string;
  budgetTotalMinor: number;
  items: TripItem[];
  createdAt: string;
  updatedAt: string;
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
