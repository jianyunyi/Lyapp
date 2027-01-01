import type { Trip } from "@travelverse/contracts";

export interface CreateTripInput {
  title: string;
  destination_id: string;
  duration_days?: number;
  member_count: number;
  currency: string;
  budget_total_minor: number;
  initial_poi_ids: string[];
}

export interface TripCreationPort {
  createTrip(input: CreateTripInput): Promise<Trip>;
}

export function parseTripInputs(days: string, members: string, budget: string) {
  const duration_days = Number(days);
  const member_count = Number(members);
  if (!/^\d+$/.test(days.trim()) || duration_days < 1 || duration_days > 14) throw new Error("行程天数必须为 1 至 14 天");
  if (!/^\d+$/.test(members.trim()) || member_count < 1 || member_count > 2147483647) throw new Error("人数必须为有效的正整数");
  const amount = budget.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) throw new Error("预算须为非负金额，最多两位小数");
  const [whole, fraction = ""] = amount.split(".");
  const budget_total_minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(budget_total_minor)) throw new Error("预算金额超出有效范围");
  return { duration_days, member_count, budget_total_minor };
}

export async function createTripWithPois(
  port: TripCreationPort,
  input: Omit<CreateTripInput, "initial_poi_ids">,
  poiIds: string[],
): Promise<Trip> {
  const uniquePoiIds = [...new Set(poiIds)];
  if (uniquePoiIds.length !== poiIds.length) {
    throw new Error("地点选择存在重复项，请重新选择");
  }
  return port.createTrip({ ...input, initial_poi_ids: uniquePoiIds });
}
