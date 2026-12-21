package store

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/travelverse/lyapp/services/api/internal/domain"
)

func (s *PostgresStore) SearchDestinations(ctx context.Context, query string) ([]domain.Destination, error) {
	rows, err := s.pool.Query(ctx, `SELECT id, name, country_name, COALESCE(budget_currency, 'CNY'), COALESCE(budget_min_minor, 0), COALESCE(budget_max_minor, 0), budget_is_estimate, COALESCE(recommendation_reason, ''), source_type, COALESCE(source_url, ''), captured_at, freshness_status, COALESCE(provider_attribution, '') FROM destinations WHERE $1 = '' OR name ILIKE '%' || $1 || '%' OR country_name ILIKE '%' || $1 || '%' ORDER BY name, id LIMIT 50`, strings.TrimSpace(query))
	if err != nil {
		return nil, fmt.Errorf("search destinations: %w", err)
	}
	defer rows.Close()
	items := make([]domain.Destination, 0)
	for rows.Next() {
		item, err := scanDestination(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read destinations: %w", err)
	}
	return items, nil
}

func (s *PostgresStore) GetDestination(ctx context.Context, id string) (domain.Destination, []domain.POI, error) {
	destination, err := scanDestination(s.pool.QueryRow(ctx, `SELECT id, name, country_name, COALESCE(budget_currency, 'CNY'), COALESCE(budget_min_minor, 0), COALESCE(budget_max_minor, 0), budget_is_estimate, COALESCE(recommendation_reason, ''), source_type, COALESCE(source_url, ''), captured_at, freshness_status, COALESCE(provider_attribution, '') FROM destinations WHERE id = $1`, id))
	if err != nil {
		if strings.Contains(err.Error(), "no rows") {
			return domain.Destination{}, nil, domain.ErrNotFound
		}
		return domain.Destination{}, nil, err
	}
	rows, err := s.pool.Query(ctx, `SELECT id, destination_id, name, category, ST_Y(coordinates::geometry), ST_X(coordinates::geometry), source_type, COALESCE(source_url, ''), captured_at, freshness_status, COALESCE(provider_attribution, '') FROM pois WHERE destination_id = $1 ORDER BY name, id`, id)
	if err != nil {
		return domain.Destination{}, nil, fmt.Errorf("list pois: %w", err)
	}
	defer rows.Close()
	pois := make([]domain.POI, 0)
	for rows.Next() {
		poi, err := scanPOI(rows)
		if err != nil {
			return domain.Destination{}, nil, err
		}
		pois = append(pois, poi)
	}
	if err := rows.Err(); err != nil {
		return domain.Destination{}, nil, fmt.Errorf("read pois: %w", err)
	}
	return destination, pois, nil
}

type rowScanner interface{ Scan(dest ...any) error }

func scanDestination(row rowScanner) (domain.Destination, error) {
	var item domain.Destination
	if err := row.Scan(&item.ID, &item.Name, &item.CountryName, &item.BudgetRange.Currency, &item.BudgetRange.MinMinor, &item.BudgetRange.MaxMinor, &item.BudgetRange.IsEstimate, &item.RecommendationReason, &item.SourceMeta.SourceType, &item.SourceMeta.SourceURL, &item.SourceMeta.CapturedAt, &item.SourceMeta.FreshnessStatus, &item.SourceMeta.ProviderAttribution); err != nil {
		return domain.Destination{}, fmt.Errorf("scan destination: %w", err)
	}
	return item, nil
}

func scanPOI(row rowScanner) (domain.POI, error) {
	var item domain.POI
	if err := row.Scan(&item.ID, &item.DestinationID, &item.Name, &item.Category, &item.Coordinates.Lat, &item.Coordinates.Lng, &item.SourceMeta.SourceType, &item.SourceMeta.SourceURL, &item.SourceMeta.CapturedAt, &item.SourceMeta.FreshnessStatus, &item.SourceMeta.ProviderAttribution); err != nil {
		return domain.POI{}, fmt.Errorf("scan poi: %w", err)
	}
	return item, nil
}

func (s *PostgresStore) CreateTrip(ctx context.Context, title, destinationID string, memberCount int, currency string, budget int64, initialPOIIDs []string) (domain.Trip, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return domain.Trip{}, fmt.Errorf("begin trip: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM destinations WHERE id = $1)`, destinationID).Scan(&exists); err != nil {
		return domain.Trip{}, fmt.Errorf("check destination: %w", err)
	}
	if !exists {
		return domain.Trip{}, domain.ErrInvalidDestination
	}
	seen := map[string]bool{}
	for _, poiID := range initialPOIIDs {
		if seen[poiID] {
			return domain.Trip{}, domain.ErrInvalidPOI
		}
		seen[poiID] = true
		var valid bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM pois WHERE id = $1 AND destination_id = $2)`, poiID, destinationID).Scan(&valid); err != nil {
			return domain.Trip{}, fmt.Errorf("check poi: %w", err)
		}
		if !valid {
			return domain.Trip{}, domain.ErrInvalidPOI
		}
	}
	now := time.Now().UTC()
	trip := domain.Trip{ID: "trip_" + strings.ReplaceAll(uuid.NewString(), "-", ""), Title: title, DestinationID: destinationID, Version: 1, MemberCount: memberCount, Currency: currency, BudgetTotalMinor: budget, Items: make([]domain.TripItem, 0, len(initialPOIIDs)), CreatedAt: now, UpdatedAt: now}
	if _, err := tx.Exec(ctx, `INSERT INTO trips (id, destination_id, title, version, member_count, currency, budget_total_minor, created_at, updated_at) VALUES ($1, $2, $3, 1, $4, $5, $6, $7, $7)`, trip.ID, trip.DestinationID, trip.Title, trip.MemberCount, trip.Currency, trip.BudgetTotalMinor, now); err != nil {
		return domain.Trip{}, fmt.Errorf("insert trip: %w", err)
	}
	for index, poiID := range initialPOIIDs {
		item := domain.TripItem{ID: "item_" + strings.ReplaceAll(uuid.NewString(), "-", ""), DayIndex: 1, POIID: poiID}
		if _, err := tx.Exec(ctx, `INSERT INTO trip_items (id, trip_id, day_index, poi_id, position) VALUES ($1, $2, 1, $3, $4)`, item.ID, trip.ID, poiID, index); err != nil {
			return domain.Trip{}, fmt.Errorf("insert trip item: %w", err)
		}
		trip.Items = append(trip.Items, item)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Trip{}, fmt.Errorf("commit trip: %w", err)
	}
	return trip, nil
}

func (s *PostgresStore) GetTrip(ctx context.Context, id string) (domain.Trip, error) {
	var trip domain.Trip
	err := s.pool.QueryRow(ctx, `SELECT id, title, destination_id, version, member_count, currency, budget_total_minor, created_at, updated_at FROM trips WHERE id = $1`, id).Scan(&trip.ID, &trip.Title, &trip.DestinationID, &trip.Version, &trip.MemberCount, &trip.Currency, &trip.BudgetTotalMinor, &trip.CreatedAt, &trip.UpdatedAt)
	if err != nil {
		if strings.Contains(err.Error(), "no rows") {
			return domain.Trip{}, domain.ErrNotFound
		}
		return domain.Trip{}, fmt.Errorf("read trip: %w", err)
	}
	rows, err := s.pool.Query(ctx, `SELECT id, day_index, poi_id, COALESCE(planned_start::text, ''), COALESCE(planned_end::text, ''), COALESCE(transport_mode, ''), COALESCE(note, '') FROM trip_items WHERE trip_id = $1 ORDER BY day_index, position, id`, id)
	if err != nil {
		return domain.Trip{}, fmt.Errorf("list trip items: %w", err)
	}
	defer rows.Close()
	trip.Items = make([]domain.TripItem, 0)
	for rows.Next() {
		var item domain.TripItem
		if err := rows.Scan(&item.ID, &item.DayIndex, &item.POIID, &item.PlannedStart, &item.PlannedEnd, &item.TransportMode, &item.Note); err != nil {
			return domain.Trip{}, fmt.Errorf("scan trip item: %w", err)
		}
		trip.Items = append(trip.Items, item)
	}
	if err := rows.Err(); err != nil {
		return domain.Trip{}, fmt.Errorf("read trip items: %w", err)
	}
	return trip, nil
}

func (s *PostgresStore) AddTripItem(ctx context.Context, id string, expectedVersion int, item domain.TripItem) (domain.Trip, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return domain.Trip{}, fmt.Errorf("begin trip item: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var version int
	var destinationID string
	if err := tx.QueryRow(ctx, `SELECT version, destination_id FROM trips WHERE id = $1 FOR UPDATE`, id).Scan(&version, &destinationID); err != nil {
		if strings.Contains(err.Error(), "no rows") {
			return domain.Trip{}, domain.ErrNotFound
		}
		return domain.Trip{}, fmt.Errorf("lock trip: %w", err)
	}
	if version != expectedVersion {
		return domain.Trip{}, domain.ErrVersionConflict
	}
	var valid bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM pois WHERE id = $1 AND destination_id = $2)`, item.POIID, destinationID).Scan(&valid); err != nil {
		return domain.Trip{}, fmt.Errorf("check poi: %w", err)
	}
	if !valid {
		return domain.Trip{}, domain.ErrInvalidPOI
	}
	var position int
	if err := tx.QueryRow(ctx, `SELECT COALESCE(MAX(position) + 1, 0) FROM trip_items WHERE trip_id = $1`, id).Scan(&position); err != nil {
		return domain.Trip{}, fmt.Errorf("allocate trip item position: %w", err)
	}
	item.ID = "item_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	if _, err := tx.Exec(ctx, `INSERT INTO trip_items (id, trip_id, day_index, poi_id, planned_start, planned_end, transport_mode, note, position) VALUES ($1, $2, $3, $4, NULLIF($5, '')::time, NULLIF($6, '')::time, NULLIF($7, ''), NULLIF($8, ''), $9)`, item.ID, id, item.DayIndex, item.POIID, item.PlannedStart, item.PlannedEnd, item.TransportMode, item.Note, position); err != nil {
		return domain.Trip{}, fmt.Errorf("insert trip item: %w", err)
	}
	if _, err := tx.Exec(ctx, `UPDATE trips SET version = version + 1, updated_at = NOW() WHERE id = $1`, id); err != nil {
		return domain.Trip{}, fmt.Errorf("update trip version: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Trip{}, fmt.Errorf("commit trip item: %w", err)
	}
	return s.GetTrip(ctx, id)
}

var _ = pgxpool.Pool{}
