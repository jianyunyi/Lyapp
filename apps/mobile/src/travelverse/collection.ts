import type { PlaceId } from "./model";
import type { ArtworkName } from "../../assets/travelverse/artwork";

export const collectionTabs = ["全部", "景点", "美食", "文化", "特产"] as const;
type Card = {
  id: string;
  name: string;
  category: Exclude<typeof collectionTabs[number], "全部">;
  destination: PlaceId;
  image: ArtworkName;
  initial: boolean;
};
export const collectionCards = [
  { id: "rome", name: "罗马斗兽场", category: "景点", destination: "rome", image: "rome", initial: true },
  { id: "paris", name: "埃菲尔铁塔", category: "景点", destination: "paris", image: "paris", initial: true },
  { id: "barcelona", name: "巴塞罗那", category: "文化", destination: "barcelona", image: "barcelona", initial: true },
  { id: "fuji", name: "富士山", category: "景点", destination: "fuji", image: "fuji", initial: false },
  { id: "macaron", name: "法式马卡龙", category: "美食", destination: "paris", image: "paris", initial: false },
  { id: "kyoto", name: "京都御守", category: "特产", destination: "kyoto", image: "kyoto", initial: false },
  { id: "matcha", name: "京都抹茶", category: "美食", destination: "kyoto", image: "kyotoCanal", initial: false },
  { id: "tile", name: "蓝白壁画", category: "文化", destination: "santorini", image: "santoriniVillage", initial: false },
  { id: "olive", name: "地中海橄榄油", category: "特产", destination: "rome", image: "rome", initial: false },
] as const satisfies readonly Card[];
export type CollectionCard = typeof collectionCards[number];
export const unlocked = (card: CollectionCard, ids: string[]) => card.initial || ids.includes(card.id);
export const collectionCount = (ids: string[]) => collectionCards.filter(card => unlocked(card, ids)).length;
export function collect(ids: string[], id: string) {
  const card = collectionCards.find(item => item.id === id);
  return card && !unlocked(card, ids) ? [...ids, id] : ids;
}
