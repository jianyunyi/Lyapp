package cache

import (
	"context"
	"time"
)

// GetBytes and SetBytes keep the places adapter independent of Redis details.
func (c *Client) GetBytes(ctx context.Context, key string) ([]byte, bool, error) {
	return c.Get(ctx, key)
}

func (c *Client) SetBytes(ctx context.Context, key string, value []byte, ttlSeconds int) error {
	return c.Set(ctx, key, value, time.Duration(ttlSeconds)*time.Second)
}
