package repository

import (
	"context"

	"github.com/travelverse/lyapp/services/api/internal/domain"
)

// Store is the persistence boundary used by HTTP handlers. Provider SDKs and
// their response types must stay outside this package.
type Store interface {
	SearchDestinations(ctx context.Context, query string) ([]domain.Destination, error)
	GetDestination(ctx context.Context, id string) (domain.Destination, []domain.POI, error)
	ListFavoritePOIs(ctx context.Context, owner string) ([]domain.POI, error)
	SetFavoritePOI(ctx context.Context, owner, id string, saved bool) error
	CreateTrip(ctx context.Context, owner, title, destinationID string, durationDays, memberCount int, currency string, budget int64, initialPOIIDs []string) (domain.Trip, error)
	ListTrips(ctx context.Context, owner string) ([]domain.Trip, error)
	GetTrip(ctx context.Context, owner, id string) (domain.Trip, error)
	AddTripItem(ctx context.Context, owner, id string, expectedVersion int, item domain.TripItem) (domain.Trip, error)
	ReplaceTripRoute(ctx context.Context, owner, id string, expectedVersion int, stops []domain.RouteStop) (domain.Trip, error)
	GetBudget(ctx context.Context, owner, id string) (domain.Budget, error)
	ReplaceExpenses(ctx context.Context, owner, id string, expectedVersion int, expenses []domain.Expense) (domain.Budget, error)
	Close() error
}
