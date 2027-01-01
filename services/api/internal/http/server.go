package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/travelverse/lyapp/services/api/internal/domain"
	"github.com/travelverse/lyapp/services/api/internal/places"
	"github.com/travelverse/lyapp/services/api/internal/repository"
)

type Server struct {
	production    bool
	store         repository.Store
	places        places.Provider
	tiles         TileProvider
	healthFn      func(context.Context) error
	rateLimit     *rateLimitOptions
	fallbackStyle string
}

func NewServer(s repository.Store) *Server {
	return &Server{store: s, fallbackStyle: "https://tiles.openfreemap.org/styles/liberty"}
}

func (s *Server) WithProduction(enabled bool) *Server {
	s.production = enabled
	return s
}

func (s *Server) WithPlaces(provider places.Provider) *Server {
	s.places = provider
	return s
}

func (s *Server) WithHealthCheck(check func(context.Context) error) *Server {
	s.healthFn = check
	return s
}

func (s *Server) WithMapTiles(tiles TileProvider, fallbackStyle string) *Server {
	s.tiles = tiles
	if fallbackStyle != "" {
		s.fallbackStyle = fallbackStyle
	}
	return s
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/health", s.health)
	mux.HandleFunc("GET /api/v1/config/map", s.configMap)
	mux.HandleFunc("GET "+tilePrefix+"{z}/{x}/{y}", s.mapTile)
	mux.HandleFunc("GET /api/v1/places/search", s.searchPlaces)
	mux.HandleFunc("GET /api/v1/places/nearby", s.nearbyPlaces)
	mux.HandleFunc("GET /api/v1/destinations", s.destinations)
	mux.HandleFunc("GET /api/v1/destinations/", s.destination)
	mux.HandleFunc("GET /api/v1/favorites/pois", s.favoritePOIs)
	mux.HandleFunc("PUT /api/v1/favorites/pois/{id}", s.setFavoritePOI)
	mux.HandleFunc("GET /api/v1/trips", s.trips)
	mux.HandleFunc("POST /api/v1/trips", s.createTrip)
	mux.HandleFunc("GET /api/v1/trips/", s.trip)
	mux.HandleFunc("POST /api/v1/trips/", s.tripItems)
	mux.HandleFunc("PUT /api/v1/trips/{id}/route", s.replaceTripRoute)
	mux.HandleFunc("GET /api/v1/trips/{id}/budget", s.budget)
	mux.HandleFunc("PUT /api/v1/trips/{id}/budget", s.replaceExpenses)
	return s.withMiddleware(mux)
}

var tracePattern = regexp.MustCompile(`^[a-zA-Z0-9._-]{1,80}$`)

func (s *Server) withMiddleware(next http.Handler) http.Handler {
	protection := http.NewCrossOriginProtection()
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		traceID := r.Header.Get("X-Trace-Id")
		if !tracePattern.MatchString(traceID) {
			traceID = uuid.NewString()
		}
		w.Header().Set("X-Trace-Id", traceID)
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		if protection.Check(r) != nil {
			writeError(w, http.StatusForbidden, "CROSS_ORIGIN_DENIED", "请从本站提交请求")
			return
		}
		if r.URL.Path != "/api/v1/health" {
			allowed, err := s.allowRequest(r)
			if err != nil {
				writeError(w, http.StatusServiceUnavailable, "DEPENDENCY_UNAVAILABLE", "服务依赖暂不可用，请稍后重试")
				return
			}
			if !allowed {
				writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "请求过于频繁，请稍后重试")
				return
			}
		}
		start := time.Now()
		next.ServeHTTP(w, r)
		log.Printf("trace_id=%s method=%s path=%q duration_ms=%d", traceID, r.Method, r.URL.Path, time.Since(start).Milliseconds())
	})
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	if s.healthFn != nil {
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		if err := s.healthFn(ctx); err != nil {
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
	log.Printf("trace_id=%s event=destination_search resource_id=%q result_count=%d", w.Header().Get("X-Trace-Id"), "destinations", len(items))
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) destination(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimPrefix(r.URL.Path, "/api/v1/destinations/")
	d, pois, err := s.store.GetDestination(r.Context(), id)
	if errors.Is(err, domain.ErrNotFound) {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "目的地不存在")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "目的地读取失败")
		return
	}
	log.Printf("trace_id=%s event=destination_view resource_id=%q", w.Header().Get("X-Trace-Id"), d.ID)
	writeJSON(w, http.StatusOK, map[string]any{"destination": d, "pois": pois})
}

type createTripRequest struct {
	Title            string   `json:"title"`
	DestinationID    string   `json:"destination_id"`
	DurationDays     *int     `json:"duration_days"`
	MemberCount      *int     `json:"member_count"`
	Currency         string   `json:"currency"`
	BudgetTotalMinor int64    `json:"budget_total_minor"`
	InitialPOIIDs    []string `json:"initial_poi_ids"`
}

func readJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 64<<10))
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		writeError(w, http.StatusRequestEntityTooLarge, "PAYLOAD_TOO_LARGE", "请求体超过 64 KiB")
		return false
	}
	if err != nil || !utf8.Valid(body) || json.Unmarshal(body, target) != nil {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "请提交完整的 JSON 对象")
		return false
	}
	return true
}

var currencyPattern = regexp.MustCompile(`^[A-Z]{3}$`)

func (s *Server) createTrip(w http.ResponseWriter, r *http.Request) {
	var req createTripRequest
	if !readJSON(w, r, &req) {
		return
	}
	req.Title = strings.TrimSpace(req.Title)
	req.DestinationID = strings.TrimSpace(req.DestinationID)
	if req.Title == "" || req.DestinationID == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "title 和 destination_id 是必填项")
		return
	}
	durationDays := 1
	if req.DurationDays != nil {
		durationDays = *req.DurationDays
	}
	if durationDays < 1 || durationDays > 14 {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "duration_days 必须为 1 至 14 天")
		return
	}
	memberCount := 1
	if req.MemberCount != nil {
		memberCount = *req.MemberCount
	}
	if memberCount < 1 || memberCount > math.MaxInt32 {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "member_count 必须为正整数")
		return
	}
	if req.BudgetTotalMinor < 0 || req.BudgetTotalMinor > 1<<53-1 {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "预算金额超出有效范围")
		return
	}
	if req.Currency == "" {
		req.Currency = "CNY"
	}
	if !currencyPattern.MatchString(req.Currency) || utf8.RuneCountInString(req.Title) > 200 || len(req.InitialPOIIDs) > 200 || strings.ContainsRune(req.Title, 0) {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "货币需为三位大写字母，标题和初始地点各限 200")
		return
	}
	trip, err := s.store.CreateTrip(r.Context(), s.createOwner(w, r), req.Title, req.DestinationID, durationDays, memberCount, req.Currency, req.BudgetTotalMinor, req.InitialPOIIDs)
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
	log.Printf("trace_id=%s event=trip_created resource_id=%q", w.Header().Get("X-Trace-Id"), trip.ID)
	writeJSON(w, http.StatusCreated, trip)
}

func (s *Server) trips(w http.ResponseWriter, r *http.Request) {
	owner := s.owner(r)
	if owner == "" {
		writeJSON(w, http.StatusOK, map[string]any{"items": []domain.Trip{}})
		return
	}
	items, err := s.store.ListTrips(r.Context(), owner)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "行程读取失败")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) trip(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimPrefix(r.URL.Path, "/api/v1/trips/")
	if strings.TrimSpace(id) == "" || strings.Contains(id, "/") {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "行程不存在")
		return
	}
	trip, err := s.store.GetTrip(r.Context(), s.owner(r), id)
	if errors.Is(err, domain.ErrNotFound) {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "行程不存在")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "行程读取失败")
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
	expected, ok := readTripVersion(w, r)
	if !ok {
		return
	}
	var req addItemRequest
	if !readJSON(w, r, &req) {
		return
	}
	if req.DayIndex < 1 || strings.TrimSpace(req.POIID) == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "day_index 和 poi_id 是必填项")
		return
	}
	for _, value := range []string{req.PlannedStart, req.PlannedEnd} {
		if value != "" {
			if _, err := time.Parse("15:04", value); err != nil || len(value) != 5 {
				writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "计划时间格式为 HH:MM")
				return
			}
		}
	}
	trip, err := s.store.AddTripItem(r.Context(), s.owner(r), parts[0], expected, domain.TripItem{
		DayIndex:      req.DayIndex,
		POIID:         req.POIID,
		PlannedStart:  req.PlannedStart,
		PlannedEnd:    req.PlannedEnd,
		TransportMode: req.TransportMode,
		Note:          req.Note,
	})
	writeTripMutation(w, trip, err)
}

func readTripVersion(w http.ResponseWriter, r *http.Request) (int, bool) {
	rawVersion := r.Header.Get("If-Match")
	if rawVersion == "" {
		writeError(w, http.StatusPreconditionRequired, "VALIDATION_ERROR", "缺少 If-Match 版本号")
		return 0, false
	}
	if len(rawVersion) >= 2 && rawVersion[0] == '"' && rawVersion[len(rawVersion)-1] == '"' {
		rawVersion = rawVersion[1 : len(rawVersion)-1]
	}
	expected, err := strconv.Atoi(rawVersion)
	if err != nil || expected < 1 || strconv.Itoa(expected) != rawVersion || len(r.Header.Values("If-Match")) != 1 {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "If-Match 必须是正整数版本号")
		return 0, false
	}
	return expected, true
}

func (s *Server) replaceTripRoute(w http.ResponseWriter, r *http.Request) {
	expected, ok := readTripVersion(w, r)
	if !ok {
		return
	}
	var req struct {
		Items []domain.RouteStop `json:"items"`
	}
	if !readJSON(w, r, &req) {
		return
	}
	trip, err := s.store.ReplaceTripRoute(r.Context(), s.owner(r), r.PathValue("id"), expected, req.Items)
	writeTripMutation(w, trip, err)
}

func writeTripMutation(w http.ResponseWriter, trip domain.Trip, err error) {
	if errors.Is(err, domain.ErrNotFound) {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "行程不存在")
		return
	}
	if errors.Is(err, domain.ErrVersionConflict) {
		writeError(w, http.StatusConflict, "TRIP_VERSION_CONFLICT", "行程已被更新，请刷新后重试")
		return
	}
	if errors.Is(err, domain.ErrInvalidRoute) {
		writeError(w, http.StatusBadRequest, "INVALID_ROUTE", "请提交有效的路线，最多 200 个停靠点")
		return
	}
	if errors.Is(err, domain.ErrInvalidDay) {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "天数超出行程范围")
		return
	}
	if errors.Is(err, domain.ErrInvalidPOI) {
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
	writeJSON(w, status, map[string]any{"error": map[string]any{"code": code, "message": message, "trace_id": w.Header().Get("X-Trace-Id")}})
}
