package store

import (
	"context"
	"fmt"
)

// SeedCatalog adds the demo catalog without replacing existing records.
func (s *PostgresStore) SeedCatalog(ctx context.Context) error {
	fixture := NewMemoryStore()
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin catalog seed: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	for _, d := range fixture.destinations {
		meta := d.SourceMeta
		_, err := tx.Exec(ctx, `INSERT INTO destinations
			(id, name, country_name, budget_currency, budget_min_minor, budget_max_minor, budget_is_estimate,
			 recommendation_reason, source_type, source_url, captured_at, freshness_status, provider_attribution)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NULLIF($10,''),$11,$12,$13)
			ON CONFLICT (id) DO NOTHING`, d.ID, d.Name, d.CountryName, d.BudgetRange.Currency,
			d.BudgetRange.MinMinor, d.BudgetRange.MaxMinor, d.BudgetRange.IsEstimate, d.RecommendationReason,
			meta.SourceType, meta.SourceURL, meta.CapturedAt, meta.FreshnessStatus, meta.ProviderAttribution)
		if err != nil {
			return fmt.Errorf("insert catalog destination: %w", err)
		}
	}
	for _, p := range fixture.pois {
		meta := p.SourceMeta
		_, err := tx.Exec(ctx, `INSERT INTO pois
			(id, destination_id, name, category, coordinates, source_type, source_url, captured_at, freshness_status, provider_attribution)
			VALUES ($1,$2,$3,$4,ST_SetSRID(ST_MakePoint($5,$6),4326)::geography,$7,NULLIF($8,''),$9,$10,$11)
			ON CONFLICT (id) DO NOTHING`, p.ID, p.DestinationID, p.Name, p.Category, p.Coordinates.Lng,
			p.Coordinates.Lat, meta.SourceType, meta.SourceURL, meta.CapturedAt, meta.FreshnessStatus, meta.ProviderAttribution)
		if err != nil {
			return fmt.Errorf("insert catalog poi: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit catalog seed: %w", err)
	}
	return nil
}
