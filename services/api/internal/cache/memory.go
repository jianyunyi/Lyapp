package cache

import (
	"context"
	"sync"
	"time"
)

// MemoryClient is a process-local fallback for development and tests when
// REDIS_URL is unset. It must not be used as a production cache.
type MemoryClient struct {
	mu       sync.Mutex
	values   map[string]entry
	counters map[string]counter
}

type entry struct {
	value     []byte
	expiresAt time.Time
}

type counter struct {
	value     int64
	expiresAt time.Time
}

func NewMemoryClient() *MemoryClient {
	return &MemoryClient{values: map[string]entry{}, counters: map[string]counter{}}
}

func (c *MemoryClient) GetBytes(_ context.Context, key string) ([]byte, bool, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	item, ok := c.values[key]
	if !ok || time.Now().After(item.expiresAt) {
		delete(c.values, key)
		return nil, false, nil
	}
	return item.value, true, nil
}

func (c *MemoryClient) SetBytes(_ context.Context, key string, value []byte, ttlSeconds int) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.values[key] = entry{value: value, expiresAt: time.Now().Add(time.Duration(ttlSeconds) * time.Second)}
	return nil
}

func (c *MemoryClient) Allow(_ context.Context, key string, limit int, window time.Duration) (bool, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := time.Now()
	item, ok := c.counters[key]
	if !ok || now.After(item.expiresAt) {
		item = counter{expiresAt: now.Add(window)}
	}
	item.value++
	c.counters[key] = item
	return item.value <= int64(limit), nil
}

func (c *MemoryClient) Ping(context.Context) error { return nil }
func (c *MemoryClient) Close() error               { return nil }
