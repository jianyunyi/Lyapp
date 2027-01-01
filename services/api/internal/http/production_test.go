package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/travelverse/lyapp/services/api/internal/domain"
	httpapi "github.com/travelverse/lyapp/services/api/internal/http"
	"github.com/travelverse/lyapp/services/api/internal/places"
	"github.com/travelverse/lyapp/services/api/internal/store"
)

func TestMapConfigIsKeylessAndAttributed(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	request := httptest.NewRequest(http.MethodGet, "/api/v1/config/map", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("map config status = %d", response.Code)
	}
	var config struct {
		Provider       string `json:"provider"`
		StyleURL       string `json:"style_url"`
		Attribution    string `json:"attribution"`
		SearchProvider string `json:"search_provider"`
	}
	if err := json.NewDecoder(response.Body).Decode(&config); err != nil {
		t.Fatal(err)
	}
	if config.Provider != "openfreemap" {
		t.Fatalf("provider = %q", config.Provider)
	}
	if config.SearchProvider != "off" {
		t.Fatalf("search provider without a configured client = %q", config.SearchProvider)
	}
	if config.StyleURL == "" || config.Attribution == "" {
		t.Fatalf("style url or attribution missing: %+v", config)
	}
	if bytes.Contains(response.Body.Bytes(), []byte("api_key")) || bytes.Contains(response.Body.Bytes(), []byte("apiKey")) {
		t.Fatal("map config must not expose provider keys")
	}
}

func TestMapTileWithoutKeyIsUnavailable(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	response := perform(handler, "GET", "/api/v1/map/tiles/1/0/0.png", "", nil, "")
	if response.Code != 503 || !bytes.Contains(response.Body.Bytes(), []byte("PROVIDER_NOT_CONFIGURED")) {
		t.Fatalf("unconfigured map returned %d %s", response.Code, response.Body)
	}
}

type fakePlaces struct {
	items []domain.POI
	err   error
}

func (f fakePlaces) Search(context.Context, string, int) ([]domain.POI, error) {
	return f.items, f.err
}

func (f fakePlaces) Nearby(context.Context, string, float64, float64, int, string, int) ([]domain.POI, error) {
	return f.items, f.err
}

func TestPlaceSearchRequiresTwoCharacters(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).WithPlaces(fakePlaces{}).Handler()
	request := httptest.NewRequest(http.MethodGet, "/api/v1/places/search?query=%E4%BA%AC", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusBadRequest {
		t.Fatalf("short query status = %d", response.Code)
	}
}

func TestPlaceSearchWithoutProviderIsExplicit(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	request := httptest.NewRequest(http.MethodGet, "/api/v1/places/search?query=%E4%BA%AC%E9%83%BD", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("unconfigured status = %d", response.Code)
	}
	var body struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body.Error.Code != "PROVIDER_NOT_CONFIGURED" {
		t.Fatalf("error code = %q", body.Error.Code)
	}
}

func TestPlaceErrorsReturnStableCodes(t *testing.T) {
	for _, tc := range []struct {
		err    error
		status int
		code   string
	}{
		{places.ErrRateLimited, 429, "RATE_LIMITED"},
		{places.ErrNotConfigured, 503, "PROVIDER_NOT_CONFIGURED"},
		{places.ErrUnavailable, 502, "PROVIDER_UNAVAILABLE"},
		{errors.New("private provider detail"), 500, "PROVIDER_ERROR"},
	} {
		t.Run(tc.code, func(t *testing.T) {
			handler := httpapi.NewServer(store.NewMemoryStore()).WithPlaces(fakePlaces{err: tc.err}).Handler()
			for _, path := range []string{
				"/api/v1/places/search?query=%E4%BA%AC%E9%83%BD",
				"/api/v1/places/nearby?lat=35&lng=135",
			} {
				response := perform(handler, http.MethodGet, path, "", nil, "")
				var body struct {
					Error struct {
						Code string `json:"code"`
					} `json:"error"`
				}
				if response.Code != tc.status || json.Unmarshal(response.Body.Bytes(), &body) != nil ||
					body.Error.Code != tc.code || bytes.Contains(response.Body.Bytes(), []byte("private provider detail")) {
					t.Errorf("%s returned %d %s", path, response.Code, response.Body)
				}
			}
		})
	}
}

func TestPlaceSearchReturnsNormalizedItems(t *testing.T) {
	item := domain.POI{ID: "geo_x", Name: "清水寺", Category: "景点", Coordinates: domain.Coordinates{Lat: 34.9949, Lng: 135.785}, SourceMeta: domain.SourceMeta{SourceType: "provider", FreshnessStatus: "fresh"}}
	handler := httpapi.NewServer(store.NewMemoryStore()).WithPlaces(fakePlaces{items: []domain.POI{item}}).Handler()
	request := httptest.NewRequest(http.MethodGet, "/api/v1/places/search?query=%E6%B8%85%E6%B0%B4%E5%AF%BA", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d", response.Code)
	}
	var body struct {
		Items []struct {
			ID         string `json:"id"`
			Name       string `json:"name"`
			SourceMeta struct {
				SourceType string `json:"source_type"`
			} `json:"source_meta"`
		} `json:"items"`
	}
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) != 1 || body.Items[0].Name != "清水寺" {
		t.Fatalf("unexpected items: %+v", body.Items)
	}
}

func TestNearbyRejectsInvalidCoordinates(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).WithPlaces(fakePlaces{}).Handler()
	request := httptest.NewRequest(http.MethodGet, "/api/v1/places/nearby?lat=abc&lng=135", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusBadRequest {
		t.Fatalf("invalid coordinate status = %d", response.Code)
	}
}

type fixedLimiter struct {
	allowed bool
	err     error
}

func (f fixedLimiter) Allow(context.Context, string, int, time.Duration) (bool, error) {
	return f.allowed, f.err
}

func TestRateLimitIsEnforced(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).WithHealthCheck(nil).WithRateLimit(fixedLimiter{allowed: false}, 1, time.Minute).Handler()
	request := httptest.NewRequest(http.MethodGet, "/api/v1/destinations", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusTooManyRequests {
		t.Fatalf("rate limited status = %d", response.Code)
	}
}

func TestRateLimiterOutageKeepsCatalogueAvailable(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).
		WithPlaces(fakePlaces{}).
		WithRateLimit(fixedLimiter{err: errors.New("redis offline")}, 1, time.Minute).
		Handler()
	for _, tc := range []struct {
		method, path string
		status       int
	}{
		{http.MethodGet, "/api/v1/destinations", http.StatusOK},
		{http.MethodPost, tripsPath, http.StatusServiceUnavailable},
		{http.MethodGet, "/api/v1/places/search?query=Kyoto", http.StatusServiceUnavailable},
		{http.MethodGet, "/api/v1/places/nearby?lat=35&lng=135", http.StatusServiceUnavailable},
		{http.MethodGet, "/api/v1/map/tiles/0/0/0.png", http.StatusServiceUnavailable},
	} {
		response := perform(handler, tc.method, tc.path, tripBody, nil, "")
		if response.Code != tc.status {
			t.Errorf("%s %s returned %d, want %d", tc.method, tc.path, response.Code, tc.status)
		}
		if tc.status == http.StatusServiceUnavailable &&
			(!bytes.Contains(response.Body.Bytes(), []byte(`"code":"DEPENDENCY_UNAVAILABLE"`)) ||
				bytes.Contains(response.Body.Bytes(), []byte("redis offline"))) {
			t.Errorf("%s %s returned %s", tc.method, tc.path, response.Body)
		}
	}
}

func TestAddItemRequiresIfMatch(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	body := bytes.NewBufferString(`{"day_index":1,"poi_id":"poi_kyoto_001"}`)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/trips/trip_00001/items", body)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusPreconditionRequired {
		t.Fatalf("missing If-Match status = %d", response.Code)
	}
}

func TestTripResponseCarriesETag(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	body := bytes.NewBufferString(`{"title":"京都周末","destination_id":"dest_kyoto","member_count":1,"currency":"CNY","budget_total_minor":300000}`)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/trips", body)
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusCreated {
		t.Fatalf("create status = %d", response.Code)
	}
	if etag := response.Header().Get("ETag"); etag != `"1"` {
		t.Fatalf("ETag = %q", etag)
	}
	if response.Header().Get("X-Trace-Id") == "" {
		t.Fatal("trace id header missing")
	}
}
