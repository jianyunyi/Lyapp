import { type ArtworkName } from "./Artwork";

export const images = {
  welcome: "welcome", hero: "hero", avatar: "avatarCat", traveler: "avatarTraveler",
  kyoto: "kyoto", kyotoCanal: "kyotoCanal", fuji: "fuji", santorini: "santorini",
  santoriniTown: "santoriniVillage", santoriniSea: "santoriniCoast", paris: "paris",
  rome: "rome", barcelona: "barcelona", tokyo: "tokyo", map: "map", random: "random",
  dali: "dali", hokkaido: "hokkaido",
} as const satisfies Record<string, ArtworkName | "">;
