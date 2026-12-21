package domain

import "errors"

var (
	ErrNotFound = errors.New("not found")
	ErrVersionConflict = errors.New("trip version conflict")
	ErrInvalidPOI = errors.New("invalid poi")
	ErrInvalidDestination = errors.New("invalid destination")
)
