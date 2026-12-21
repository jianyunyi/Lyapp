package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/travelverse/lyapp/services/api/internal/domain"
	"github.com/travelverse/lyapp/services/api/internal/places"
	"github.com/travelverse/lyapp/services/api/internal/repository"
)

type Server struct {
	store     repository.Store
	places    places.Provider
	healthFn  func(context.Context) error
	rateLimit *rateLimitOptions
	mapConfig MapConfig
}

// MapConfig is safe public configuration for the mobile map renderer. API keys
// are intentionally excluded: the client uses keyless OpenFreeMap tiles.
type MapConfig struct {
	Provider       string `json:"provider"`
	StyleURL       string `json:"style_url"`
	Attribution    string `json:"attribution"`
	SearchProvider string `json:"search_provider"`
}

func NewServer(s repository.Store) *Server {
	return &Server{store: s, mapConfig: defaultMapConfig()}
}

func defaultMapConfig() MapConfig {
	return MapConfig{
		Provider:       "openfreemap",
		StyleURL:       "https://tiles.openfreemap.org/styles/liberty",
		Attribution:    "OpenFreeMap © OpenMapTiles · Data from OpenStreetMap",
		SearchProvider: "geoapify",
	}
}

func (s *Server) WithPlaces(provider places.Provider) *Server {
	s.places = provider
	return s
}

func (s *Server) WithHealthCheck(check func(context.Context) error) *Server {
	s.healthFn = check
	return s
}

func (s *Server) WithMapConfig(config MapConfig) *Server {
	if config.Provider != "" {
		s.mapConfig = config
	}
	return s
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/health", s.health)
	mux.HandleFunc("GET /api/v1/config/map", s.configMap)
	mux.HandleFunc("GET /api/v1/places/search", s.searchPlaces)
	mux.HandleFunc("GET /api/v1/places/nearby", s.nearbyPlaces)
	mux.HandleFunc("GET /api/v1/destinations", s.destinations)
	mux.HandleFunc("GET /api/v1/destinations/", s.destination)
	mux.HandleFunc("POST /api/v1/trips", s.createTrip)
	mux.HandleFunc("GET /api/v1/trips/", s.trip)
	mux.HandleFunc("POST /api/v1/trips/", s.tripItems)
	return s.withMiddleware(mux)
}

func (s *Server) withMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		traceID := r.Header.Get("X-Trace-Id")
		if traceID == "" {
			traceID = time.Now().UTC().Format("20060102T150405.000000000Z")
		}
		w.Header().Set("X-Trace-Id", traceID)
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		if !s.allowRequest(r) {
			writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "请求过于频繁，请稍后重试")
			return
		}
		start := time.Now()
		next.ServeHTTP(w, r)
		log.Printf("trace_id=%s method=%s path=%s duration_ms=%d", traceID, r.Method, r.URL.Path, time.Since(start).Milliseconds())
	})
}

func (s *Server) configMap(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, s.mapConfig)
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	if s.healthFn != nil {
		if err := s.healthFn(r.Context()); err != nil {
			writeError(w, http.StatusServiceUnavailable, "DEPENDENCY_UNAVAILABLE", "服务依赖暂不可用")
			return
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"status": "ok", "service": "travelverse-api"})
}

func (s *Server) destinations(w http.ResponseWriter, r *http.Request) {
	items, err := s.store.SearchDestinations(r.Context(), r.URL.Query().Get("query"))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "目的地读取失败")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) destination(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimPrefix(r.URL.Path, "/api/v1/destinations/")
	d, pois, err := s.store.GetDestination(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "目的地不存在")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"destination": d, "pois": pois})
}

type createTripRequest struct {
	Title            string   `json:"title"`
	DestinationID    string   `json:"destination_id"`
	MemberCount      int      `json:"member_count"`
	Currency         string   `json:"currency"`
	BudgetTotalMinor int64    `json:"budget_total_minor"`
	InitialPOIIDs    []string `json:"initial_poi_ids"`
}

func (s *Server) createTrip(w http.ResponseWriter, r *http.Request) {
	var req createTripRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Title) == "" || strings.TrimSpace(req.DestinationID) == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "title 和 destination_id 是必填项")
		return
	}
	if req.MemberCount < 1 {
		req.MemberCount = 1
	}
	if req.Currency == "" {
		req.Currency = "CNY"
	}
	trip, err := s.store.CreateTrip(r.Context(), req.Title, req.DestinationID, req.MemberCount, req.Currency, req.BudgetTotalMinor, req.InitialPOIIDs)
	if err == domain.ErrInvalidDestination {
		writeError(w, http.StatusBadRequest, "INVALID_DESTINATION", "目的地不存在")
		return
	}
	if err == domain.ErrInvalidPOI {
		writeError(w, http.StatusBadRequest, "INVALID_POI", "包含不存在或重复的地点")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "行程创建失败")
		return
	}
	writeETag(w, trip.Version)
	writeJSON(w, http.StatusCreated, trip)
}

func (s *Server) trip(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimPrefix(r.URL.Path, "/api/v1/trips/")
	if strings.TrimSpace(id) == "" || strings.Contains(id, "/") {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "行程不存在")
		return
	}
	trip, err := s.store.GetTrip(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "行程不存在")
		return
	}
	writeETag(w, trip.Version)
	writeJSON(w, http.StatusOK, trip)
}

type addItemRequest struct {
	DayIndex      int    `json:"day_index"`
	POIID         string `json:"poi_id"`
	PlannedStart  string `json:"planned_start"`
	PlannedEnd    string `json:"planned_end"`
	TransportMode string `json:"transport_mode"`
	Note          string `json:"note"`
}

func (s *Server) tripItems(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/api/v1/trips/")
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if len(parts) != 2 || parts[1] != "items" {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "接口不存在")
		return
	}
	expected := 0
	rawVersion := strings.Trim(r.Header.Get("If-Match"), "\"")
	if rawVersion == "" {
		writeError(w, http.StatusPreconditionRequired, "VALIDATION_ERROR", "缺少 If-Match 版本号")
		return
	}
	if _, err := fmt.Sscanf(rawVersion, "%d", &expected); err != nil || expected < 1 {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "If-Match 必须是正整数版本号")
		return
	}
	var req addItemRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.DayIndex < 1 || strings.TrimSpace(req.POIID) == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "day_index 和 poi_id 是必填项")
		return
	}
	trip, err := s.store.AddTripItem(r.Context(), parts[0], expected, domain.TripItem{
		DayIndex:      req.DayIndex,
		POIID:         req.POIID,
		PlannedStart:  req.PlannedStart,
		PlannedEnd:    req.PlannedEnd,
		TransportMode: req.TransportMode,
		Note:          req.Note,
	})
	if err == domain.ErrNotFound {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "行程不存在")
		return
	}
	if err == domain.ErrVersionConflict {
		writeError(w, http.StatusConflict, "TRIP_VERSION_CONFLICT", "行程已被更新，请刷新后重试")
		return
	}
	if err == domain.ErrInvalidPOI {
		writeError(w, http.StatusBadRequest, "INVALID_POI", "地点不存在或不属于该目的地")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "行程保存失败")
		return
	}
	writeETag(w, trip.Version)
	writeJSON(w, http.StatusOK, trip)
}

func writeETag(w http.ResponseWriter, version int) {
	w.Header().Set("ETag", fmt.Sprintf("\"%d\"", version))
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{"error": map[string]any{"code": code, "message": message}})
}
