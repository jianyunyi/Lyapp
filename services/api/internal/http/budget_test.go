package httpapi_test

import (
	"encoding/json"
	"testing"

	"github.com/travelverse/lyapp/services/api/internal/domain"
	httpapi "github.com/travelverse/lyapp/services/api/internal/http"
	"github.com/travelverse/lyapp/services/api/internal/store"
)

func TestBudgetLifecycle(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	trip, owner := createOwnedTrip(t, handler)
	_, visitor := createOwnedTrip(t, handler)
	path := trip + "/budget"
	body := `{"expenses":[{"title":"  地铁  ","category":"transport","amount_minor":2525,"is_estimate":false}]}`
	if w := perform(handler, "GET", path, "", owner, ""); w.Code != 200 || w.Header().Get("ETag") != `"1"` {
		t.Fatalf("initial budget = %d %s", w.Code, w.Body)
	}
	for _, input := range []string{`{}`, `{"expenses":null}`, `{"expenses":[{"title":"A","category":"food","amount_minor":0,"is_estimate":false}]}`, `{"expenses":[{"title":"A","category":"food","amount_minor":1}]}`, `{"expenses":[{"title":"A","category":"bad","amount_minor":1,"is_estimate":true}]}`} {
		if w := perform(handler, "PUT", path, input, owner, "1"); w.Code != 400 {
			t.Fatalf("invalid budget = %d %s", w.Code, w.Body)
		}
	}
	for _, method := range []string{"GET", "PUT"} {
		if w := perform(handler, method, path, body, visitor, "1"); w.Code != 404 {
			t.Fatalf("foreign %s = %d", method, w.Code)
		}
	}
	if w := perform(handler, "PUT", path, body, owner, ""); w.Code != 428 {
		t.Fatalf("write without version = %d", w.Code)
	}
	if w := perform(handler, "PUT", path, body, owner, "1"); w.Code != 200 || w.Header().Get("ETag") != `"2"` {
		t.Fatalf("save budget = %d %s", w.Code, w.Body)
	}
	if w := perform(handler, "PUT", path, `{"expenses":[]}`, owner, "1"); w.Code != 409 {
		t.Fatalf("stale save = %d", w.Code)
	}
	w := perform(handler, "GET", path, "", owner, "")
	var saved domain.Budget
	if err := json.Unmarshal(w.Body.Bytes(), &saved); err != nil || saved.Version != 2 || len(saved.Expenses) != 1 || saved.Expenses[0].Title != "地铁" || saved.Expenses[0].AmountMinor != 2525 || *saved.Expenses[0].IsEstimate {
		t.Fatalf("unexpected saved budget: %+v; %v", saved, err)
	}
	if w := perform(handler, "GET", trip, "", owner, ""); w.Header().Get("ETag") != `"1"` {
		t.Fatal("budget change affected route version")
	}
	if w := perform(handler, "PUT", path, `{"expenses":[]}`, owner, "2"); w.Code != 200 || w.Header().Get("ETag") != `"3"` {
		t.Fatalf("clear budget = %d %s", w.Code, w.Body)
	}
}
