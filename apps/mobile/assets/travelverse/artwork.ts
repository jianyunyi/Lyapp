// Pixel bounds of individual illustrations in the canonical 1024 × 1024 design board.
// Keep interface text, navigation, and device chrome outside these bounds.
export const artworkFrames = {
  welcome: { x: 15, y: 193, width: 223, height: 255 },
  badge: { x: 663, y: 628, width: 42, height: 44 },
  random: { x: 438, y: 614, width: 192, height: 233 },
  avatarCat: { x: 857, y: 611, width: 45, height: 46 },
  avatarTraveler: { x: 215, y: 620, width: 29, height: 29 },
  map: { x: 518, y: 105, width: 230, height: 279 },
} as const;

export const photoFiles = {
  hero: "fuji-pagoda.jpg",
  kyoto: "kyoto-street.jpg",
  kyotoCanal: "kyoto-canal.jpg",
  fuji: "fuji.jpg",
  kyotoPagoda: "kyoto-hero.jpg",
  santorini: "santorini.jpg",
  santoriniVillage: "oia.jpg",
  santoriniCoast: "aegean.jpg",
  paris: "paris.jpg",
  rome: "rome.jpg",
  barcelona: "barcelona.jpg",
  tokyo: "tokyo.jpg",
  dali: "dali.jpg",
  hokkaido: "hokkaido.jpg",
} as const;

export type ArtworkName = keyof typeof artworkFrames | keyof typeof photoFiles;

export function isPhoto(name: ArtworkName): name is keyof typeof photoFiles {
  return name in photoFiles;
}
