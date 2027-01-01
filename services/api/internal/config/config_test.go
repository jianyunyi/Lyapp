package config

import (
	"strings"
	"testing"
)

func TestProductionRequiresDependencies(t *testing.T) {
	t.Setenv("TRAVELVERSE_ENV", "production")
	t.Setenv("DATABASE_URL", "")
	t.Setenv("REDIS_URL", "")
	for _, key := range []string{"DATABASE_URL", "REDIS_URL"} {
		if _, err := Load(); err == nil || !strings.Contains(err.Error(), key) {
			t.Fatalf("missing %s must fail startup, got %v", key, err)
		}
		t.Setenv(key, "configured")
	}
	if _, err := Load(); err != nil {
		t.Fatal(err)
	}
}

func TestBadConfigurationDoesNotSilentlyUseDefaults(t *testing.T) {
	for key, value := range map[string]string{
		"TRAVELVERSE_ENV": "prodution", "TRAVELVERSE_RATE_LIMIT": "0",
		"TRAVELVERSE_RATE_WINDOW": "typo", "TRAVELVERSE_SHUTDOWN_TIMEOUT": "-1s",
		"TRAVELVERSE_SEED_CATALOG": "sometimes",
	} {
		t.Run(key, func(t *testing.T) {
			t.Setenv(key, value)
			if _, err := Load(); err == nil || !strings.Contains(err.Error(), key) {
				t.Fatalf("%s must be rejected, got %v", key, err)
			}
		})
	}
}
