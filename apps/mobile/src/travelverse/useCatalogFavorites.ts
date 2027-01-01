import { useQuery, useQueryClient } from "@tanstack/react-query";
import { setCatalogFavorite, type CatalogFavorite } from "./model";
import { readCatalogFavorites, writeCatalogFavorites } from "./storage";

const key = ["catalog-favorites"] as const;

export function useCatalogFavorites() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: key, queryFn: readCatalogFavorites, networkMode: "always", staleTime: Infinity, retry: false });
  function setSaved(place: CatalogFavorite, saved: boolean) {
    const next = setCatalogFavorite(readCatalogFavorites(), place, saved);
    writeCatalogFavorites(next);
    client.setQueryData(key, next);
  }
  return { ...query, setSaved };
}
