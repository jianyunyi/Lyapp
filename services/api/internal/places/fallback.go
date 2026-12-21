package places

import (
	"context"
	"errors"
	"fmt"

	"github.com/travelverse/lyapp/services/api/internal/domain"
)

// Fallback provides a searchable local POI set when a provider key is absent.
// Its records stay visibly marked as fixtures by the HTTP layer.
type Fallback struct{}

func (Fallback) Search(context.Context, string, int) ([]domain.POI, error) {
	return []domain.POI{}, ErrNotConfigured
}

func (Fallback) Nearby(context.Context, string, float64, float64, int, string, int) ([]domain.POI, error) {
	return []domain.POI{}, ErrNotConfigured
}

func IsUnavailable(err error) bool {
	return errors.Is(err, ErrNotConfigured) || errors.Is(err, ErrRateLimited) || errors.Is(err, ErrUnavailable)
}

func ProviderMessage(err error) (string, int) {
	if errors.Is(err, ErrNotConfigured) {
		return "地点检索服务尚未配置", 503
	}
	if errors.Is(err, ErrRateLimited) {
		return "地点检索请求过于频繁，请稍后重试", 429
	}
	if errors.Is(err, ErrUnavailable) {
		return "地点检索服务暂不可用", 502
	}
	return fmt.Sprintf("地点检索失败: %v", err), 500
}
