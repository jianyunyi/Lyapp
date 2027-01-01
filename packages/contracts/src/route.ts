import type { TripItem } from "./index";

export const maxRouteStops = 200;

export interface RouteStopInput {
  id?: string;
  day_index: number;
  poi_id: string;
}

export interface DraftStop {
  key: string;
  item: Omit<TripItem, "id"> & { id?: string };
}

export function routeDraft(items: readonly TripItem[]): DraftStop[] {
  return items.map((item) => ({ key: item.id, item }));
}

export function routeInput(stops: readonly DraftStop[]): RouteStopInput[] {
  return stops.map(({ item }) => ({ id: item.id, day_index: item.dayIndex, poi_id: item.poiId }));
}

export function moveRouteStop(stops: DraftStop[], key: string, direction: -1 | 1) {
  const index = stops.findIndex((stop) => stop.key === key);
  if (index < 0) return stops;
  const day = stops[index].item.dayIndex;
  for (let next = index + direction; next >= 0 && next < stops.length; next += direction) {
    if (stops[next].item.dayIndex === day) {
      const updated = [...stops];
      [updated[index], updated[next]] = [updated[next], updated[index]];
      return updated;
    }
  }
  return stops;
}

export function moveRouteStopToDay(stops: DraftStop[], key: string, dayIndex: number) {
  const stop = stops.find((candidate) => candidate.key === key);
  if (!stop || stop.item.dayIndex === dayIndex) return stops;
  return [...stops.filter((candidate) => candidate.key !== key), { ...stop, item: { ...stop.item, dayIndex } }];
}
