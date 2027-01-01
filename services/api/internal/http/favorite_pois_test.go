package httpapi_test

import (
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"testing"

	"github.com/travelverse/lyapp/services/api/internal/domain"
	httpapi "github.com/travelverse/lyapp/services/api/internal/http"
	"github.com/travelverse/lyapp/services/api/internal/store"
)

func TestDestinationSearchMatchesLiteralPOIName(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	for query, expected := range map[string]string{" 清水寺 ": "dest_kyoto", "大稻": "dest_taipei", "%": ""} {
		w := perform(handler, "GET", "/api/v1/destinations?query="+url.QueryEscape(query), "", nil, "")
		var result struct{ Items []domain.Destination }
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &result) != nil {
			t.Fatalf("search %q: %d %s", query, w.Code, w.Body)
		}
		if (expected == "" && len(result.Items) != 0) || (expected != "" && (len(result.Items) != 1 || result.Items[0].ID != expected)) {
			t.Errorf("search %q returned %+v", query, result.Items)
		}
	}
}

func TestFavoritePOIsArePrivateAndIdempotent(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	const list = "/api/v1/favorites/pois"
	const path = list + "/poi_kyoto_001"
	w := perform(handler, "PUT", path, `{"saved":true}`, nil, "")
	if w.Code != 200 || len(w.Result().Cookies()) != 1 {
		t.Fatalf("first favorite = %d %s", w.Code, w.Body)
	}
	owner := w.Result().Cookies()[0]
	for _, trial := range []struct {
		path, body string
		status     int
	}{
		{path, `{"saved":true}`, 200},
		{path, `{}`, 400},
		{list + "/unknown", `{"saved":true}`, 404},
	} {
		if w := perform(handler, "PUT", trial.path, trial.body, owner, ""); w.Code != trial.status {
			t.Fatalf("favorite %s got %d", trial.body, w.Code)
		}
	}
	_, other := createOwnedTrip(t, handler)
	for _, cookie := range []*http.Cookie{nil, other} {
		if w := perform(handler, "GET", list, "", cookie, ""); w.Code != 200 || !strings.Contains(w.Body.String(), `"items":[]`) {
			t.Fatalf("foreign favorites = %d %s", w.Code, w.Body)
		}
		if w := perform(handler, "PUT", path, `{"saved":false}`, cookie, ""); w.Code != 200 {
			t.Fatalf("foreign removal = %d", w.Code)
		}
	}
	if w := perform(handler, "GET", list, "", owner, ""); w.Code != 200 || strings.Count(w.Body.String(), `"id":"poi_kyoto_001"`) != 1 {
		t.Fatalf("owner favorites = %d %s", w.Code, w.Body)
	}
	for range 2 {
		if w := perform(handler, "PUT", path, `{"saved":false}`, owner, ""); w.Code != 200 {
			t.Fatalf("favorite removal = %d", w.Code)
		}
	}
	if w := perform(handler, "GET", list, "", owner, ""); w.Code != 200 || !strings.Contains(w.Body.String(), `"items":[]`) {
		t.Fatalf("favorites after removal = %d %s", w.Code, w.Body)
	}
}
