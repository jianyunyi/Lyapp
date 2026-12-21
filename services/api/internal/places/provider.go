package places

import (
	"context"
	"errors"

	"github.com/travelverse/lyapp/services/api/internal/domain"
)

var (
	ErrNotConfigured = errors.New("places provider is not configured")
	ErrRateLimited   = errors.New("places provider rate limit reached")
	ErrUnavailable   = errors.New("places provider unavailable")
)

// Provider returns normalized domain POIs only. Callers must not depend on
// supplier response fields.
type Provider interface {
	Search(ctx context.Context, query string, limit int) ([]domain.POI, error)
	Nearby(ctx context.Context, destinationID string, lat, lng float64, radius int, category string, limit int) ([]domain.POI, error)
}

type Cache interface {
	GetBytes(ctx context.Context, key string) ([]byte, bool, error)
	SetBytes(ctx context.Context, key string, value []byte, ttlSeconds int) error
}
