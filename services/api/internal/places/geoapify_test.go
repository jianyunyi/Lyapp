package places_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"github.com/travelverse/lyapp/services/api/internal/places"
)

type memoryCache struct {
	values map[string][]byte
}

func (m *memoryCache) GetBytes(_ context.Context, key string) ([]byte, bool, error) {
	value, ok := m.values[key]
	return value, ok, nil
}

func (m *memoryCache) SetBytes(_ context.Context, key string, value []byte, _ int) error {
	m.values[key] = value
	return nil
}

func TestGeoapifySearchNormalizesAndCaches(t *testing.T) {
	var calls int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&calls, 1)
		if r.URL.Path != "/v1/geocode/search" {
			t.Errorf("unexpected path %s", r.URL.Path)
		}
		if r.URL.Query().Get("apiKey") != "test-key" {
			t.Errorf("api key not forwarded")
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"results":[{"place_id":"p1","name":"京都","lat":35.0116,"lon":135.7681,"result_type":"city"}]}`))
	}))
	defer upstream.Close()

	cache := &memoryCache{values: map[string][]byte{}}
	provider, err := places.NewGeoapify("test-key", upstream.URL, cache)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		items, err := provider.Search(context.Background(), "京都", 5)
		if err != nil {
			t.Fatal(err)
		}
		if len(items) != 1 || items[0].Name != "京都" || items[0].SourceMeta.SourceType != "provider" {
			t.Fatalf("unexpected items: %+v", items)
		}
		if items[0].SourceMeta.ProviderAttribution == "" {
			t.Fatal("attribution must be present")
		}
	}
	if atomic.LoadInt32(&calls) != 1 {
		t.Fatalf("expected one upstream call, got %d", calls)
	}
}

func TestGeoapifyNearbyBuildsNormalizedCoordinates(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v2/places" {
			t.Errorf("unexpected path %s", r.URL.Path)
		}
		if r.URL.Query().Get("filter") == "" {
			t.Error("circle filter missing")
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"features":[{"properties":{"place_id":"p2","name":"清水寺"},"geometry":{"coordinates":[135.785,34.9949]}}]}`))
	}))
	defer upstream.Close()

	provider, err := places.NewGeoapify("test-key", upstream.URL, &memoryCache{values: map[string][]byte{}})
	if err != nil {
		t.Fatal(err)
	}
	items, err := provider.Nearby(context.Background(), "dest_kyoto", 34.9949, 135.785, 2000, "", 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 1 {
		t.Fatalf("items = %d", len(items))
	}
	if items[0].Coordinates.Lng != 135.785 || items[0].Coordinates.Lat != 34.9949 {
		t.Fatalf("coordinates not normalized: %+v", items[0].Coordinates)
	}
	if items[0].DestinationID != "dest_kyoto" {
		t.Fatalf("destination not attached")
	}
}

func TestGeoapifyErrorsAreClassified(t *testing.T) {
	cases := []struct {
		status int
		want   error
	}{
		{http.StatusUnauthorized, places.ErrNotConfigured},
		{http.StatusTooManyRequests, places.ErrRateLimited},
		{http.StatusBadGateway, places.ErrUnavailable},
	}
	for _, tc := range cases {
		upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(tc.status)
		}))
		provider, err := places.NewGeoapify("test-key", upstream.URL, &memoryCache{values: map[string][]byte{}})
		if err != nil {
			t.Fatal(err)
		}
		_, err = provider.Search(context.Background(), "京都", 5)
		if err == nil {
			t.Fatalf("status %d: expected error", tc.status)
		}
		if !places.IsUnavailable(err) {
			t.Fatalf("status %d: expected classified error, got %v", tc.status, err)
		}
		upstream.Close()
	}
}

func TestGeoapifyWithoutKeyDoesNotCallUpstream(t *testing.T) {
	provider, err := places.NewGeoapify("", "https://api.geoapify.com", &memoryCache{values: map[string][]byte{}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := provider.Search(context.Background(), "京都", 5); err == nil || !places.IsUnavailable(err) {
		t.Fatalf("expected not-configured error, got %v", err)
	}
}
