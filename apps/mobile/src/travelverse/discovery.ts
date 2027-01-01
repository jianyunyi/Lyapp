import type { ArtworkName } from "../../assets/travelverse/artwork";
import type { PlaceId } from "./model";

export const features = [
  { id: "fuji", photo: "hero", title: "Mount Fuji", region: "山梨县", line: "从新仓山的五重塔，走到河口湖的倒影里。" },
  { id: "santorini", photo: "santorini", title: "Santorini", region: "爱琴海", line: "沿着费拉的悬崖步道，去伊亚看日落。" },
  { id: "kyoto", photo: "kyotoCanal", title: "Kyoto", region: "关西", line: "穿过东山的石板小巷，在祇园白川等花开。" },
] as const satisfies readonly {
  id: PlaceId; photo: ArtworkName; title: string; region: string; line: string;
}[];

export function nextFeature(index: number, step: -1 | 1) {
  return (index + step + features.length) % features.length;
}

export function matchesDestination(query: string, id: string, fields: string[]) {
  const feature = features.find(item => item.id === (id === "dest_kyoto" ? "kyoto" : id));
  const searchable = [...fields, feature?.region, feature?.title, feature?.line].join(" ").toLowerCase();
  return query.toLowerCase().trim().split(/[\s·、]+/).every(term => searchable.includes(term));
}
