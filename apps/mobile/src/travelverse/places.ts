import type { Artwork } from "./Artwork";
import type { PlaceId } from "./model";

export const art = {
  welcome: "welcome", hero: "hero", fuji: "fuji", kyoto: "kyoto", santorini: "santorini", eiffel: "paris", tokyo: "tokyo", rome: "rome", barcelona: "barcelona", dice: "random", cat: "avatarCat", traveler: "avatarTraveler", author: "avatarTraveler", badge: "badge", map: "map",
  kyotoPhoto: "kyotoPagoda", canal: "kyotoCanal",
} as const;
export type Place = { city: string; country: string; caption: string; image: Artwork; rating: string; description: string; route: string; tip: string; food: string; stay: string; gallery: Artwork[] };
export const places: Record<PlaceId, Place> = {
  kyoto: { city: "京都", country: "日本", caption: "古都春日赏樱指南", image: art.kyoto, rating: "4.9", description: "清晨从清水寺沿石板路下山，傍晚再到祇园白川看沿岸的樱花。", route: "清水寺 → 祇园白川 → 岚山竹林", tip: "赏樱季安排在清晨游览热门景点，留足换乘时间。", food: "在锦市场尝玉子烧，再去祇园找一间抹茶茶屋。", stay: "京都站换乘方便，祇园适合清晨散步。", gallery: [art.kyotoPhoto, art.canal, art.kyoto] },
  fuji: { city: "富士山", country: "日本", caption: "河口湖赏樱攻略", image: art.fuji, rating: "4.8", description: "从新仓山远望雪顶，沿着河口湖北岸漫步，看山峦与樱花倒映在水面。", route: "新仓山浅间公园 → 河口湖 → 大石公园", tip: "提早确认天气和返程巴士时间。", food: "在湖边试试用南瓜和味噌熬制的山梨馎饦面。", stay: "河口湖站附近换乘方便，北岸适合欣赏日出。", gallery: [art.hero, art.fuji] },
  santorini: { city: "圣托里尼", country: "希腊", caption: "希腊最美的蓝白小镇", image: art.santorini, rating: "4.9", description: "圣托里尼以蓝顶教堂和壮丽的爱琴海风光闻名。沿悬崖小径漫步，傍晚在伊亚看日落。", route: "伊亚小镇 → 费拉悬崖步道 → 卡马里黑沙滩", tip: "伊亚的日落观景台很热门，提前到达更从容。", food: "在港口试试番茄炸饼、蚕豆泥和烤章鱼。", stay: "费拉换乘便利，伊亚适合看日落，卡马里临近海滩。", gallery: ["santoriniVillage", "santorini", "santoriniCoast"] },
  paris: { city: "巴黎", country: "法国", caption: "塞纳河畔的浪漫漫步", image: art.eiffel, rating: "4.8", description: "从埃菲尔铁塔下的战神广场出发，沿塞纳河散步，黄昏登上蒙马特高地。", route: "埃菲尔铁塔 → 凯旋门 → 卢浮宫", tip: "游览热门博物馆前，先确认预约时段和闭馆日。", food: "在街角买可颂，午后去左岸喝一碗洋葱汤。", stay: "拉丁区适合步行，住在换乘站附近方便跨区。", gallery: [art.eiffel] },
  tokyo: { city: "东京", country: "日本", caption: "从浅草到东京湾", image: art.tokyo, rating: "4.8", description: "穿过浅草寺的仲见世街，沿隅田川漫步，再到台场看东京湾的夜景。", route: "浅草寺 → 上野公园 → 涩谷路口 → 台场", tip: "交通线路较多，按街区安排同一天的行程。", food: "在筑地场外市场尝寿司和玉子烧。", stay: "上野、浅草与新宿都有便捷的轨道交通。", gallery: [art.tokyo] },
  rome: { city: "罗马", country: "意大利", caption: "古城遗迹漫步", image: art.rome, rating: "4.8", description: "从斗兽场走到古罗马广场，再穿过石板巷子前往许愿池。", route: "罗马斗兽场 → 古罗马广场 → 许愿池", tip: "古迹区需要较多步行，穿舒适的鞋。", food: "不妨试试罗马胡椒奶酪面。", stay: "古城中心适合步行，火车站一带适合中转。", gallery: [art.rome] },
  barcelona: { city: "巴塞罗那", country: "西班牙", caption: "探访高迪的建筑", image: art.barcelona, rating: "4.8", description: "跟着彩色玻璃的光影逛圣家堂，傍晚爬上古埃尔公园。", route: "圣家堂 → 巴特罗之家 → 古埃尔公园", tip: "热门景点通常分时入场，出发前留意预约。", food: "去市场尝一份小食和番茄面包。", stay: "扩展区交通方便，老城区适合步行。", gallery: [art.barcelona] },
};
export function imageFor(city: string): Artwork { return Object.values(places).find(place => place.city === city)?.image ?? art.hero; }
