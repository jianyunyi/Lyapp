package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/travelverse/lyapp/services/api/internal/cache"
	"github.com/travelverse/lyapp/services/api/internal/config"
	httpapi "github.com/travelverse/lyapp/services/api/internal/http"
	"github.com/travelverse/lyapp/services/api/internal/store"
)

func TestGeoapifyMap(t *testing.T) {
	const key = "test key+&"
	var calls atomic.Int32
	png := []byte("\x89PNG\r\n\x1a\nfixture")
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if r.URL.Query().Get("apiKey") != key || len(r.URL.Query()) != 1 {
			t.Error("expected only the server API key")
		}
		switch r.URL.Path {
		case "/v1/tile/osm-bright/2/3/1.png":
			w.Header().Set("Content-Type", "image/png")
			w.Write(png)
		case "/v1/tile/osm-bright/2/0/0.png":
			http.Error(w, key, 429)
		case "/v1/tile/osm-bright/2/1/1.png":
			http.Error(w, key, 403)
		case "/v1/tile/osm-bright/2/2/2.png":
			w.Header().Set("Content-Type", "image/png")
			w.Write([]byte(key))
		default:
			t.Errorf("unexpected tile path %s", r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	defer upstream.Close()
	t.Setenv("TRAVELVERSE_ENV", "development")
	t.Setenv("TRAVELVERSE_PLACES_PROVIDER", "geoapify")
	t.Setenv("GEOAPIFY_API_KEY", key)
	t.Setenv("GEOAPIFY_MAPS_BASE_URL", upstream.URL)
	t.Setenv("GEOAPIFY_BASE_URL", "http://127.0.0.1:1")
	cfg, err := config.Load()
	if err != nil {
		t.Fatal(err)
	}
	backend := cache.NewMemoryClient()
	handler := httpapi.NewServer(store.NewMemoryStore()).WithPlaces(newPlaces(cfg, backend)).
		WithMapTiles(newMapTiles(cfg), cfg.MapStyleURL).WithRateLimit(backend, 60, cfg.RateWindow).Handler()
	get := func(path string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if strings.Contains(w.Body.String(), key) || strings.Contains(w.Body.String(), "apiKey") {
			t.Fatal("provider credentials reached client")
		}
		return w
	}
	configResponse := get("/api/v1/config/map")
	var public map[string]string
	if json.Unmarshal(configResponse.Body.Bytes(), &public) != nil ||
		public["provider"] != "geoapify" || public["search_provider"] != "geoapify" ||
		public["tile_url"] != "/api/v1/map/tiles/{z}/{x}/{y}.png" || !strings.Contains(public["attribution"], "Geoapify") {
		t.Errorf("unexpected map config %s", configResponse.Body)
	}
	const base = "/api/v1/map/tiles/"
	w := get(base + "2/3/1.png?apiKey=ignored")
	if w.Code != 200 || w.Header().Get("Content-Type") != "image/png" || !bytes.Equal(w.Body.Bytes(), png) ||
		!strings.Contains(w.Header().Get("Cache-Control"), "max-age=") {
		t.Fatalf("tile after config request returned %d, %v", w.Code, w.Header())
	}
	for path, status := range map[string]int{
		"2/0/0.png": 429, "2/1/1.png": 503, "2/2/2.png": 502,
		"21/0/0.png": 400, "1/2/0.png": 400, "1/0/2.png": 400, "0/0/-1.png": 400,
		"x/1/1.png": 400, "1/1/1.jpg": 400, "1/1/1": 400,
	} {
		if w := get(base + path); w.Code != status || w.Header().Get("Cache-Control") != "no-store" {
			t.Errorf("%s returned %d, want %d and no-store", path, w.Code, status)
		}
	}
	if calls.Load() != 4 {
		t.Errorf("got %d upstream calls, want 4", calls.Load())
	}
}
