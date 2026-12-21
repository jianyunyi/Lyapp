package places

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/travelverse/lyapp/services/api/internal/domain"
)

const providerAttribution = "Places data © Geoapify, © OpenStreetMap contributors"

type Geoapify struct {
	apiKey  string
	baseURL string
	client  *http.Client
	cache   Cache
}

func NewGeoapify(apiKey, baseURL string, cache Cache) (*Geoapify, error) {
	if strings.TrimSpace(baseURL) == "" {
		baseURL = "https://api.geoapify.com"
	}
	parsed, err := url.Parse(baseURL)
	if err != nil || parsed.Scheme == "" || parsed.Host == "" {
		return nil, fmt.Errorf("invalid geoapify base url")
	}
	return &Geoapify{apiKey: strings.TrimSpace(apiKey), baseURL: strings.TrimRight(baseURL, "/"), client: &http.Client{Timeout: 6 * time.Second}, cache: cache}, nil
}

type geocodeResponse struct {
	Results []struct {
		PlaceID     string  `json:"place_id"`
		Name        string  `json:"name"`
		Formatted   string  `json:"formatted"`
		Lat         float64 `json:"lat"`
		Lon         float64 `json:"lon"`
		ResultType  string  `json:"result_type"`
		Country     string  `json:"country"`
		CountryCode string  `json:"country_code"`
	} `json:"results"`
}

func (g *Geoapify) Search(ctx context.Context, query string, limit int) ([]domain.POI, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return []domain.POI{}, nil
	}
	if limit < 1 || limit > 10 {
		limit = 8
	}
	cacheKey := g.cacheKey("geocode", query, strconv.Itoa(limit))
	if g.cache != nil {
		if data, ok, err := g.cache.GetBytes(ctx, cacheKey); err == nil && ok {
			var cached []domain.POI
			if json.Unmarshal(data, &cached) == nil {
				return cached, nil
			}
		}
	}
	if g.apiKey == "" {
		return nil, ErrNotConfigured
	}
	params := url.Values{}
	params.Set("text", query)
	params.Set("limit", strconv.Itoa(limit))
	params.Set("lang", "zh")
	params.Set("format", "json")
	params.Set("apiKey", g.apiKey)
	var payload geocodeResponse
	if err := g.get(ctx, "/v1/geocode/search?"+params.Encode(), &payload); err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	results := make([]domain.POI, 0, len(payload.Results))
	for _, item := range payload.Results {
		name := strings.TrimSpace(item.Name)
		if name == "" {
			name = strings.TrimSpace(item.Formatted)
		}
		if name == "" {
			continue
		}
		results = append(results, domain.POI{
			ID:            "geo_" + item.PlaceID,
			DestinationID: "",
			Name:          name,
			Category:      resultCategory(item.ResultType),
			Coordinates:   domain.Coordinates{Lat: item.Lat, Lng: item.Lon},
			SourceMeta: domain.SourceMeta{
				SourceType:          "provider",
				SourceURL:           "https://www.geoapify.com/",
				CapturedAt:          now,
				FreshnessStatus:     "fresh",
				ProviderAttribution: providerAttribution,
			},
		})
	}
	if g.cache != nil {
		if data, err := json.Marshal(results); err == nil {
			_ = g.cache.SetBytes(ctx, cacheKey, data, 24*60*60)
		}
	}
	return results, nil
}

type placesResponse struct {
	Features []struct {
		Properties struct {
			PlaceID    string   `json:"place_id"`
			Name       string   `json:"name"`
			Formatted  string   `json:"formatted"`
			Categories []string `json:"categories"`
			Distance   float64  `json:"distance"`
		} `json:"properties"`
		Geometry struct {
			Coordinates []float64 `json:"coordinates"`
		} `json:"geometry"`
	} `json:"features"`
}

func (g *Geoapify) Nearby(ctx context.Context, destinationID string, lat, lng float64, radius int, category string, limit int) ([]domain.POI, error) {
	if lat < -90 || lat > 90 || lng < -180 || lng > 180 {
		return nil, fmt.Errorf("invalid coordinates")
	}
	if radius < 100 {
		radius = 100
	}
	if radius > 20000 {
		radius = 20000
	}
	if limit < 1 || limit > 50 {
		limit = 20
	}
	if strings.TrimSpace(category) == "" {
		category = "tourism.attraction"
	}
	cacheKey := g.cacheKey("nearby", strconv.FormatFloat(lat, 'f', 5, 64), strconv.FormatFloat(lng, 'f', 5, 64), strconv.Itoa(radius), category, strconv.Itoa(limit))
	if g.cache != nil {
		if data, ok, err := g.cache.GetBytes(ctx, cacheKey); err == nil && ok {
			var cached []domain.POI
			if json.Unmarshal(data, &cached) == nil {
				return cached, nil
			}
		}
	}
	if g.apiKey == "" {
		return nil, ErrNotConfigured
	}
	params := url.Values{}
	params.Set("categories", category)
	params.Set("filter", fmt.Sprintf("circle:%f,%f,%d", lng, lat, radius))
	params.Set("limit", strconv.Itoa(limit))
	params.Set("lang", "zh")
	params.Set("apiKey", g.apiKey)
	var payload placesResponse
	if err := g.get(ctx, "/v2/places?"+params.Encode(), &payload); err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	results := make([]domain.POI, 0, len(payload.Features))
	for _, item := range payload.Features {
		name := strings.TrimSpace(item.Properties.Name)
		if name == "" {
			name = strings.TrimSpace(item.Properties.Formatted)
		}
		if name == "" || len(item.Geometry.Coordinates) < 2 {
			continue
		}
		results = append(results, domain.POI{
			ID:            "geo_" + item.Properties.PlaceID,
			DestinationID: destinationID,
			Name:          name,
			Category:      "景点",
			Coordinates:   domain.Coordinates{Lat: item.Geometry.Coordinates[1], Lng: item.Geometry.Coordinates[0]},
			SourceMeta: domain.SourceMeta{
				SourceType:          "provider",
				SourceURL:           "https://www.geoapify.com/",
				CapturedAt:          now,
				FreshnessStatus:     "fresh",
				ProviderAttribution: providerAttribution,
			},
		})
	}
	if g.cache != nil {
		if data, err := json.Marshal(results); err == nil {
			_ = g.cache.SetBytes(ctx, cacheKey, data, 6*60*60)
		}
	}
	return results, nil
}

func (g *Geoapify) get(ctx context.Context, path string, target any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, g.baseURL+path, nil)
	if err != nil {
		return fmt.Errorf("build geoapify request: %w", err)
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "Travelverse/0.1 (+https://travelverse.app)")
	resp, err := g.client.Do(req)
	if err != nil {
		return fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		return fmt.Errorf("%w: invalid api key", ErrNotConfigured)
	}
	if resp.StatusCode == http.StatusTooManyRequests {
		return ErrRateLimited
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("%w: upstream status %d", ErrUnavailable, resp.StatusCode)
	}
	if err := json.NewDecoder(resp.Body).Decode(target); err != nil {
		return fmt.Errorf("%w: decode response", ErrUnavailable)
	}
	return nil
}

func (g *Geoapify) cacheKey(kind string, parts ...string) string {
	sum := sha256.Sum256([]byte(strings.Join(parts, "|")))
	return "places:geoapify:" + kind + ":" + hex.EncodeToString(sum[:])
}

func resultCategory(resultType string) string {
	switch resultType {
	case "city", "town", "village", "municipality":
		return "城市"
	case "country":
		return "国家"
	case "street", "postcode", "district":
		return "地区"
	default:
		return "地点"
	}
}
