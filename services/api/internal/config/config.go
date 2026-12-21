package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config is loaded once at startup. Secrets are never logged.
type Config struct {
	Addr string

	DatabaseURL string
	RedisURL    string

	PlacesProvider  string
	GeoapifyAPIKey  string
	GeoapifyBaseURL string

	MapStyleURL          string
	MapStyleUpdatePeriod time.Duration

	CachePlacesTTL time.Duration
	RateLimit      int
	RateWindow     time.Duration

	ShutdownTimeout time.Duration
}

func Load() (Config, error) {
	cfg := Config{
		Addr:                 env("TRAVELVERSE_API_ADDR", ":8080"),
		DatabaseURL:          strings.TrimSpace(os.Getenv("DATABASE_URL")),
		RedisURL:             strings.TrimSpace(os.Getenv("REDIS_URL")),
		PlacesProvider:       env("TRAVELVERSE_PLACES_PROVIDER", "geoapify"),
		GeoapifyAPIKey:       strings.TrimSpace(os.Getenv("GEOAPIFY_API_KEY")),
		GeoapifyBaseURL:      env("GEOAPIFY_BASE_URL", "https://api.geoapify.com"),
		MapStyleURL:          env("TRAVELVERSE_MAP_STYLE_URL", "https://tiles.openfreemap.org/styles/liberty"),
		MapStyleUpdatePeriod: durationEnv("TRAVELVERSE_MAP_STYLE_TTL", 24*time.Hour),
		CachePlacesTTL:       durationEnv("TRAVELVERSE_PLACES_CACHE_TTL", 6*time.Hour),
		RateLimit:            intEnv("TRAVELVERSE_RATE_LIMIT", 60),
		RateWindow:           durationEnv("TRAVELVERSE_RATE_WINDOW", time.Minute),
		ShutdownTimeout:      durationEnv("TRAVELVERSE_SHUTDOWN_TIMEOUT", 10*time.Second),
	}
	switch cfg.PlacesProvider {
	case "geoapify", "off":
	default:
		return Config{}, fmt.Errorf("unsupported TRAVELVERSE_PLACES_PROVIDER %q", cfg.PlacesProvider)
	}
	if cfg.RateLimit < 1 {
		return Config{}, fmt.Errorf("TRAVELVERSE_RATE_LIMIT must be positive")
	}
	return cfg, nil
}

// UsesPostgres reports whether real persistence is enabled.
func (c Config) UsesPostgres() bool { return c.DatabaseURL != "" }

// PlacesEnabled reports whether live place search can be attempted.
func (c Config) PlacesEnabled() bool {
	return c.PlacesProvider == "geoapify" && c.GeoapifyAPIKey != ""
}

func env(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func intEnv(key string, fallback int) int {
	value, err := strconv.Atoi(strings.TrimSpace(os.Getenv(key)))
	if err != nil || value <= 0 {
		return fallback
	}
	return value
}

func durationEnv(key string, fallback time.Duration) time.Duration {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	parsed, err := time.ParseDuration(value)
	if err != nil || parsed <= 0 {
		return fallback
	}
	return parsed
}
