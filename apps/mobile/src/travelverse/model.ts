export const placeIds = ["kyoto", "fuji", "santorini", "paris", "tokyo", "rome", "barcelona"] as const;
export type PlaceId = typeof placeIds[number];
export type Budget = readonly [number, number];
export type TripForm = { origin: string; destination: string; departure: string; returnDate: string; budget: Budget };
export type TravelIdea = { origin: string; destination: string; departure: string; returnDate: string; duration: number; budget: Budget; samplePrice?: number };
export type LocalPost = { id: string; body: string };
export type CatalogFavorite = { id: string; name: string; countryName: string };
export type TravelState = { started: boolean; city?: string; favorites: PlaceId[]; likedPosts: string[]; following: string[]; collected: string[]; savedTrips: TravelIdea[]; posts: LocalPost[] };
export const emptyTravelState: TravelState = { started: false, favorites: [], likedPosts: [], following: [], collected: [], savedTrips: [], posts: [] };
export const budgetLimits = { min: 1000, max: 20000, step: 500 };
export function createTripForm(origin = "北京", destination = "东京", duration = 6, today = new Date()): TripForm {
  const format = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + duration - 1);
  return { origin, destination, departure: format(today), returnDate: format(end), budget: [5000, 10000] };
}

export function updateBudget([min, max]: Budget, thumb: "min" | "max", value: number): Budget {
  const snapped = Math.round(value / budgetLimits.step) * budgetLimits.step;
  return thumb === "min" ? [Math.min(max - budgetLimits.step, Math.max(budgetLimits.min, snapped)), max] : [min, Math.max(min + budgetLimits.step, Math.min(budgetLimits.max, snapped))];
}

function dateValue(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? NaN : date.getTime();
}

export function buildTravelIdea(form: TripForm): { idea?: TravelIdea; error?: string } {
  const { departure, returnDate, budget } = form;
  const [origin, destination] = [form.origin.trim(), form.destination.trim()];
  if (!origin || !destination) return { error: "请输入出发地和目的地。" };
  if (origin === destination) return { error: "出发地和目的地应为不同城市。" };
  const [start, end] = [dateValue(departure), dateValue(returnDate)];
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { error: "请按 YYYY-MM-DD 格式填写有效日期。" };
  const duration = Math.floor((end - start) / 86400000) + 1;
  if (duration < 1 || duration > 31) return { error: "请确认返程日期不早于出发日期，且行程不超过 31 天。" };
  const [min, max] = budget;
  if (!budget.every(Number.isFinite) || min < budgetLimits.min || max > budgetLimits.max || min + budgetLimits.step > max) return { error: "请填写有效的预算范围。" };
  const samplePrice = origin === "北京" && destination === "东京" && (duration === 6 || duration === 7) && min <= 6980 && max >= 6980 ? 6980 : undefined;
  return { idea: { origin, destination, departure, returnDate, duration, budget, ...(samplePrice === undefined ? {} : { samplePrice }) } };
}

export function saveIdea(trips: TravelIdea[], idea: TravelIdea, editing?: TravelIdea) {
  const matches = (item: TravelIdea, other: TravelIdea) => item.origin === other.origin && item.destination === other.destination && item.departure === other.departure;
  return [idea, ...trips.filter(item => !matches(item, idea) && !(editing && matches(item, editing)))];
}

export function pickNextPlace<T>(ids: readonly T[], previous: T | null, random = Math.random()): T | undefined {
  const choices = ids.length > 1 ? ids.filter(id => id !== previous) : ids;
  return choices[Math.min(choices.length - 1, Math.max(0, Math.floor(random * choices.length)))];
}

export function decodeCatalogFavorites(raw: string): CatalogFavorite[] {
  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries)) throw new Error("无法读取目录收藏");
  const favorites = new Map<string, CatalogFavorite>();
  for (const entry of entries) {
    if (typeof entry?.id !== "string" || !entry.id.trim() || typeof entry.name !== "string" || !entry.name.trim() || typeof entry.countryName !== "string") {
      throw new Error("无法读取目录收藏");
    }
    if (!favorites.has(entry.id)) favorites.set(entry.id, { id: entry.id, name: entry.name, countryName: entry.countryName });
  }
  return [...favorites.values()];
}

export function setCatalogFavorite(favorites: CatalogFavorite[], place: CatalogFavorite, saved: boolean): CatalogFavorite[] {
  const rest = favorites.filter(entry => entry.id !== place.id);
  return saved ? [{ id: place.id, name: place.name, countryName: place.countryName }, ...rest] : rest;
}

export function decodeTravelState(raw: string): TravelState {
  const data = JSON.parse(raw) as Partial<TravelState> | null;
  if (!data || typeof data.started !== "boolean") throw new Error("无法读取旅行记录");
  if (!Array.isArray(data.favorites) || !data.favorites.every(id => placeIds.includes(id))) throw new Error("无法读取收藏");
  const strings = (values: unknown): values is string[] => Array.isArray(values) && values.every(value => typeof value === "string");
  if (!strings(data.likedPosts) || !strings(data.following) || !strings(data.collected)) throw new Error("无法读取旅行记录");
  if (!Array.isArray(data.posts) || !data.posts.every(post => typeof post?.id === "string" && typeof post?.body === "string")) throw new Error("无法读取动态");
  if (!Array.isArray(data.savedTrips) || !data.savedTrips.every(trip => typeof trip?.origin === "string" && typeof trip.destination === "string" && typeof trip.departure === "string" && typeof trip.returnDate === "string" && Array.isArray(trip.budget))) throw new Error("无法读取行程");
  const savedTrips: TravelIdea[] = [];
  for (const trip of data.savedTrips) {
    const { idea } = buildTravelIdea(trip);
    if (!idea) throw new Error("无法读取行程");
    savedTrips.push(idea);
  }
  return { started: data.started, ...(typeof data.city === "string" && data.city.trim() ? { city: data.city } : {}), favorites: [...new Set(data.favorites)], likedPosts: [...new Set(data.likedPosts)], following: [...new Set(data.following)], collected: [...new Set(data.collected)], posts: data.posts, savedTrips };
}
