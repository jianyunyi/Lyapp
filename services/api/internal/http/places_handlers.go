package httpapi

import (
	"context"
	"net/http"
	"strconv"
	"strings"

	"github.com/travelverse/lyapp/services/api/internal/domain"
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
	if err != nil {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "lat、lng、radius 和 limit 必须是有效数字")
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

// placeSearchInto is used by destination search to enrich fixture data with
// live provider POIs. Provider failures degrade to an empty addition so the
// local dataset keeps the screen usable.
func (s *Server) placeSearchInto(ctx context.Context, query string) []domain.POI {
	if s.places == nil {
		return nil
	}
	items, err := s.places.Search(ctx, query, 5)
	if err != nil {
		return nil
	}
	return items
}

func codeForPlaceError(err error) string {
	if places.IsUnavailable(err) {
		return "PROVIDER_UNAVAILABLE"
	}
	return "PROVIDER_ERROR"
}

func placesAttribution() string {
	return "Places data © Geoapify, © OpenStreetMap contributors"
}
