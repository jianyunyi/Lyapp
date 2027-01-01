package domain

import (
	"errors"
	"strings"
	"unicode/utf8"
)

const MaxBudgetExpenses = 100
const MaxExpenseMinor = 1_000_000_000_000

var ErrInvalidExpenses = errors.New("invalid expenses")

type Expense struct {
	Title       string `json:"title"`
	Category    string `json:"category"`
	AmountMinor int64  `json:"amount_minor"`
	IsEstimate  *bool  `json:"is_estimate"`
}

type Budget struct {
	Version    int       `json:"version"`
	Currency   string    `json:"currency"`
	LimitMinor int64     `json:"limit_minor"`
	Expenses   []Expense `json:"expenses"`
}

func NormalizeExpenses(expenses []Expense) ([]Expense, error) {
	if expenses == nil || len(expenses) > MaxBudgetExpenses {
		return nil, ErrInvalidExpenses
	}
	normalized := make([]Expense, len(expenses))
	for i, entry := range expenses {
		entry.Title = strings.TrimSpace(entry.Title)
		switch entry.Category {
		case "transport", "lodging", "food", "activities", "other":
		default:
			return nil, ErrInvalidExpenses
		}
		if entry.Title == "" || utf8.RuneCountInString(entry.Title) > 80 || strings.ContainsRune(entry.Title, 0) ||
			entry.AmountMinor < 1 || entry.AmountMinor > MaxExpenseMinor || entry.IsEstimate == nil {
			return nil, ErrInvalidExpenses
		}
		estimate := *entry.IsEstimate
		entry.IsEstimate = &estimate
		normalized[i] = entry
	}
	return normalized, nil
}
