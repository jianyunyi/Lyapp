package httpapi

import (
	"errors"
	"net/http"

	"github.com/travelverse/lyapp/services/api/internal/domain"
)

func (s *Server) budget(w http.ResponseWriter, r *http.Request) {
	budget, err := s.store.GetBudget(r.Context(), s.owner(r), r.PathValue("id"))
	writeBudget(w, budget, err)
}

func (s *Server) replaceExpenses(w http.ResponseWriter, r *http.Request) {
	version, ok := readTripVersion(w, r)
	if !ok {
		return
	}
	var input struct {
		Expenses []domain.Expense `json:"expenses"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	expenses, err := domain.NormalizeExpenses(input.Expenses)
	if err != nil {
		writeBudget(w, domain.Budget{}, err)
		return
	}
	budget, err := s.store.ReplaceExpenses(r.Context(), s.owner(r), r.PathValue("id"), version, expenses)
	writeBudget(w, budget, err)
}

func writeBudget(w http.ResponseWriter, budget domain.Budget, err error) {
	switch {
	case errors.Is(err, domain.ErrNotFound):
		writeError(w, http.StatusNotFound, "NOT_FOUND", "行程不存在")
	case errors.Is(err, domain.ErrVersionConflict):
		writeError(w, http.StatusConflict, "BUDGET_VERSION_CONFLICT", "费用记录已更新，请载入最新版本")
	case errors.Is(err, domain.ErrInvalidExpenses):
		writeError(w, http.StatusBadRequest, "INVALID_EXPENSES", "费用需有名称、分类、有效金额及估算标记，最多 100 条")
	case err != nil:
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "无法读取或保存费用记录")
	default:
		writeETag(w, budget.Version)
		writeJSON(w, http.StatusOK, budget)
	}
}
