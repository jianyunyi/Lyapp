package domain

import "errors"

var (
	ErrNotFound           = errors.New("not found")
	ErrVersionConflict    = errors.New("trip version conflict")
	ErrInvalidPOI         = errors.New("invalid poi")
	ErrInvalidDay         = errors.New("day outside trip duration")
	ErrInvalidDestination = errors.New("invalid destination")
	ErrInvalidRoute       = errors.New("invalid route")
)
