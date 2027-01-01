import { places as guides } from "../../mobile/src/travelverse/places";
import type { DestinationSummary, PoiSummary } from "@travelverse/contracts";
import { destinations, pois } from "./fixtures";
import { images } from "./images";
import type { ArtworkName } from "./Artwork";

export type Place = DestinationSummary & {
  photo: ArtworkName | "";
  caption: string;
  rating: string;
  stops: string[];
  tips: string[];
  food: string;
  stay: string;
};

function place(id: string, name: string, countryName: string, photo: ArtworkName | "", caption: string, rating: string,
  min: number, max: number, stops: string[], tips: string[], food: string, stay: string): Place {
  const existing = destinations.find((item) => item.id === id);
  return {
    id, name, countryName, sourceMeta: destinations[0].sourceMeta,
    budgetRange: { currency: "CNY", minMinor: min * 100, maxMinor: max * 100, isEstimate: true },
    ...existing, photo, caption, rating, stops, tips, food, stay,
  };
}

export const places = [
  place("dest_kyoto", "京都", "日本", images.kyoto, "古都春日赏樱指南", "4.9", 1800, 4200,
    ["清水寺", "祇园白川", "岚山竹林"], ["清晨从清水寺沿石板路下山，傍晚再到祇园白川看沿岸的樱花。", "春季热门景点人流密集，建议先预订住宿，市内优先选择地铁和步行。"], "在锦市场尝一串玉子烧，下午去祇园找一间茶屋吃抹茶甜点。", "京都站适合乘车跨城，想在清晨逛古街可以住东山或祇园。"),
  place("fuji", "富士山", "日本", images.fuji, "河口湖赏樱攻略", "4.8", 3200, 6200,
    ["新仓山浅间公园", "河口湖", "大石公园"], ["从新仓山浅间公园望向雪顶，沿着河口湖北岸漫步，天气晴朗时能看到倒映在水面的富士山。", "云量会影响能见度，建议早起观景，提前确认返程巴士时间。"], "山梨的馎饦面用南瓜和味噌熬汤，适合在湖边散步后暖身。", "住在河口湖站附近换乘方便，北岸的湖景旅馆适合欣赏日出。"),
  place("santorini", "圣托里尼", "希腊", images.santorini, "希腊最美的蓝白小镇", "4.9", 7400, 12600,
    ["伊亚小镇", "费拉悬崖步道", "卡马里黑沙滩"], ["圣托里尼以蓝顶教堂和壮丽的爱琴海风光闻名。清晨沿费拉的悬崖小径散步，傍晚在伊亚看日落。", "伊亚的日落观景台常常拥挤，建议提前到达。石阶较多，记得穿防滑鞋。"], "试试番茄炸饼、蚕豆泥和烤章鱼，在港口找一家面向海湾的小餐馆。", "费拉换乘巴士方便，伊亚适合看日落，卡马里有更多海边平价旅馆。"),
  place("paris", "巴黎", "法国", images.paris, "塞纳河畔的浪漫漫步", "4.8", 6300, 10400,
    ["埃菲尔铁塔", "奥赛博物馆", "蒙马特高地"], ["从战神广场出发，沿塞纳河步行到奥赛博物馆，黄昏登上蒙马特高地眺望巴黎。", "热门博物馆常需预约时段，购票前先确认每周闭馆日。"], "早上去街角面包房买可颂，午后在左岸尝一份法式洋葱汤。", "拉丁区适合步行逛街，住在地铁换乘站附近更便于跨区游览。"),
  place("tokyo", "东京", "日本", images.tokyo, "从浅草到东京湾", "4.8", 5000, 10000,
    ["浅草寺", "上野公园", "涩谷路口", "台场"], ["从浅草寺出发，沿隅田川散步，再去台场看东京湾的夜景。", "按街区安排景点，给地铁换乘留出时间。"], "在筑地场外市场尝寿司和玉子烧。", "上野、浅草和新宿都有便捷的轨道交通。"),
  place("dali", "大理", "中国", images.dali, "吹吹洱海的风", "4.8", 1200, 3200,
    ["大理古城", "喜洲古镇", "洱海生态廊道"], ["在古城吃过早餐后沿洱海骑行，下午再去喜洲看白族民居和稻田。", "高原日照强，骑行记得补水、防晒并预留返程时间。"], "尝一份喜洲粑粑和烤乳扇，傍晚在小馆子吃一锅酸辣鱼。", "古城周边餐馆多，海西适合安静看日出。"),
  place("hokkaido", "北海道", "日本", images.hokkaido, "冬日温泉与雪景", "4.7", 2600, 6900,
    ["札幌大通公园", "小樽运河", "登别温泉"], ["从札幌乘火车到小樽，沿运河看仓库群亮灯，再留一天去登别泡温泉。", "大雪可能导致列车晚点，跨城行程请留出余量。"], "札幌味噌拉面和小樽海鲜丼都值得一试。", "以札幌为落脚点，温泉旅馆可单独安排一晚。"),
  ...(["rome", "barcelona"] as const).map(id => {
    const guide = guides[id];
    return { ...place(id, guide.city, guide.country, images[id], guide.caption, guide.rating, 0, 0,
      guide.route.split(" → "), [guide.description, guide.tip], guide.food, guide.stay), budgetRange: undefined };
  }),
];

export function asPlace(item: DestinationSummary): Place {
  const local = places.find((entry) => entry.id === item.id);
  if (local) return { ...local, ...item };
  return { ...item, photo: "", caption: item.recommendationReason ?? item.countryName, rating: "", stops: pois.filter((poi) => poi.destinationId === item.id).map((poi) => poi.name),
    tips: [item.recommendationReason ?? "出发前确认景点的开放时间和交通安排。", "节假日出行请提前预约热门景点。"], food: "在当地市场寻找当季美食。", stay: "优先考虑交通便利的街区。" };
}

export const allPlaces = [...places, ...destinations.filter((item) => !places.some((entry) => entry.id === item.id)).map(asPlace)];
export const seasonNotes: Record<string, string> = {
  dest_kyoto: "春季赏樱，秋季赏枫。花期和红叶时间每年都有变化。",
  fuji: "春季可看樱花与雪顶，冬季晴天较适合远眺。",
  hokkaido: "冬季适合赏雪和泡温泉，出行前请确认交通情况。",
};
export const localStops = (place: Place): PoiSummary[] => {
  const known = pois.filter((poi) => poi.destinationId === place.id);
  return known.length ? known : place.stops.map((name, index) => ({ id: `${place.id}_${index}`, name, category: "景点", destinationId: place.id, coordinates: { lat: 0, lng: 0 }, sourceMeta: place.sourceMeta }));
};

