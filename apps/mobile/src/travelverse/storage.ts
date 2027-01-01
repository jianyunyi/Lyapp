import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { readData as readOldData } from "../ios/storage";
import { decodeCatalogFavorites, decodeTravelState, emptyTravelState, type CatalogFavorite, type TravelState } from "./model";

const key = "travelverse-mobile-v1.json";
const catalogFavoritesKey = "travelverse-catalog-favorites-v1.json";
export function readTravelState(): TravelState {
  if (Platform.OS === "web") {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? decodeTravelState(raw) : emptyTravelState;
  }
  const file = new File(Paths.document, key);
  if (file.exists) return decodeTravelState(file.textSync());
  try {
    return { ...emptyTravelState, favorites: readOldData().favorites.includes("kyoto") ? ["kyoto"] : [] };
  } catch {
    return emptyTravelState;
  }
}

function writeLocalRecord(filename: string, value: string) {
  if (Platform.OS === "web") {
    globalThis.localStorage.setItem(filename, value);
    return;
  }
  const file = new File(Paths.document, filename);
  if (!file.exists) file.create();
  file.write(value);
}

export function writeTravelState(data: TravelState) {
  writeLocalRecord(key, JSON.stringify(data));
}

export function readCatalogFavorites(): CatalogFavorite[] {
  if (Platform.OS === "web") {
    const raw = globalThis.localStorage?.getItem(catalogFavoritesKey);
    return raw === null || raw === undefined ? [] : decodeCatalogFavorites(raw);
  }
  const file = new File(Paths.document, catalogFavoritesKey);
  return file.exists ? decodeCatalogFavorites(file.textSync()) : [];
}

export function writeCatalogFavorites(data: CatalogFavorite[]) {
  writeLocalRecord(catalogFavoritesKey, JSON.stringify(data));
}
