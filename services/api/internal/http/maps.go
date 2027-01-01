package httpapi

import (
	"context"
	"net/http"
	"strconv"
	"strings"

	"github.com/travelverse/lyapp/services/api/internal/places"
)

const tilePrefix = "/api/v1/map/tiles/"

type TileProvider interface {
	Tile(ctx context.Context, z, x, y int) ([]byte, error)
}

// Clients resolve the tile template against their own API origin.
type MapConfig struct {
	Provider       string `json:"provider"`
	StyleURL       string `json:"style_url,omitempty"`
	TileURL        string `json:"tile_url,omitempty"`
	Attribution    string `json:"attribution"`
	SearchProvider string `json:"search_provider"`
}

func (s *Server) configMap(w http.ResponseWriter, _ *http.Request) {
	config := MapConfig{SearchProvider: "off"}
	if s.places != nil {
		config.SearchProvider = "geoapify"
	}
	if s.tiles != nil {
		config.Provider = "geoapify"
		config.TileURL = tilePrefix + "{z}/{x}/{y}.png"
		config.Attribution = "Powered by Geoapify · © OpenMapTiles · © OpenStreetMap contributors"
	} else {
		config.Provider = "openfreemap"
		config.StyleURL = s.fallbackStyle
		config.Attribution = "OpenFreeMap © OpenMapTiles · Data from OpenStreetMap"
	}
	writeJSON(w, http.StatusOK, config)
}

func (s *Server) mapTile(w http.ResponseWriter, r *http.Request) {
	if s.tiles == nil {
		writeError(w, http.StatusServiceUnavailable, "PROVIDER_NOT_CONFIGURED", "在线底图尚未配置")
		return
	}
	row, png := strings.CutSuffix(r.PathValue("y"), ".png")
	z, zErr := strconv.Atoi(r.PathValue("z"))
	x, xErr := strconv.Atoi(r.PathValue("x"))
	y, yErr := strconv.Atoi(row)
	if !png || zErr != nil || xErr != nil || yErr != nil || z < 0 || z > 20 ||
		x < 0 || x >= 1<<z || y < 0 || y >= 1<<z {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "地图瓦片坐标无效")
		return
	}
	data, err := s.tiles.Tile(r.Context(), z, x, y)
	if err != nil {
		_, status := places.ProviderMessage(err)
		writeError(w, status, codeForPlaceError(err), "在线底图暂不可用")
		return
	}
	w.Header().Set("Content-Type", "image/png")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	_, _ = w.Write(data)
}
