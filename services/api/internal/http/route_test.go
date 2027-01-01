package httpapi_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/travelverse/lyapp/services/api/internal/domain"
	httpapi "github.com/travelverse/lyapp/services/api/internal/http"
	"github.com/travelverse/lyapp/services/api/internal/store"
)

func TestReplaceTripRoute(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	send := func(method, path, version, body string, guest *http.Cookie, status int) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		if guest != nil {
			r.AddCookie(guest)
		}
		if version != "" {
			r.Header.Set("If-Match", version)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s %s: status %d, want %d: %s", method, path, w.Code, status, w.Body)
		}
		return w
	}
	readTrip := func(w *httptest.ResponseRecorder) domain.Trip {
		t.Helper()
		var trip domain.Trip
		if err := json.Unmarshal(w.Body.Bytes(), &trip); err != nil {
			t.Fatal(err)
		}
		return trip
	}
	w := send("POST", "/api/v1/trips", "", `{"title":"京都行程","destination_id":"dest_kyoto","duration_days":3,"initial_poi_ids":["poi_kyoto_001"]}`, nil, 201)
	guest := w.Result().Cookies()[0]
	base := "/api/v1/trips/" + readTrip(w).ID
	trip := readTrip(send("POST", base+"/items", "1", `{"day_index":1,"poi_id":"poi_kyoto_002","planned_start":"09:30","transport_mode":"walk","note":"早一点到"}`, guest, 200))
	keep := trip.Items[1]
	stops := []domain.RouteStop{
		{DayIndex: 2, POIID: "poi_kyoto_001"},
		{ID: keep.ID, DayIndex: 2, POIID: keep.POIID},
		{DayIndex: 1, POIID: "poi_kyoto_002"},
	}
	payload := func(items []domain.RouteStop) string {
		data, err := json.Marshal(map[string]any{"items": items})
		if err != nil {
			t.Fatal(err)
		}
		return string(data)
	}
	send("PUT", base+"/route", "", payload(stops), guest, 428)
	send("PUT", base+"/route", `"2"`, payload(stops), nil, 404)
	send("PUT", base+"/route", `"2"`, `{"items":null}`, guest, 400)
	send("PUT", base+"/route", `"2"`, payload([]domain.RouteStop{{DayIndex: 1, POIID: "poi_missing"}}), guest, 400)
	send("PUT", base+"/route", `"2"`, payload([]domain.RouteStop{{DayIndex: 4, POIID: keep.POIID}}), guest, 400)
	send("PUT", base+"/route", `"2"`, payload([]domain.RouteStop{stops[1], stops[1]}), guest, 400)
	unchanged := readTrip(send("GET", base, "", "", guest, 200))
	if unchanged.Version != 2 || len(unchanged.Items) != 2 || unchanged.Items[1] != keep {
		t.Fatalf("invalid edit changed trip: %+v", unchanged)
	}
	w = send("PUT", base+"/route", `"2"`, payload(stops), guest, 200)
	saved := readTrip(w)
	keep.DayIndex = 2
	if w.Header().Get("ETag") != `"3"` || saved.Version != 3 || len(saved.Items) != 3 ||
		saved.Items[0].DayIndex != 1 || saved.Items[1].POIID != "poi_kyoto_001" ||
		saved.Items[1].ID == trip.Items[0].ID || saved.Items[2] != keep {
		t.Fatalf("invalid saved route: %+v", saved)
	}
	send("PUT", base+"/route", "2", `{"items":[]}`, guest, 409)
	read := readTrip(send("GET", base, "", "", guest, 200))
	if read.Version != 3 || len(read.Items) != 3 || read.Items[2] != keep {
		t.Fatalf("invalid read-back: %+v", read)
	}
	cleared := readTrip(send("PUT", base+"/route", "3", `{"items":[]}`, guest, 200))
	if cleared.Version != 4 || cleared.Items == nil || len(cleared.Items) != 0 {
		t.Fatalf("invalid empty route: %+v", cleared)
	}
}
