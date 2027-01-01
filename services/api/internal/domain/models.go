package domain

import "time"

type SourceMeta struct {
	SourceType          string    `json:"source_type"`
	SourceURL           string    `json:"source_url,omitempty"`
	CapturedAt          time.Time `json:"captured_at"`
	FreshnessStatus     string    `json:"freshness_status"`
	IsEstimate          bool      `json:"is_estimate,omitempty"`
	ProviderAttribution string    `json:"provider_attribution,omitempty"`
}

type BudgetRange struct {
	Currency   string `json:"currency"`
	MinMinor   int64  `json:"min_minor"`
	MaxMinor   int64  `json:"max_minor"`
	IsEstimate bool   `json:"is_estimate"`
}

type Destination struct {
	ID                   string      `json:"id"`
	Name                 string      `json:"name"`
	CountryName          string      `json:"country_name"`
	BudgetRange          BudgetRange `json:"budget_range"`
	RecommendationReason string      `json:"recommendation_reason"`
	SourceMeta           SourceMeta  `json:"source_meta"`
}

type POI struct {
	ID            string      `json:"id"`
	DestinationID string      `json:"destination_id"`
	Name          string      `json:"name"`
	Address       string      `json:"address,omitempty"`
	Category      string      `json:"category"`
	Coordinates   Coordinates `json:"coordinates"`
	SourceMeta    SourceMeta  `json:"source_meta"`
}

type Coordinates struct {
	Lat float64 `json:"lat"`
	Lng float64 `json:"lng"`
}

type Trip struct {
	ID               string     `json:"id"`
	Title            string     `json:"title"`
	DestinationID    string     `json:"destination_id"`
	DurationDays     int        `json:"duration_days"`
	Version          int        `json:"version"`
	MemberCount      int        `json:"member_count"`
	Currency         string     `json:"currency"`
	BudgetTotalMinor int64      `json:"budget_total_minor"`
	Items            []TripItem `json:"items"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`
}

type TripItem struct {
	ID            string `json:"id"`
	DayIndex      int    `json:"day_index"`
	POIID         string `json:"poi_id"`
	PlannedStart  string `json:"planned_start,omitempty"`
	PlannedEnd    string `json:"planned_end,omitempty"`
	TransportMode string `json:"transport_mode,omitempty"`
	Note          string `json:"note,omitempty"`
}
