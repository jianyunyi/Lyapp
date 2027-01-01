package httpapi

import (
	"errors"
	"net/http"

	"github.com/travelverse/lyapp/services/api/internal/domain"
)

func (s *Server) favoritePOIs(w http.ResponseWriter, r *http.Request) {
	items := make([]domain.POI, 0)
	if owner := s.owner(r); owner != "" {
		var err error
		items, err = s.store.ListFavoritePOIs(r.Context(), owner)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "暂时无法读取景点收藏")
			return
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) setFavoritePOI(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Saved *bool `json:"saved"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	id := r.PathValue("id")
	if input.Saved == nil || len(id) > 128 {
		writeError(w, http.StatusBadRequest, "INVALID_FAVORITE", "请提供有效的景点和收藏状态")
		return
	}
	owner := s.owner(r)
	if *input.Saved {
		owner = s.createOwner(w, r)
	}
	if owner != "" {
		err := s.store.SetFavoritePOI(r.Context(), owner, id, *input.Saved)
		if errors.Is(err, domain.ErrNotFound) {
			writeError(w, http.StatusNotFound, "POI_NOT_FOUND", "景点已不在目录中")
			return
		}
		if err != nil {
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "暂时无法更新景点收藏")
			return
		}
	}
	writeJSON(w, http.StatusOK, map[string]bool{"saved": *input.Saved})
}
