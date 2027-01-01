export const placeIds = ["kyoto", "dali", "hokkaido"] as const;
export type PlaceId = typeof placeIds[number];
export const stopIds = ["temple", "canal"] as const;
export type StopId = typeof stopIds[number];
export const budgets = [2000, 3000, 5000] as const;
export const days = [28, 29, 30] as const;
export type Day = typeof days[number];
export type Plan = { budget: typeof budgets[number]; stops: { id: StopId; day: Day }[] };
export type LocalData = { favorites: PlaceId[]; draft: Plan; saved: Plan | null };
export const defaultPlan: Plan = { budget: 3000, stops: [{id:'temple', day:28}, {id:'canal', day:28}] };
export const initialData: LocalData = { favorites: [], draft: defaultPlan, saved: null };
export const expenses = [{ name:'住宿', value:1200 }, { name:'交通', value:380 }, { name:'餐饮', value:520 }, { name:'门票与其他', value:150 }];
export const percentage = (value: number, budget: number) => Math.round(value / budget * 100);
export function totals(plan: Plan) {
  const planned = expenses.reduce((sum, row) => sum + row.value, 0);
  return { planned, percent: percentage(planned, plan.budget), remaining: plan.budget - planned };
}
export function placeStop(plan: Plan, id: StopId, day: Day): Plan {
  return { ...plan, stops: [...plan.stops.filter((stop) => stop.id !== id), { id, day }] };
}
export function moveStop(plan: Plan, id: StopId, direction: -1 | 1): Plan {
  const index = plan.stops.findIndex((stop) => stop.id === id);
  if (index < 0) return plan;
  const day = plan.stops[index].day;
  let next = -1;
  if (direction === -1) {
    for (let i = index - 1; i >= 0; i--) if (plan.stops[i].day === day) { next = i; break; }
  } else {
    for (let i = index + 1; i < plan.stops.length; i++) if (plan.stops[i].day === day) { next = i; break; }
  }
  if (next < 0) return plan;
  const stops = [...plan.stops];
  [stops[index], stops[next]] = [stops[next], stops[index]];
  return { ...plan, stops };
}
export function decodeLocalData(raw: string): LocalData {
  const data: unknown = JSON.parse(raw);
  const asRecord = (value: unknown): Record<string, unknown> => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid record');
    return value as Record<string, unknown>;
  };
  const readPlan = (value: unknown): Plan => {
    const { budget, stops } = asRecord(value);
    if (!budgets.some((item) => item === budget) || !Array.isArray(stops)) throw new Error('Invalid plan');
    const decoded = stops.map((stop) => {
      const { id, day } = asRecord(stop);
      if (!stopIds.some((item) => item === id) || !days.some((item) => item === day)) throw new Error('Invalid stop');
      return { id: id as StopId, day: day as Day };
    });
    if (new Set(decoded.map((stop) => stop.id)).size !== decoded.length) throw new Error('Duplicate stop');
    return { budget: budget as Plan['budget'], stops: decoded };
  };
  const { favorites, draft, saved } = asRecord(data);
  if (!Array.isArray(favorites) || !favorites.every((id: unknown) => placeIds.some((item) => item === id))) throw new Error('Invalid favorites');
  return { favorites: [...new Set(favorites as PlaceId[])], draft: readPlan(draft), saved: saved === null ? null : readPlan(saved) };
}
