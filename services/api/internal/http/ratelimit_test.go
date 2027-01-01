package httpapi

import (
	"net/http/httptest"
	"testing"
	"time"

	"github.com/travelverse/lyapp/services/api/internal/cache"
)

func TestTileTrafficHasItsOwnBoundedAllowance(t *testing.T) {
	s := NewServer(nil).WithRateLimit(cache.NewMemoryClient(), 1, time.Minute)
	check := func(path string, want bool) {
		t.Helper()
		if allowed, err := s.allowRequest(httptest.NewRequest("GET", path, nil)); err != nil || allowed != want {
			t.Fatalf("%s allowed = %t, want %t, error = %v", path, allowed, want, err)
		}
	}
	for range 5 {
		check("/api/v1/map/tiles/0/0/0.png", true)
	}
	check("/api/v1/map/tiles/1/1/0.png", false)
	check("/api/v1/config/map", true)
	check("/api/v1/places/search?query=Kyoto", true)
}

func TestClientKeyOnlyUsesLocalProxy(t *testing.T) {
	r := httptest.NewRequest("GET", "/", nil)
	r.Header.Set("X-Forwarded-For", "192.0.2.4")
	r.Header.Set("X-Real-IP", "192.0.2.5")
	r.RemoteAddr = "192.0.2.6:9000"
	if got := clientKey(r); got != "192.0.2.6" {
		t.Errorf("external peer = %q", got)
	}
	r.RemoteAddr = "127.0.0.1:9000"
	if got := clientKey(r); got != "192.0.2.5" {
		t.Errorf("local proxy = %q", got)
	}
}
