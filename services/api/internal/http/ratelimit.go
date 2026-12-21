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

func (s *Server) allowRequest(r *http.Request) bool {
	if s.rateLimit == nil || s.rateLimit.limiter == nil {
		return true
	}
	key := "ratelimit:" + clientKey(r) + ":" + r.URL.Path
	allowed, err := s.rateLimit.limiter.Allow(r.Context(), key, s.rateLimit.limit, s.rateLimit.window)
	if err != nil {
		// Fail open: a cache outage must not block reads.
		return true
	}
	return allowed
}

func clientKey(r *http.Request) string {
	if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
		if comma := strings.IndexByte(forwarded, ','); comma >= 0 {
			return strings.TrimSpace(forwarded[:comma])
		}
		return strings.TrimSpace(forwarded)
	}
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return host
	}
	return r.RemoteAddr
}
