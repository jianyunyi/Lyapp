package main

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/travelverse/lyapp/services/api/internal/config"
	"github.com/travelverse/lyapp/services/api/internal/domain"
)

// Only point TRAVELVERSE_TEST_DATABASE_URL at a disposable PostGIS database.
func TestPostgresCatalogAndGuestData(t *testing.T) {
	dsn := os.Getenv("TRAVELVERSE_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set TRAVELVERSE_TEST_DATABASE_URL to run the PostGIS integration test")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	owner := uuid.NewString()
	var tripID string
	for i := range 2 {
		s, ping, err := newStore(ctx, config.Config{DatabaseURL: dsn, SeedCatalog: true})
		if err != nil {
			t.Fatal(err)
		}
		defer s.Close()
		if err := ping(ctx); err != nil {
			t.Fatal(err)
		}
		_, pois, err := s.GetDestination(ctx, "dest_kyoto")
		if err != nil || len(pois) != 2 {
			t.Fatalf("expected two seeded Kyoto POIs, got %d, err = %v", len(pois), err)
		}
		matches, err := s.SearchDestinations(ctx, " 清水寺 ")
		if err != nil || len(matches) != 1 || matches[0].ID != "dest_kyoto" {
			t.Fatalf("POI search: %+v, %v", matches, err)
		}
		if i == 0 {
			const poi = "poi_kyoto_001"
			trip, err := s.CreateTrip(ctx, owner, "持久化验收", "dest_kyoto", 3, 2, "CNY", 90000, []string{poi})
			if err != nil {
				t.Fatal(err)
			}
			tripID = trip.ID
			actual := false
			expenses := []domain.Expense{{Title: "车票", Category: "transport", AmountMinor: 2099, IsEstimate: &actual}}
			if _, err := s.ReplaceExpenses(ctx, owner, tripID, 1, expenses); err != nil {
				t.Fatal(err)
			}
			for range 2 {
				if err := s.SetFavoritePOI(ctx, owner, poi, true); err != nil {
					t.Fatal(err)
				}
			}
			continue
		}
		trips, err := s.ListTrips(ctx, owner)
		if err != nil || len(trips) != 1 || trips[0].ID != tripID || len(trips[0].Items) != 1 {
			t.Fatalf("reopened trips: %+v, %v", trips, err)
		}
		budget, err := s.GetBudget(ctx, owner, tripID)
		if err != nil || budget.Version != 2 || budget.LimitMinor != 90000 || len(budget.Expenses) != 1 || budget.Expenses[0].AmountMinor != 2099 {
			t.Fatalf("reopened budget: %+v, %v", budget, err)
		}
		favorites, err := s.ListFavoritePOIs(ctx, owner)
		if err != nil || len(favorites) != 1 || favorites[0].ID != "poi_kyoto_001" {
			t.Fatalf("reopened favorites: %+v, %v", favorites, err)
		}
		favorites, err = s.ListFavoritePOIs(ctx, uuid.NewString())
		if err != nil || len(favorites) != 0 {
			t.Fatalf("foreign favorites: %+v, %v", favorites, err)
		}
	}
}
