package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/travelverse/lyapp/services/api/internal/domain"
)

func (s *PostgresStore) SearchDestinations(ctx context.Context, query string) ([]domain.Destination, error) {
	rows, err := s.pool.Query(ctx, `SELECT id, name, country_name, COALESCE(budget_currency, 'CNY'), COALESCE(budget_min_minor, 0), COALESCE(budget_max_minor, 0), budget_is_estimate, COALESCE(recommendation_reason, ''), source_type, COALESCE(source_url, ''), captured_at, freshness_status, COALESCE(provider_attribution, '') FROM destinations d WHERE $1 = '' OR strpos(lower(d.name), $1) > 0 OR strpos(lower(d.country_name), $1) > 0 OR EXISTS (SELECT 1 FROM pois p WHERE p.destination_id = d.id AND strpos(lower(p.name), $1) > 0) ORDER BY name, id LIMIT 50`, strings.ToLower(strings.TrimSpace(query)))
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
		if errors.Is(err, pgx.ErrNoRows) {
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

func (s *PostgresStore) CreateTrip(ctx context.Context, owner, title, destinationID string, durationDays, memberCount int, currency string, budget int64, initialPOIIDs []string) (domain.Trip, error) {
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
	trip := domain.Trip{ID: "trip_" + strings.ReplaceAll(uuid.NewString(), "-", ""), Title: title, DestinationID: destinationID, DurationDays: durationDays, Version: 1, MemberCount: memberCount, Currency: currency, BudgetTotalMinor: budget, Items: make([]domain.TripItem, 0, len(initialPOIIDs)), CreatedAt: now, UpdatedAt: now}
	if _, err := tx.Exec(ctx, `INSERT INTO trips (id, destination_id, title, duration_days, version, member_count, currency, budget_total_minor, created_at, updated_at, owner_id) VALUES ($1, $2, $3, $4, 1, $5, $6, $7, $8, $8, $9)`, trip.ID, trip.DestinationID, trip.Title, trip.DurationDays, trip.MemberCount, trip.Currency, trip.BudgetTotalMinor, now, owner); err != nil {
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

// Read each trip and its ordered items in one snapshot, including on the list path.
const tripQuery = `SELECT t.id, t.title, t.destination_id, t.duration_days, t.version,
 t.member_count, t.currency, t.budget_total_minor, t.created_at, t.updated_at,
 COALESCE((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.day_index, i.position, i.id)
           FROM trip_items i WHERE i.trip_id = t.id), '[]'::jsonb)
 FROM trips t WHERE t.owner_id = $1`

func scanTrip(row rowScanner) (domain.Trip, error) {
	var t domain.Trip
	err := row.Scan(&t.ID, &t.Title, &t.DestinationID, &t.DurationDays, &t.Version, &t.MemberCount, &t.Currency, &t.BudgetTotalMinor, &t.CreatedAt, &t.UpdatedAt, &t.Items)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Trip{}, domain.ErrNotFound
	}
	if err != nil {
		return domain.Trip{}, fmt.Errorf("read trip: %w", err)
	}
	return t, nil
}

func (s *PostgresStore) ListTrips(ctx context.Context, owner string) ([]domain.Trip, error) {
	rows, err := s.pool.Query(ctx, tripQuery+" ORDER BY t.updated_at DESC, t.id", owner)
	if err != nil {
		return nil, fmt.Errorf("list trips: %w", err)
	}
	defer rows.Close()
	trips := make([]domain.Trip, 0)
	for rows.Next() {
		trip, err := scanTrip(rows)
		if err != nil {
			return nil, err
		}
		trips = append(trips, trip)
	}
	return trips, rows.Err()
}

func (s *PostgresStore) GetTrip(ctx context.Context, owner, id string) (domain.Trip, error) {
	return scanTrip(s.pool.QueryRow(ctx, tripQuery+" AND t.id = $2", owner, id))
}

func (s *PostgresStore) AddTripItem(ctx context.Context, owner, id string, expectedVersion int, item domain.TripItem) (domain.Trip, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return domain.Trip{}, fmt.Errorf("begin trip item: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var version, days int
	var destinationID string
	if err := tx.QueryRow(ctx, `SELECT version, destination_id, duration_days FROM trips WHERE id = $1 AND owner_id = $2 FOR UPDATE`, id, owner).Scan(&version, &destinationID, &days); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.Trip{}, domain.ErrNotFound
		}
		return domain.Trip{}, fmt.Errorf("lock trip: %w", err)
	}
	if version != expectedVersion {
		return domain.Trip{}, domain.ErrVersionConflict
	}
	if item.DayIndex < 1 || item.DayIndex > days {
		return domain.Trip{}, domain.ErrInvalidDay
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
	if _, err := tx.Exec(ctx, `UPDATE trips SET version = version + 1, updated_at = NOW() WHERE id = $1 AND owner_id = $2`, id, owner); err != nil {
		return domain.Trip{}, fmt.Errorf("update trip version: %w", err)
	}
	trip, err := scanTrip(tx.QueryRow(ctx, tripQuery+" AND t.id = $2", owner, id))
	if err != nil {
		return domain.Trip{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Trip{}, fmt.Errorf("commit trip item: %w", err)
	}
	return trip, nil
}

func (s *PostgresStore) ReplaceTripRoute(ctx context.Context, owner, id string, expectedVersion int, stops []domain.RouteStop) (domain.Trip, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return domain.Trip{}, fmt.Errorf("begin route: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var version int
	if err := tx.QueryRow(ctx, `SELECT version FROM trips WHERE id = $1 AND owner_id = $2 FOR UPDATE`, id, owner).Scan(&version); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.Trip{}, domain.ErrNotFound
		}
		return domain.Trip{}, fmt.Errorf("lock trip: %w", err)
	}
	if version != expectedVersion {
		return domain.Trip{}, domain.ErrVersionConflict
	}
	trip, err := scanTrip(tx.QueryRow(ctx, tripQuery+" AND t.id = $2", owner, id))
	if err != nil {
		return domain.Trip{}, err
	}
	var newPOIs []string
	for _, stop := range stops {
		if stop.ID == "" {
			newPOIs = append(newPOIs, stop.POIID)
		}
	}
	rows, err := tx.Query(ctx, `SELECT id FROM pois WHERE destination_id = $1 AND id = ANY($2::text[])`, trip.DestinationID, newPOIs)
	if err != nil {
		return domain.Trip{}, fmt.Errorf("query route pois: %w", err)
	}
	poiIDs, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return domain.Trip{}, fmt.Errorf("read route pois: %w", err)
	}
	valid := make(map[string]bool, len(poiIDs))
	for _, poiID := range poiIDs {
		valid[poiID] = true
	}
	items, err := domain.BuildRoute(trip, stops, func(id string) bool { return valid[id] }, func() string {
		return "item_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	})
	if err != nil {
		return domain.Trip{}, err
	}
	keep := make([]string, 0, len(items))
	existing := make(map[string]bool, len(trip.Items))
	for _, item := range trip.Items {
		existing[item.ID] = true
	}
	for _, item := range items {
		if existing[item.ID] {
			keep = append(keep, item.ID)
		}
	}
	if _, err := tx.Exec(ctx, `DELETE FROM trip_items WHERE trip_id = $1 AND NOT (id = ANY($2::text[]))`, id, keep); err != nil {
		return domain.Trip{}, fmt.Errorf("remove route items: %w", err)
	}
	for position, item := range items {
		if existing[item.ID] {
			_, err = tx.Exec(ctx, `UPDATE trip_items SET day_index = $1, position = $2 WHERE trip_id = $3 AND id = $4`, item.DayIndex, position, id, item.ID)
		} else {
			_, err = tx.Exec(ctx, `INSERT INTO trip_items (id, trip_id, day_index, poi_id, position) VALUES ($1, $2, $3, $4, $5)`, item.ID, id, item.DayIndex, item.POIID, position)
		}
		if err != nil {
			return domain.Trip{}, fmt.Errorf("write route item: %w", err)
		}
	}
	if err := tx.QueryRow(ctx, `UPDATE trips SET version = version + 1, updated_at = NOW() WHERE id = $1 AND owner_id = $2 RETURNING version, updated_at`, id, owner).Scan(&trip.Version, &trip.UpdatedAt); err != nil {
		return domain.Trip{}, fmt.Errorf("update route version: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Trip{}, fmt.Errorf("commit trip route: %w", err)
	}
	trip.Items = items
	return trip, nil
}
