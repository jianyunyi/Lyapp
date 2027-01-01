package httpapi_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/travelverse/lyapp/services/api/internal/domain"
	httpapi "github.com/travelverse/lyapp/services/api/internal/http"
	"github.com/travelverse/lyapp/services/api/internal/store"
)

func perform(handler http.Handler, method, path, body string, cookie *http.Cookie, version string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if cookie != nil {
		req.AddCookie(cookie)
	}
	if version != "" {
		req.Header.Set("If-Match", version)
	}
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, req)
	return w
}

const tripBody = `{"title":"京都","destination_id":"dest_kyoto"}`
const itemBody = `{"day_index":1,"poi_id":"poi_kyoto_001"}`
const tripsPath = "/api/v1/trips"

func createOwnedTrip(t *testing.T, handler http.Handler) (string, *http.Cookie) {
	t.Helper()
	w := perform(handler, "POST", tripsPath, tripBody, nil, "")
	cookies := w.Result().Cookies()
	var trip domain.Trip
	if w.Code != 201 || json.Unmarshal(w.Body.Bytes(), &trip) != nil || trip.ID == "" || len(cookies) != 1 {
		t.Fatalf("expected new private trip and guest cookie, got HTTP %d and %d cookies", w.Code, len(cookies))
	}
	if !cookies[0].HttpOnly || cookies[0].SameSite != http.SameSiteLaxMode || cookies[0].MaxAge <= 0 || strings.Contains(w.Body.String(), cookies[0].Value) {
		t.Fatal("guest cookie must be persistent and private")
	}
	return tripsPath + "/" + trip.ID, cookies[0]
}

func TestTripGuestIsolation(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	path, alice := createOwnedTrip(t, handler)
	_, bob := createOwnedTrip(t, handler)
	for _, other := range []*http.Cookie{bob, nil} {
		if w := perform(handler, "GET", path, "", other, ""); w.Code != 404 {
			t.Errorf("foreign read = %d", w.Code)
		}
		if w := perform(handler, "POST", path+"/items", itemBody, other, "1"); w.Code != 404 {
			t.Errorf("foreign update = %d", w.Code)
		}
		if w := perform(handler, "GET", tripsPath, "", other, ""); w.Code != 200 || strings.Contains(w.Body.String(), strings.TrimPrefix(path, tripsPath+"/")) {
			t.Error("foreign trip visible in list")
		}
	}
	if w := perform(handler, "POST", path+"/items", itemBody, alice, `"1"`); w.Code != 200 || w.Header().Get("ETag") != `"2"` {
		t.Fatalf("owner update = %d", w.Code)
	}
	if w := perform(handler, "GET", path, "", alice, ""); w.Code != 200 || w.Header().Get("Cache-Control") != "no-store" {
		t.Error("owner should receive a private, non-cacheable trip")
	}
}

func TestRejectInvalidTripWrites(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	for _, body := range []string{tripBody + `{}`, `{"title":"test","destination_id":"dest_kyoto","currency":"EURR"}`, `{"title":"test","destination_id":"dest_kyoto","member_count":3000000000}`} {
		if w := perform(handler, "POST", tripsPath, body, nil, ""); w.Code != 400 {
			t.Errorf("invalid trip accepted: %s", body)
		}
	}
	path, cookie := createOwnedTrip(t, handler)
	for _, tc := range []struct{ version, body string }{
		{"1x", itemBody}, {`"1`, itemBody}, {"1", `{"day_index":2,"poi_id":"poi_kyoto_001"}`},
		{"1", `{"day_index":1,"poi_id":"poi_taipei_001"}`},
		{"1", `{"day_index":1,"poi_id":"poi_kyoto_001","planned_start":"25:10"}`},
	} {
		if w := perform(handler, "POST", path+"/items", tc.body, cookie, tc.version); w.Code != 400 {
			t.Errorf("invalid item got %d for %+v", w.Code, tc)
		}
	}
	if w := perform(handler, "GET", path, "", cookie, ""); w.Header().Get("ETag") != `"1"` {
		t.Fatal("invalid update changed trip version")
	}
}

func TestInvalidCoordinatesAndRequestBoundaries(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).WithPlaces(fakePlaces{}).Handler()
	for _, query := range []string{"lat=NaN&lng=1", "lat=91&lng=0", "lat=1&lng=-185", "lat=1&lng=1&limit=0"} {
		if w := perform(handler, "GET", "/api/v1/places/nearby?"+query, "", nil, ""); w.Code != 400 {
			t.Errorf("invalid coordinates %s got %d", query, w.Code)
		}
	}
	w := perform(handler, "POST", tripsPath, strings.Repeat(" ", 70000)+tripBody, nil, "")
	if w.Code != 413 {
		t.Errorf("oversized request = %d", w.Code)
	}
	r := httptest.NewRequest("POST", tripsPath, strings.NewReader(tripBody))
	r.Header.Set("Sec-Fetch-Site", "cross-site")
	w = httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != 403 {
		t.Errorf("cross-origin write = %d", w.Code)
	}
}

func TestHealthProbeUnaffectedByRateLimit(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).WithRateLimit(fixedLimiter{allowed: false}, 1, time.Minute).Handler()
	if w := perform(handler, "GET", "/api/v1/health", "", nil, ""); w.Code != 200 {
		t.Fatalf("health probe = %d", w.Code)
	}
}

func TestProductionCookieAndProxy(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).WithProduction(true).Handler()
	_, cookie := createOwnedTrip(t, handler)
	if !cookie.Secure || !strings.HasPrefix(cookie.Name, "__Host-") || cookie.Path != "/" || cookie.Domain != "" {
		t.Fatal("expected a host-only secure production cookie")
	}
}
