import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PoiSummary } from "@travelverse/contracts";
import { api } from "../api";

const queryKey = ["favorite-pois"] as const;

export function useFavoritePOIs(enabled = true) {
  const query = useQuery({ queryKey, queryFn: api.listFavoritePOIs, enabled, retry: false });
  const client = useQueryClient();
  const change = useMutation({
    mutationFn: ({ poi, saved }: { poi: PoiSummary; saved: boolean }) => api.setFavoritePOI(poi.id, saved),
    onSuccess: async (_, { poi, saved }) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData<PoiSummary[]>(queryKey, items => [...(items ?? []).filter(item => item.id !== poi.id), ...(saved ? [poi] : [])]);
      void client.invalidateQueries({ queryKey });
    },
  });
  return { query, change };
}
