import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "./Artwork";
import { features, nextFeature } from "./discovery";
import type { PlaceId } from "./model";
import { places } from "./places";
import { color, Glyph, IconButton, s, Section } from "./ui";

const shortcuts = [
  ["行程规划", "calendar-outline", "plan"],
  ["避雷指南", "shield-checkmark-outline", "tips"],
  ["旅行地图", "map-outline", "map"],
  ["旅行图鉴", "images-outline", "collection"],
] as const;
const collections = {
  精选: ["kyoto", "santorini", "tokyo", "paris"],
  日本: ["fuji", "kyoto", "tokyo"],
  欧洲: ["rome", "barcelona", "paris", "santorini"],
} as const satisfies Record<string, readonly PlaceId[]>;
export type HomeCollection = keyof typeof collections;
type Props = {
  city: string;
  feature: number;
  setFeature: (index: number) => void;
  collection: HomeCollection;
  setCollection: (name: HomeCollection) => void;
  go: (screen: "city" | "search" | "inbox" | "map" | "collection") => void;
  open: (id: PlaceId, tips?: boolean) => void;
  plan: (id: PlaceId) => void;
  favorites: PlaceId[];
  toggle: (id: PlaceId) => void;
};

export function Home({ city, feature, setFeature, collection, setCollection, go, open, plan, favorites, toggle }: Props) {
  const { width, height } = useWindowDimensions();
  const current = features[feature];
  const place = places[current.id];
  const compact = height < 740 || width < 360;
  const columns = width >= 740 ? 4 : 2;
  const cardWidth = (width - 32 - (columns - 1) * 12) / columns;
  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.container}>
    <View style={[s.between, styles.toolbar]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`切换出发地，当前${city}`} onPress={() => go("city")} style={[s.row, styles.city]}>
        <Glyph name="location" tint={color.blue} /><Text style={s.strong}>{city}</Text><Glyph name="chevron-down" size={14} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="搜索目的地或景点" style={[s.row, styles.search]} onPress={() => go("search")}>
        <Glyph name="search-outline" size={18} tint={color.muted} /><Text numberOfLines={1} style={[s.muted, styles.flex]}>搜索目的地或景点</Text>
      </Pressable>
      <IconButton name="notifications-outline" label="消息通知" onPress={() => go("inbox")} />
    </View>
    <Image source={current.photo} style={[styles.hero, { minHeight: compact ? 216 : Math.min(344, Math.max(264, width * .62)) }]}>
      <LinearGradient colors={["#0a1d3500", "#0a1d359e", "#0a1d35bf"]} locations={[0, .4, 1]} style={styles.caption}>
        <View style={styles.location}><Glyph name="location" size={16} tint={color.white} /><Text style={styles.white}>{place.country} · {current.region}</Text></View>
        <View style={[s.row, styles.heading]} accessibilityLiveRegion="polite">
          <Text style={[styles.name, compact && styles.compactName]}>{place.city}</Text>
          <Text style={styles.english}>{current.title}</Text>
        </View>
        <Text style={[s.muted, styles.white]}>{current.line}</Text>
        <View style={[s.between, styles.actions]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`查看${place.city}攻略`} onPress={() => open(current.id)}
            style={({ pressed }) => [s.button, styles.guide, pressed && styles.pressed]}>
            <Text style={s.strong}>查看攻略</Text><Glyph name="arrow-forward" size={18} />
          </Pressable>
          <View style={s.row}>
            {([-1, 1] as const).map(step => <Pressable key={step} accessibilityRole="button"
              accessibilityLabel={step === -1 ? "上一个目的地" : "下一个目的地"}
              onPress={() => setFeature(nextFeature(feature, step))}
              style={({ pressed }) => [s.icon, styles.arrow, pressed && styles.pressed]}>
              <Glyph name={step === -1 ? "arrow-back" : "arrow-forward"} tint={color.white} />
            </Pressable>)}
          </View>
        </View>
      </LinearGradient>
    </Image>
    <View style={styles.shortcuts}>
      {shortcuts.map(([label, icon, action]) => <Pressable key={action} accessibilityRole="button"
        style={({ pressed }) => [styles.shortcut, pressed && styles.selected]}
        onPress={() => {
          if (action === "tips") open(current.id, true);
          else if (action === "plan") plan(current.id);
          else go(action);
        }}>
        <Glyph name={icon} size={24} tint={color.blue} /><Text style={styles.label}>{label}</Text>
      </Pressable>)}
    </View>
    <View style={styles.filters}>
      <Section title="热门目的地" onMore={() => go("search")} />
      <View style={s.row}>{(Object.keys(collections) as HomeCollection[]).map(name =>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: collection === name }} key={name}
          onPress={() => setCollection(name)} style={[styles.filter, collection === name && styles.selected]}>
          <Text style={[s.body, collection === name && styles.selectedLabel]}>{name}</Text>
        </Pressable>
      )}</View>
    </View>
    <View style={styles.grid}>
      {collections[collection].map(id => {
        const item = places[id];
        const saved = favorites.includes(id);
        return <View key={id} style={{ width: cardWidth }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`查看${item.city}攻略`} onPress={() => open(id)}
            style={({ pressed }) => pressed && styles.pressed}>
            <Image source={item.image} style={styles.photo} focalY={id === "fuji" ? .72 : .5} />
            <View style={[s.between, styles.placeLabel]}>
              <Text style={[s.strong, styles.flex]}>{item.city}</Text>
              <View style={styles.location}><Glyph name="star" size={14} tint={color.orange} /><Text style={styles.label}>{item.rating}</Text></View>
            </View>
            <Text style={s.muted}>{item.caption}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: saved }} accessibilityLabel={`${saved ? "取消收藏" : "收藏"}${item.city}`}
            style={styles.favorite} hitSlop={4} onPress={() => toggle(id)}>
            <Glyph name={saved ? "heart" : "heart-outline"} tint={saved ? color.red : color.ink} />
          </Pressable>
        </View>;
      })}
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  toolbar: { paddingTop: 12 },
  city: { minHeight: 44, gap: 4 },
  search: { flex: 1, minHeight: 44, borderRadius: 24, paddingHorizontal: 12, gap: 8, backgroundColor: color.white },
  hero: { borderRadius: 16, backgroundColor: "#183957" },
  caption: { flexGrow: 1, justifyContent: "flex-end", padding: 16, gap: 8 },
  location: { flexDirection: "row", alignItems: "center", gap: 4 },
  heading: { flexWrap: "wrap", alignItems: "baseline" },
  white: { color: color.white },
  name: { color: color.white, fontWeight: "600", fontSize: 36, lineHeight: 40 },
  compactName: { fontSize: 30, lineHeight: 36 },
  english: { fontSize: 18, lineHeight: 28, color: color.white, fontWeight: "500" },
  actions: { marginTop: 8 },
  guide: { backgroundColor: color.white, borderRadius: 24 },
  arrow: { borderColor: "#ffffffaa", borderWidth: 1, backgroundColor: "#1023385c" },
  pressed: { opacity: .78 },
  shortcuts: { backgroundColor: color.white, padding: 8, flexDirection: "row", borderRadius: 16 },
  shortcut: { flex: 1, minHeight: 64, alignItems: "center", justifyContent: "center", borderRadius: 8, gap: 4 },
  label: { fontSize: 12, lineHeight: 16, color: color.ink, fontWeight: "600" },
  filters: { gap: 8 },
  filter: { paddingHorizontal: 16, borderRadius: 24, minHeight: 40, justifyContent: "center" },
  selected: { backgroundColor: color.blueSoft },
  selectedLabel: { color: color.blue, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 16 },
  photo: { aspectRatio: 1.24, width: "100%", borderRadius: 12, backgroundColor: color.border },
  placeLabel: { marginTop: 8, marginBottom: 2 },
  favorite: { position: "absolute", top: 8, right: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: "#fffffff0", alignItems: "center", justifyContent: "center" },
});
