package httpapi

import (
	"errors"
	"math"
	"net/http"
	"strconv"
	"strings"

	"github.com/travelverse/lyapp/services/api/internal/places"
)

func parseNearbyQuery(values map[string][]string) (lat, lng float64, radius int, category string, limit int, err error) {
	first := func(key string) string {
		if len(values[key]) == 0 {
			return ""
		}
		return strings.TrimSpace(values[key][0])
	}
	lat, err = strconv.ParseFloat(first("lat"), 64)
	if err != nil {
		return 0, 0, 0, "", 0, err
	}
	lng, err = strconv.ParseFloat(first("lng"), 64)
	if err != nil {
		return 0, 0, 0, "", 0, err
	}
	radius = 3000
	if value := first("radius"); value != "" {
		if radius, err = strconv.Atoi(value); err != nil {
			return 0, 0, 0, "", 0, err
		}
	}
	limit = 20
	if value := first("limit"); value != "" {
		if limit, err = strconv.Atoi(value); err != nil {
			return 0, 0, 0, "", 0, err
		}
	}
	return lat, lng, radius, first("category"), limit, nil
}

func (s *Server) searchPlaces(w http.ResponseWriter, r *http.Request) {
	query := strings.TrimSpace(r.URL.Query().Get("query"))
	if len([]rune(query)) < 2 {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "query 至少需要 2 个字符")
		return
	}
	if s.places == nil {
		writeError(w, http.StatusServiceUnavailable, "PROVIDER_NOT_CONFIGURED", "地点检索服务尚未配置")
		return
	}
	items, err := s.places.Search(r.Context(), query, 8)
	if err != nil {
		message, status := places.ProviderMessage(err)
		writeError(w, status, codeForPlaceError(err), message)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"items":       items,
		"provider":    "geoapify",
		"attribution": placesAttribution(),
	})
}

func (s *Server) nearbyPlaces(w http.ResponseWriter, r *http.Request) {
	lat, lng, radius, category, limit, err := parseNearbyQuery(r.URL.Query())
	if err != nil || math.IsNaN(lat) || math.IsNaN(lng) || math.Abs(lat) > 90 || math.Abs(lng) > 180 || radius < 100 || radius > 20000 || limit < 1 || limit > 50 {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "请检查经纬度、搜索半径（100–20000 米）和数量（1–50）")
		return
	}
	if s.places == nil {
		writeError(w, http.StatusServiceUnavailable, "PROVIDER_NOT_CONFIGURED", "地点检索服务尚未配置")
		return
	}
	destinationID := strings.TrimSpace(r.URL.Query().Get("destination_id"))
	items, err := s.places.Nearby(r.Context(), destinationID, lat, lng, radius, category, limit)
	if err != nil {
		message, status := places.ProviderMessage(err)
		writeError(w, status, codeForPlaceError(err), message)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"items":       items,
		"provider":    "geoapify",
		"attribution": placesAttribution(),
	})
}

func codeForPlaceError(err error) string {
	switch {
	case errors.Is(err, places.ErrNotConfigured):
		return "PROVIDER_NOT_CONFIGURED"
	case errors.Is(err, places.ErrRateLimited):
		return "RATE_LIMITED"
	case errors.Is(err, places.ErrUnavailable):
		return "PROVIDER_UNAVAILABLE"
	default:
		return "PROVIDER_ERROR"
	}
}

func placesAttribution() string {
	return "Places data © Geoapify, © OpenStreetMap contributors"
}
