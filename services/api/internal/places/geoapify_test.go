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
		params := r.URL.Query()
		if params.Get("apiKey") != "test-key" || params.Get("text") != "京都" || params.Get("format") != "json" || params.Get("limit") != "5" || params.Get("lang") != "zh" {
			t.Error("expected API key, search text, JSON format, result limit and language")
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"results":[
			{"place_id":"p1","name":"京都","formatted":"日本京都府京都市","lat":35.0116,"lon":135.7681,"result_type":"city"},
			{"place_id":"p2","formatted":"东经零度测试点","lat":42,"lon":0},
			{"place_id":"missing-lon","name":"无经度","lat":35},
			{"place_id":"invalid-lat","name":"纬度越界","lat":91,"lon":135}
		]}`))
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
		if len(items) != 2 || items[0].Name != "京都" || items[0].Address != "日本京都府京都市" || items[0].SourceMeta.SourceType != "provider" {
			t.Fatalf("unexpected items: %+v", items)
		}
		if items[1].Name != "东经零度测试点" || items[1].Coordinates.Lat != 42 || items[1].Coordinates.Lng != 0 {
			t.Fatalf("expected the formatted address and a valid zero longitude, got %+v", items[1])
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
	var calls atomic.Int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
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
	for _, destinationID := range []string{"dest_other", ""} {
		items, err := provider.Nearby(context.Background(), destinationID, 34.9949, 135.785, 2000, "", 10)
		if err != nil || len(items) != 1 || items[0].DestinationID != destinationID {
			t.Fatalf("nearby request for %q got %+v, err = %v", destinationID, items, err)
		}
	}
	if got := calls.Load(); got != 1 {
		t.Fatalf("expected nearby cache to serve later requests, got %d upstream calls", got)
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
