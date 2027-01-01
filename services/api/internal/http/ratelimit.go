package httpapi

import (
	"context"
	"net"
	"net/http"
	"strings"
	"time"
)

// RateLimiter is the edge request guard. Redis backs this in production; the
// in-memory implementation is only for local development and tests.
type RateLimiter interface {
	Allow(ctx context.Context, key string, limit int, window time.Duration) (bool, error)
}

type rateLimitOptions struct {
	limiter RateLimiter
	limit   int
	window  time.Duration
}

func (s *Server) WithRateLimit(limiter RateLimiter, limit int, window time.Duration) *Server {
	s.rateLimit = &rateLimitOptions{limiter: limiter, limit: limit, window: window}
	return s
}

func (s *Server) allowRequest(r *http.Request) (bool, error) {
	if s.rateLimit == nil || s.rateLimit.limiter == nil {
		return true, nil
	}
	// Bound the number of counters per client even for dynamic trip IDs.
	group := "read"
	limit := s.rateLimit.limit
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		group = "write"
	} else if strings.HasPrefix(r.URL.Path, tilePrefix) {
		// A single map viewport needs many tiles. Panning must not throttle other APIs.
		group = "tiles"
		limit *= 5
	} else if r.URL.Path == "/api/v1/places/search" || r.URL.Path == "/api/v1/places/nearby" {
		group = "places"
	}
	key := "travelverse:ratelimit:" + clientKey(r) + ":" + group
	allowed, err := s.rateLimit.limiter.Allow(r.Context(), key, limit, s.rateLimit.window)
	if err != nil && group == "read" {
		return true, nil
	}
	return allowed, err
}

func clientKey(r *http.Request) string {
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		// The bundled Caddy config overwrites X-Real-IP on every request.
		if net.ParseIP(host).IsLoopback() {
			if peer := net.ParseIP(r.Header.Get("X-Real-IP")); peer != nil {
				return peer.String()
			}
		}
		return host
	}
	return r.RemoteAddr
}
