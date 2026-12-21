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
	CreateTrip(ctx context.Context, title, destinationID string, memberCount int, currency string, budget int64, initialPOIIDs []string) (domain.Trip, error)
	GetTrip(ctx context.Context, id string) (domain.Trip, error)
	AddTripItem(ctx context.Context, id string, expectedVersion int, item domain.TripItem) (domain.Trip, error)
	Close() error
}
