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
	Addr        string
	Production  bool
	SeedCatalog bool

	DatabaseURL string
	RedisURL    string

	PlacesProvider      string
	GeoapifyAPIKey      string
	GeoapifyBaseURL     string
	GeoapifyMapsBaseURL string

	MapStyleURL string

	RateLimit  int
	RateWindow time.Duration

	ShutdownTimeout time.Duration
}

func Load() (Config, error) {
	cfg := Config{
		Addr:                env("TRAVELVERSE_API_ADDR", "127.0.0.1:8080"),
		DatabaseURL:         strings.TrimSpace(os.Getenv("DATABASE_URL")),
		RedisURL:            strings.TrimSpace(os.Getenv("REDIS_URL")),
		PlacesProvider:      env("TRAVELVERSE_PLACES_PROVIDER", "geoapify"),
		GeoapifyAPIKey:      strings.TrimSpace(os.Getenv("GEOAPIFY_API_KEY")),
		GeoapifyBaseURL:     env("GEOAPIFY_BASE_URL", "https://api.geoapify.com"),
		GeoapifyMapsBaseURL: env("GEOAPIFY_MAPS_BASE_URL", "https://maps.geoapify.com"),
		MapStyleURL:         env("TRAVELVERSE_MAP_STYLE_URL", "https://tiles.openfreemap.org/styles/liberty"),
	}
	switch env("TRAVELVERSE_ENV", "development") {
	case "production":
		cfg.Production = true
		if cfg.DatabaseURL == "" {
			return Config{}, fmt.Errorf("production requires DATABASE_URL")
		}
		if cfg.RedisURL == "" {
			return Config{}, fmt.Errorf("production requires REDIS_URL")
		}
	case "development":
	default:
		return Config{}, fmt.Errorf("TRAVELVERSE_ENV must be development or production")
	}
	var err error
	cfg.SeedCatalog, err = strconv.ParseBool(env("TRAVELVERSE_SEED_CATALOG", "false"))
	if err != nil {
		return Config{}, fmt.Errorf("TRAVELVERSE_SEED_CATALOG must be true or false")
	}
	cfg.RateLimit, err = strconv.Atoi(env("TRAVELVERSE_RATE_LIMIT", "60"))
	if err != nil || cfg.RateLimit < 1 {
		return Config{}, fmt.Errorf("TRAVELVERSE_RATE_LIMIT must be positive")
	}
	cfg.RateWindow, err = time.ParseDuration(env("TRAVELVERSE_RATE_WINDOW", "1m"))
	if err != nil || cfg.RateWindow < time.Millisecond {
		return Config{}, fmt.Errorf("TRAVELVERSE_RATE_WINDOW must be at least 1ms")
	}
	cfg.ShutdownTimeout, err = time.ParseDuration(env("TRAVELVERSE_SHUTDOWN_TIMEOUT", "10s"))
	if err != nil || cfg.ShutdownTimeout <= 0 {
		return Config{}, fmt.Errorf("TRAVELVERSE_SHUTDOWN_TIMEOUT must be positive")
	}
	switch cfg.PlacesProvider {
	case "geoapify", "off":
	default:
		return Config{}, fmt.Errorf("unsupported TRAVELVERSE_PLACES_PROVIDER %q", cfg.PlacesProvider)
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
