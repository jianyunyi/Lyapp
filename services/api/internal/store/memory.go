package store

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/travelverse/lyapp/services/api/internal/domain"
)

var (
	ErrNotFound           = domain.ErrNotFound
	ErrVersionConflict    = domain.ErrVersionConflict
	ErrInvalidPOI         = domain.ErrInvalidPOI
	ErrInvalidDestination = domain.ErrInvalidDestination
)

type MemoryStore struct {
	mu           sync.RWMutex
	destinations []domain.Destination
	pois         []domain.POI
	trips        map[string]domain.Trip
	owners       map[string]string
	budgets      map[string]domain.Budget
	favoritePOIs map[string]map[string]bool
	sequence     int
}

func NewMemoryStore() *MemoryStore {
	now := time.Date(2026, 12, 20, 0, 0, 0, 0, time.UTC)
	meta := domain.SourceMeta{SourceType: "fixture", CapturedAt: now, FreshnessStatus: "unknown"}
	return &MemoryStore{
		destinations: []domain.Destination{
			{ID: "dest_kyoto", Name: "京都", CountryName: "日本", BudgetRange: domain.BudgetRange{Currency: "CNY", MinMinor: 180000, MaxMinor: 420000, IsEstimate: true}, RecommendationReason: "春季适配，步行与公共交通覆盖较好", SourceMeta: meta},
			{ID: "dest_taipei", Name: "台北", CountryName: "中国台湾", BudgetRange: domain.BudgetRange{Currency: "CNY", MinMinor: 120000, MaxMinor: 300000, IsEstimate: true}, RecommendationReason: "适合用夜市、茶馆和城市漫步串起周末", SourceMeta: meta},
			{ID: "dest_chiang_mai", Name: "清迈", CountryName: "泰国", BudgetRange: domain.BudgetRange{Currency: "CNY", MinMinor: 150000, MaxMinor: 360000, IsEstimate: true}, RecommendationReason: "节奏舒缓，古城与自然体验距离适中", SourceMeta: meta},
		},
		pois: []domain.POI{
			{ID: "poi_kyoto_001", DestinationID: "dest_kyoto", Name: "清水寺", Category: "景点", Coordinates: domain.Coordinates{Lat: 34.9949, Lng: 135.7850}, SourceMeta: meta},
			{ID: "poi_kyoto_002", DestinationID: "dest_kyoto", Name: "祇园白川", Category: "街区", Coordinates: domain.Coordinates{Lat: 35.0037, Lng: 135.7750}, SourceMeta: meta},
			{ID: "poi_taipei_001", DestinationID: "dest_taipei", Name: "大稻埕", Category: "街区", Coordinates: domain.Coordinates{Lat: 25.0554, Lng: 121.5080}, SourceMeta: meta},
			{ID: "poi_taipei_002", DestinationID: "dest_taipei", Name: "台北101", Category: "地标", Coordinates: domain.Coordinates{Lat: 25.0339, Lng: 121.5645}, SourceMeta: meta},
			{ID: "poi_chiang_mai_001", DestinationID: "dest_chiang_mai", Name: "契迪龙寺", Category: "寺庙", Coordinates: domain.Coordinates{Lat: 18.7877, Lng: 98.9868}, SourceMeta: meta},
			{ID: "poi_chiang_mai_002", DestinationID: "dest_chiang_mai", Name: "宁曼路", Category: "街区", Coordinates: domain.Coordinates{Lat: 18.7994, Lng: 98.9670}, SourceMeta: meta},
		},
		trips:        make(map[string]domain.Trip),
		owners:       make(map[string]string),
		budgets:      make(map[string]domain.Budget),
		favoritePOIs: make(map[string]map[string]bool),
	}
}

func (s *MemoryStore) SearchDestinations(_ context.Context, query string) ([]domain.Destination, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	query = strings.TrimSpace(strings.ToLower(query))
	result := make([]domain.Destination, 0)
	matches := make(map[string]bool)
	if query != "" {
		for _, poi := range s.pois {
			if strings.Contains(strings.ToLower(poi.Name), query) {
				matches[poi.DestinationID] = true
			}
		}
	}
	for _, item := range s.destinations {
		if query == "" || strings.Contains(strings.ToLower(item.Name), query) || strings.Contains(strings.ToLower(item.CountryName), query) || matches[item.ID] {
			result = append(result, item)
		}
	}
	return result, nil
}

func (s *MemoryStore) GetDestination(_ context.Context, id string) (domain.Destination, []domain.POI, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, item := range s.destinations {
		if item.ID == id {
			pois := make([]domain.POI, 0)
			for _, poi := range s.pois {
				if poi.DestinationID == id {
					pois = append(pois, poi)
				}
			}
			return item, pois, nil
		}
	}
	return domain.Destination{}, nil, ErrNotFound
}

func (s *MemoryStore) CreateTrip(_ context.Context, owner, title, destinationID string, durationDays, memberCount int, currency string, budget int64, initialPOIIDs []string) (domain.Trip, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	knownDestination := false
	for _, destination := range s.destinations {
		if destination.ID == destinationID {
			knownDestination = true
			break
		}
	}
	if !knownDestination {
		return domain.Trip{}, ErrInvalidDestination
	}
	poiDestinations := make(map[string]string, len(s.pois))
	for _, poi := range s.pois {
		poiDestinations[poi.ID] = poi.DestinationID
	}
	seen := make(map[string]bool, len(initialPOIIDs))
	for _, poiID := range initialPOIIDs {
		if poiDestinations[poiID] != destinationID || seen[poiID] {
			return domain.Trip{}, ErrInvalidPOI
		}
		seen[poiID] = true
	}
	s.sequence++
	now := time.Now().UTC()
	items := make([]domain.TripItem, 0, len(initialPOIIDs))
	for _, poiID := range initialPOIIDs {
		s.sequence++
		items = append(items, domain.TripItem{ID: fmt.Sprintf("item_%03d", s.sequence), DayIndex: 1, POIID: poiID})
	}
	trip := domain.Trip{ID: fmt.Sprintf("trip_%05d", s.sequence-len(initialPOIIDs)), Title: title, DestinationID: destinationID, DurationDays: durationDays, Version: 1, MemberCount: memberCount, Currency: currency, BudgetTotalMinor: budget, Items: items, CreatedAt: now, UpdatedAt: now}
	s.trips[trip.ID] = trip
	s.owners[trip.ID] = owner
	return trip, nil
}

func (s *MemoryStore) ListTrips(_ context.Context, owner string) ([]domain.Trip, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	trips := make([]domain.Trip, 0, len(s.trips))
	for id, trip := range s.trips {
		if s.owners[id] == owner {
			trips = append(trips, trip)
		}
	}
	sort.Slice(trips, func(i, j int) bool {
		if trips[i].UpdatedAt.Equal(trips[j].UpdatedAt) {
			return trips[i].ID < trips[j].ID
		}
		return trips[i].UpdatedAt.After(trips[j].UpdatedAt)
	})
	return trips, nil
}

func (s *MemoryStore) GetTrip(_ context.Context, owner, id string) (domain.Trip, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	trip, ok := s.trips[id]
	if !ok || s.owners[id] != owner {
		return domain.Trip{}, ErrNotFound
	}
	return trip, nil
}

func (s *MemoryStore) AddTripItem(_ context.Context, owner, id string, expectedVersion int, item domain.TripItem) (domain.Trip, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	trip, ok := s.trips[id]
	if !ok || s.owners[id] != owner {
		return domain.Trip{}, ErrNotFound
	}
	if expectedVersion != trip.Version {
		return domain.Trip{}, ErrVersionConflict
	}
	if item.DayIndex < 1 || item.DayIndex > trip.DurationDays {
		return domain.Trip{}, domain.ErrInvalidDay
	}
	valid := false
	for _, poi := range s.pois {
		if poi.ID == item.POIID && poi.DestinationID == trip.DestinationID {
			valid = true
			break
		}
	}
	if !valid {
		return domain.Trip{}, ErrInvalidPOI
	}
	s.sequence++
	item.ID = fmt.Sprintf("item_%05d", s.sequence)
	trip.Items = append(trip.Items, item)
	trip.Version++
	trip.UpdatedAt = time.Now().UTC()
	s.trips[id] = trip
	return trip, nil
}

func (s *MemoryStore) ReplaceTripRoute(_ context.Context, owner, id string, expectedVersion int, stops []domain.RouteStop) (domain.Trip, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	trip, ok := s.trips[id]
	if !ok || s.owners[id] != owner {
		return domain.Trip{}, domain.ErrNotFound
	}
	if trip.Version != expectedVersion {
		return domain.Trip{}, domain.ErrVersionConflict
	}
	valid := make(map[string]bool)
	for _, poi := range s.pois {
		if poi.DestinationID == trip.DestinationID {
			valid[poi.ID] = true
		}
	}
	items, err := domain.BuildRoute(trip, stops, func(poiID string) bool { return valid[poiID] }, func() string {
		s.sequence++
		return fmt.Sprintf("item_%05d", s.sequence)
	})
	if err != nil {
		return domain.Trip{}, err
	}
	trip.Items = items
	trip.Version++
	trip.UpdatedAt = time.Now().UTC()
	s.trips[id] = trip
	return trip, nil
}

func (s *MemoryStore) Close() error { return nil }
