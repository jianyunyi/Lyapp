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

	body = bytes.NewBufferString(`{"day_index":1,"poi_id":"poi_kyoto_001"}`)
	request = httptest.NewRequest(http.MethodPost, "/api/v1/trips/"+trip.ID+"/items", body)
	request.Header.Set("If-Match", "1")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("add item status = %d", response.Code)
	}

	body = bytes.NewBufferString(`{"day_index":1,"poi_id":"poi_kyoto_002"}`)
	request = httptest.NewRequest(http.MethodPost, "/api/v1/trips/"+trip.ID+"/items", body)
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
