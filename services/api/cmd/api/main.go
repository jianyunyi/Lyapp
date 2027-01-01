package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/travelverse/lyapp/services/api/internal/cache"
	"github.com/travelverse/lyapp/services/api/internal/config"
	httpapi "github.com/travelverse/lyapp/services/api/internal/http"
	"github.com/travelverse/lyapp/services/api/internal/places"
	"github.com/travelverse/lyapp/services/api/internal/repository"
	"github.com/travelverse/lyapp/services/api/internal/store"
)

type cacheBackend interface {
	httpapi.RateLimiter
	places.Cache
	Ping(ctx context.Context) error
	Close() error
}

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	startupCtx, cancelStartup := context.WithTimeout(ctx, 15*time.Second)
	defer cancelStartup()

	backend, err := newCache(startupCtx, cfg)
	if err != nil {
		return err
	}
	defer backend.Close()

	persistence, healthCheck, err := newStore(startupCtx, cfg)
	if err != nil {
		return err
	}
	defer persistence.Close()

	placeProvider := newPlaces(cfg, backend)

	server := httpapi.NewServer(persistence).
		WithProduction(cfg.Production).
		WithPlaces(placeProvider).
		WithHealthCheck(func(ctx context.Context) error {
			if healthCheck != nil {
				if err := healthCheck(ctx); err != nil {
					return err
				}
			}
			return backend.Ping(ctx)
		}).
		WithRateLimit(backend, cfg.RateLimit, cfg.RateWindow).
		WithMapTiles(newMapTiles(cfg), cfg.MapStyleURL)

	httpServer := &http.Server{
		Addr:              cfg.Addr,
		Handler:           server.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		log.Printf("travelverse api listening on %s", cfg.Addr)
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
	}()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
	}

	shutdownCtx, cancelShutdown := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
	defer cancelShutdown()
	log.Printf("travelverse api shutting down")
	return httpServer.Shutdown(shutdownCtx)
}

func newCache(ctx context.Context, cfg config.Config) (cacheBackend, error) {
	if cfg.RedisURL == "" {
		log.Printf("REDIS_URL unset: using in-process cache and rate limiting")
		return cache.NewMemoryClient(), nil
	}
	client, err := cache.New(ctx, cfg.RedisURL)
	if err != nil {
		return nil, err
	}
	log.Printf("redis connected")
	return client, nil
}

func newStore(ctx context.Context, cfg config.Config) (repository.Store, func(context.Context) error, error) {
	if !cfg.UsesPostgres() {
		log.Printf("DATABASE_URL unset: using in-memory fixture dataset")
		memory := store.NewMemoryStore()
		return memory, nil, nil
	}
	postgres, err := store.NewPostgresStore(ctx, cfg.DatabaseURL)
	if err != nil {
		return nil, nil, err
	}
	if cfg.SeedCatalog {
		if err := postgres.SeedCatalog(ctx); err != nil {
			_ = postgres.Close()
			return nil, nil, err
		}
	}
	log.Printf("postgres connected and schema applied")
	return postgres, postgres.Ping, nil
}

func newPlaces(cfg config.Config, backend places.Cache) places.Provider {
	if !cfg.PlacesEnabled() {
		if cfg.PlacesProvider == "off" {
			log.Printf("live place search disabled")
		} else {
			log.Printf("GEOAPIFY_API_KEY unset: live place search disabled")
		}
		return nil
	}
	provider, err := places.NewGeoapify(cfg.GeoapifyAPIKey, cfg.GeoapifyBaseURL, backend)
	if err != nil {
		log.Printf("place provider disabled: %v", err)
		return nil
	}
	log.Printf("geoapify place search enabled")
	return provider
}

func newMapTiles(cfg config.Config) httpapi.TileProvider {
	if cfg.GeoapifyAPIKey == "" {
		return nil
	}
	tiles, err := places.NewGeoapify(cfg.GeoapifyAPIKey, cfg.GeoapifyMapsBaseURL, nil)
	if err != nil {
		log.Printf("Geoapify map tiles disabled: %v", err)
		return nil
	}
	log.Printf("Geoapify map tiles enabled")
	return tiles
}
