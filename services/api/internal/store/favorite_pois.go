package store

import (
	"context"
	"fmt"

	"github.com/travelverse/lyapp/services/api/internal/domain"
)

func (s *MemoryStore) ListFavoritePOIs(_ context.Context, owner string) ([]domain.POI, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	items := make([]domain.POI, 0, len(s.favoritePOIs[owner]))
	for _, poi := range s.pois {
		if s.favoritePOIs[owner][poi.ID] {
			items = append(items, poi)
		}
	}
	return items, nil
}

func (s *MemoryStore) SetFavoritePOI(_ context.Context, owner, id string, saved bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !saved {
		delete(s.favoritePOIs[owner], id)
		if len(s.favoritePOIs[owner]) == 0 {
			delete(s.favoritePOIs, owner)
		}
		return nil
	}
	for _, poi := range s.pois {
		if poi.ID == id {
			if s.favoritePOIs[owner] == nil {
				s.favoritePOIs[owner] = make(map[string]bool)
			}
			s.favoritePOIs[owner][id] = true
			return nil
		}
	}
	return domain.ErrNotFound
}

func (s *PostgresStore) ListFavoritePOIs(ctx context.Context, owner string) ([]domain.POI, error) {
	rows, err := s.pool.Query(ctx, `SELECT p.id, p.destination_id, p.name, p.category, ST_Y(p.coordinates::geometry), ST_X(p.coordinates::geometry), p.source_type, COALESCE(p.source_url, ''), p.captured_at, p.freshness_status, p.provider_attribution
		FROM favorite_pois f JOIN pois p ON p.id = f.poi_id WHERE f.owner_id = $1 ORDER BY p.id`, owner)
	if err != nil {
		return nil, fmt.Errorf("list favorite pois: %w", err)
	}
	defer rows.Close()
	items := make([]domain.POI, 0)
	for rows.Next() {
		item, err := scanPOI(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (s *PostgresStore) SetFavoritePOI(ctx context.Context, owner, id string, saved bool) error {
	if !saved {
		_, err := s.pool.Exec(ctx, `DELETE FROM favorite_pois WHERE owner_id = $1 AND poi_id = $2`, owner, id)
		return err
	}
	var exists bool
	err := s.pool.QueryRow(ctx, `WITH selected AS (SELECT id FROM pois WHERE id = $2),
		added AS (INSERT INTO favorite_pois (owner_id, poi_id) SELECT $1, id FROM selected ON CONFLICT DO NOTHING)
		SELECT EXISTS(SELECT 1 FROM selected)`, owner, id).Scan(&exists)
	if err != nil {
		return fmt.Errorf("save favorite poi: %w", err)
	}
	if !exists {
		return domain.ErrNotFound
	}
	return nil
}
