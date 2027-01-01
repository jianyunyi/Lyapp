package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/travelverse/lyapp/services/api/internal/domain"
)

func (s *MemoryStore) getBudget(owner, id string) (domain.Budget, error) {
	trip, exists := s.trips[id]
	if owner == "" || !exists || s.owners[id] != owner {
		return domain.Budget{}, domain.ErrNotFound
	}
	if budget, exists := s.budgets[id]; exists {
		return budget, nil
	}
	return domain.Budget{Version: 1, Currency: trip.Currency, LimitMinor: trip.BudgetTotalMinor, Expenses: []domain.Expense{}}, nil
}

func (s *MemoryStore) GetBudget(_ context.Context, owner, id string) (domain.Budget, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	budget, err := s.getBudget(owner, id)
	if err == nil {
		budget.Expenses, err = domain.NormalizeExpenses(budget.Expenses)
	}
	return budget, err
}

func (s *MemoryStore) ReplaceExpenses(_ context.Context, owner, id string, version int, items []domain.Expense) (domain.Budget, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	budget, err := s.getBudget(owner, id)
	if err != nil {
		return domain.Budget{}, err
	}
	if budget.Version != version {
		return domain.Budget{}, domain.ErrVersionConflict
	}
	expenses, err := domain.NormalizeExpenses(items)
	if err != nil {
		return domain.Budget{}, err
	}
	budget.Version++
	budget.Expenses = expenses
	s.budgets[id] = budget
	budget.Expenses, _ = domain.NormalizeExpenses(expenses)
	return budget, nil
}

const budgetFields = `budget_version, currency, budget_total_minor, budget_expenses`

func scanBudget(row pgx.Row) (domain.Budget, error) {
	var budget domain.Budget
	var raw []byte
	if err := row.Scan(&budget.Version, &budget.Currency, &budget.LimitMinor, &raw); err != nil {
		return domain.Budget{}, err
	}
	budget.Currency = strings.TrimSpace(budget.Currency)
	if err := json.Unmarshal(raw, &budget.Expenses); err != nil {
		return domain.Budget{}, fmt.Errorf("decode budget expenses: %w", err)
	}
	return budget, nil
}

func (s *PostgresStore) GetBudget(ctx context.Context, owner, id string) (domain.Budget, error) {
	budget, err := scanBudget(s.pool.QueryRow(ctx, `SELECT `+budgetFields+` FROM trips WHERE id = $1 AND owner_id = $2`, id, owner))
	if errors.Is(err, pgx.ErrNoRows) {
		err = domain.ErrNotFound
	}
	return budget, err
}

func (s *PostgresStore) ReplaceExpenses(ctx context.Context, owner, id string, version int, items []domain.Expense) (domain.Budget, error) {
	expenses, err := domain.NormalizeExpenses(items)
	if err != nil {
		return domain.Budget{}, err
	}
	body, err := json.Marshal(expenses)
	if err != nil {
		return domain.Budget{}, err
	}
	budget, err := scanBudget(s.pool.QueryRow(ctx, `UPDATE trips SET budget_expenses = $1::jsonb, budget_version = budget_version + 1
		WHERE id = $2 AND owner_id = $3 AND budget_version = $4 RETURNING `+budgetFields, body, id, owner, version))
	if errors.Is(err, pgx.ErrNoRows) {
		if _, readErr := s.GetBudget(ctx, owner, id); readErr != nil {
			return domain.Budget{}, readErr
		}
		return domain.Budget{}, domain.ErrVersionConflict
	}
	return budget, err
}
