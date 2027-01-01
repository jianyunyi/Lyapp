package domain

import "sort"

type RouteStop struct {
	ID       string `json:"id,omitempty"`
	DayIndex int    `json:"day_index"`
	POIID    string `json:"poi_id"`
}

func BuildRoute(trip Trip, stops []RouteStop, validPOI func(string) bool, nextID func() string) ([]TripItem, error) {
	if stops == nil || len(stops) > 200 {
		return nil, ErrInvalidRoute
	}
	previous := make(map[string]TripItem, len(trip.Items))
	for _, item := range trip.Items {
		previous[item.ID] = item
	}
	next := make([]TripItem, 0, len(stops))
	for _, stop := range stops {
		if stop.DayIndex < 1 || stop.DayIndex > trip.DurationDays {
			return nil, ErrInvalidDay
		}
		var item TripItem
		if stop.ID != "" {
			var found bool
			item, found = previous[stop.ID]
			if !found || item.POIID != stop.POIID {
				return nil, ErrInvalidRoute
			}
			delete(previous, stop.ID)
		} else {
			if !validPOI(stop.POIID) {
				return nil, ErrInvalidPOI
			}
			item = TripItem{ID: nextID(), POIID: stop.POIID}
		}
		item.DayIndex = stop.DayIndex
		next = append(next, item)
	}
	sort.SliceStable(next, func(i, j int) bool { return next[i].DayIndex < next[j].DayIndex })
	return next, nil
}
