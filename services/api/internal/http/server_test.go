package httpapi_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	httpapi "github.com/travelverse/lyapp/services/api/internal/http"
	"github.com/travelverse/lyapp/services/api/internal/store"
)

func TestCoreVerticalSlice(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	request := httptest.NewRequest(http.MethodGet, "/api/v1/destinations?query=京都", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("search status = %d", response.Code)
	}
	var search struct {
		Items []map[string]any `json:"items"`
	}
	if err := json.NewDecoder(response.Body).Decode(&search); err != nil {
		t.Fatal(err)
	}
	if len(search.Items) != 1 {
		t.Fatalf("search items = %d", len(search.Items))
	}

	body := bytes.NewBufferString(`{"title":"京都周末","destination_id":"dest_kyoto","member_count":2,"currency":"CNY","budget_total_minor":300000}`)
	request = httptest.NewRequest(http.MethodPost, "/api/v1/trips", body)
	request.Header.Set("Content-Type", "application/json")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusCreated {
		t.Fatalf("create trip status = %d", response.Code)
	}
	var trip struct {
		ID      string `json:"id"`
		Version int    `json:"version"`
	}
	if err := json.NewDecoder(response.Body).Decode(&trip); err != nil {
		t.Fatal(err)
	}
	if trip.ID == "" || trip.Version != 1 {
		t.Fatalf("unexpected trip %+v", trip)
	}
	guest := response.Result().Cookies()[0]

	body = bytes.NewBufferString(`{"day_index":1,"poi_id":"poi_kyoto_001"}`)
	request = httptest.NewRequest(http.MethodPost, "/api/v1/trips/"+trip.ID+"/items", body)
	request.AddCookie(guest)
	request.Header.Set("If-Match", "1")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("add item status = %d", response.Code)
	}

	body = bytes.NewBufferString(`{"day_index":1,"poi_id":"poi_kyoto_002"}`)
	request = httptest.NewRequest(http.MethodPost, "/api/v1/trips/"+trip.ID+"/items", body)
	request.AddCookie(guest)
	request.Header.Set("If-Match", "1")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusConflict {
		t.Fatalf("conflict status = %d", response.Code)
	}
}

func TestCreateTripIncludesInitialPOIsAtomically(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	body := bytes.NewBufferString(`{"title":"京都周末","destination_id":"dest_kyoto","member_count":1,"currency":"CNY","budget_total_minor":300000,"initial_poi_ids":["poi_kyoto_001","poi_kyoto_002"]}`)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/trips", body)
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusCreated {
		t.Fatalf("create trip status = %d", response.Code)
	}
	var trip struct {
		Version       int    `json:"version"`
		DestinationID string `json:"destination_id"`
		Items         []struct {
			POIID string `json:"poi_id"`
		} `json:"items"`
	}
	if err := json.NewDecoder(response.Body).Decode(&trip); err != nil {
		t.Fatal(err)
	}
	if trip.Version != 1 || len(trip.Items) != 2 || trip.DestinationID != "dest_kyoto" {
		t.Fatalf("initial trip should retain destination and two POIs in one version, got destination=%q version=%d items=%d", trip.DestinationID, trip.Version, len(trip.Items))
	}
}

func TestCreateTripDefaultsDurationAndListsTrip(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	body := bytes.NewBufferString(`{"title":"京都周末","destination_id":"dest_kyoto","member_count":2,"currency":"CNY","budget_total_minor":300000}`)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/trips", body)
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusCreated {
		t.Fatalf("create trip status = %d, body = %s", response.Code, response.Body.String())
	}

	var created struct {
		ID           string `json:"id"`
		DurationDays int    `json:"duration_days"`
	}
	if err := json.NewDecoder(response.Body).Decode(&created); err != nil {
		t.Fatal(err)
	}
	if created.DurationDays != 1 {
		t.Fatalf("default duration_days = %d, want 1", created.DurationDays)
	}

	request = httptest.NewRequest(http.MethodGet, "/api/v1/trips", nil)
	request.AddCookie(response.Result().Cookies()[0])
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("list trips status = %d, body = %s", response.Code, response.Body.String())
	}
	var listed struct {
		Items []struct {
			ID           string `json:"id"`
			DurationDays int    `json:"duration_days"`
			Items        []any  `json:"items"`
		} `json:"items"`
	}
	if err := json.NewDecoder(response.Body).Decode(&listed); err != nil {
		t.Fatal(err)
	}
	if len(listed.Items) != 1 || listed.Items[0].ID != created.ID || listed.Items[0].DurationDays != 1 {
		t.Fatalf("listed trips = %+v, want created trip %q with duration 1", listed.Items, created.ID)
	}
}

func TestCreateTripValidatesDurationMembersAndBudget(t *testing.T) {
	tests := []struct {
		name string
		body string
	}{
		{name: "duration below range", body: `{"title":"Trip","destination_id":"dest_kyoto","duration_days":0}`},
		{name: "duration above range", body: `{"title":"Trip","destination_id":"dest_kyoto","duration_days":15}`},
		{name: "member count is zero", body: `{"title":"Trip","destination_id":"dest_kyoto","member_count":0}`},
		{name: "member count is negative", body: `{"title":"Trip","destination_id":"dest_kyoto","member_count":-1}`},
		{name: "budget is negative", body: `{"title":"Trip","destination_id":"dest_kyoto","budget_total_minor":-1}`},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
			request := httptest.NewRequest(http.MethodPost, "/api/v1/trips", bytes.NewBufferString(test.body))
			request.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)
			if response.Code != http.StatusBadRequest {
				t.Fatalf("create status = %d, want %d, body = %s", response.Code, http.StatusBadRequest, response.Body.String())
			}
			var payload struct {
				Error struct {
					Code string `json:"code"`
				} `json:"error"`
			}
			if err := json.NewDecoder(response.Body).Decode(&payload); err != nil {
				t.Fatal(err)
			}
			if payload.Error.Code != "VALIDATION_ERROR" {
				t.Fatalf("error code = %q, want VALIDATION_ERROR", payload.Error.Code)
			}
		})
	}
}

func TestCreateTripRetainsRequestedDuration(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	body := bytes.NewBufferString(`{"title":"京都慢游","destination_id":"dest_kyoto","duration_days":5,"member_count":2,"currency":"CNY","budget_total_minor":300000,"initial_poi_ids":["poi_kyoto_001"]}`)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/trips", body)
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusCreated {
		t.Fatalf("create trip status = %d, body = %s", response.Code, response.Body.String())
	}
	var trip struct {
		DurationDays int `json:"duration_days"`
		MemberCount  int `json:"member_count"`
		Items        []struct {
			DayIndex int `json:"day_index"`
		} `json:"items"`
	}
	if err := json.NewDecoder(response.Body).Decode(&trip); err != nil {
		t.Fatal(err)
	}
	if trip.DurationDays != 5 || trip.MemberCount != 2 || len(trip.Items) != 1 || trip.Items[0].DayIndex != 1 {
		t.Fatalf("created trip = %+v", trip)
	}
}

func TestFixtureDestinationsIncludeThreeDestinationsWithPOIs(t *testing.T) {
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/v1/destinations", nil))
	if response.Code != http.StatusOK {
		t.Fatalf("list destinations status = %d", response.Code)
	}
	var listed struct {
		Items []struct {
			ID string `json:"id"`
		} `json:"items"`
	}
	if err := json.NewDecoder(response.Body).Decode(&listed); err != nil {
		t.Fatal(err)
	}
	if len(listed.Items) < 3 {
		t.Fatalf("destination count = %d, want at least 3", len(listed.Items))
	}
	for _, destination := range listed.Items {
		detail := httptest.NewRecorder()
		handler.ServeHTTP(detail, httptest.NewRequest(http.MethodGet, "/api/v1/destinations/"+destination.ID, nil))
		var body struct {
			POIs []any `json:"pois"`
		}
		if err := json.NewDecoder(detail.Body).Decode(&body); err != nil {
			t.Fatal(err)
		}
		if detail.Code != http.StatusOK || len(body.POIs) < 2 {
			t.Fatalf("destination %s has status %d and %d POIs", destination.ID, detail.Code, len(body.POIs))
		}
	}
}
