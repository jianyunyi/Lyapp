import type { Trip } from "@travelverse/contracts";

export interface CreateTripInput {
  title: string;
  destination_id: string;
  member_count: number;
  currency: string;
  budget_total_minor: number;
  initial_poi_ids: string[];
}

export interface TripCreationPort {
  createTrip(input: CreateTripInput): Promise<Trip>;
}

export async function createTripWithPois(
  port: TripCreationPort,
  input: Omit<CreateTripInput, "initial_poi_ids">,
  poiIds: string[],
): Promise<Trip> {
  const uniquePoiIds = [...new Set(poiIds)];
  if (uniquePoiIds.length === 0) {
    throw new Error("请至少选择一个地点");
  }
  if (uniquePoiIds.length !== poiIds.length) {
    throw new Error("地点选择存在重复项，请重新选择");
  }
  return port.createTrip({ ...input, initial_poi_ids: uniquePoiIds });
}
