import { useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "./Artwork";
import { art, places } from "./places";
import { pickNextPlace, placeIds, type PlaceId } from "./model";
import { Button, color, Glyph, Header, IconButton, s, Section, Segments } from "./ui";

export function Welcome({ start }: { start: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 700;
  return <LinearGradient colors={["#126ed4", "#7ebcfa", "#2677bb", "#183450"]} locations={[0, 0.38, 0.67, 1]} style={{ flex: 1 }}>
    <Image source={art.welcome} style={{ position: "absolute", top: "35%", height: Math.min(width * 1.26, height * 0.61), left: 0, right: 0 }} />
    <LinearGradient colors={["#7ab6fb", "#7ab6fb00"]} style={{ position: "absolute", top: "34.9%", height: "7%", width: "100%" }} />
    <View style={{ alignItems: "center", paddingTop: insets.top + 18, justifyContent: "center", height: "37%" }}>
      <View style={[s.row, { gap: 12 }]}>
        <Glyph name="airplane" size={32} tint={color.white} />
        <Text accessibilityRole="header" style={{ color: color.white, fontWeight: "700", fontSize: compact ? 36 : 48 }}>去旅行吧！</Text>
      </View>
      <Text style={{ color: color.white, fontWeight: "700", marginTop: compact ? 12 : 16, fontSize: 16, letterSpacing: 1 }}>探索世界 · 记录旅途</Text>
    </View>
    <LinearGradient colors={["#162c4500", "#142f49", "#142f49"]} locations={[0, 0.78, 1]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "32%", paddingHorizontal: "15%", paddingBottom: insets.bottom + 38, justifyContent: "flex-end" }}>
      <Pressable accessibilityRole="button" onPress={start} style={[s.row, { justifyContent: "center", backgroundColor: "#ffffffef", borderRadius: 32, minHeight: 58 }]}><Text style={s.heading}>开启旅程</Text><Glyph name="arrow-forward" /></Pressable>
    </LinearGradient>
  </LinearGradient>;
}

const tabs = ["攻略", "行程", "景点", "美食", "住宿", "避雷"] as const;
export function Detail({ id, back, saved, toggle, plan, tips }: { id: PlaceId; back: () => void; saved: boolean; toggle: () => void; plan: () => void; tips: boolean }) {
  const place = places[id];
  const [tab, setTab] = useState<typeof tabs[number]>(tips ? "避雷" : "攻略");
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [main, ...rest] = place.gallery;
  return <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}>
    <Image source={place.image} focalY={id === "fuji" ? .72 : .5} style={{ height: Math.max(310, height * 0.46) }}>
      <LinearGradient colors={["#1534593d", "transparent", "#132435c9"]} locations={[0, 0.43, 1]} style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 4, paddingHorizontal: 17, paddingBottom: 16, justifyContent: "space-between" }]}>
        <View style={s.between}><IconButton name="chevron-back" label="返回" filled onPress={back} /><View style={s.row}><IconButton name={saved ? "heart" : "heart-outline"} label={saved ? "取消收藏" : "收藏"} filled tint={color.red} onPress={toggle} /><IconButton name="share-outline" label="分享" filled onPress={() => void Share.share({ message: `${place.city} · ${place.caption}\n${place.description}` }).catch(() => {})} /></View></View>
        <View style={{ gap: 6 }}><Text style={{ color: color.white, fontSize: 30, fontWeight: "700" }}>{place.city}</Text><Text style={{ color: color.white, fontWeight: "600", fontSize: 16 }}>{place.caption}</Text>
          <View style={[s.row, { gap: 4 }]}><Glyph name="star" tint="#ffd16b" size={18} /><Text style={{ color: "#ffd16b", fontWeight: "700" }}>{place.rating}</Text><Text style={[s.muted, { color: color.white }]}>（示例评分）</Text></View>
        </View>
      </LinearGradient>
    </Image>
    <View style={[s.container, { paddingTop: 8, gap: 12 }]}>
      <Segments values={tabs} current={tab} set={setTab} kind="line" />
      {tab === "行程" || tab === "景点" ? <View style={s.card}>
        {place.route.split(" → ").map((name, i) => <View key={name} style={[s.row, { minHeight: 36 }]}>
          {tab === "行程" ? <Text style={[s.strong, { color: color.blue }]}>第 {i + 1} 站</Text> : <Glyph name="location-outline" tint={color.blue} />}
          <Text style={s.body}>{name}</Text>
        </View>)}
      </View> : <Text style={[s.body, { lineHeight: 24 }]}>{{ 攻略: place.description, 避雷: place.tip, 美食: place.food, 住宿: place.stay }[tab]}</Text>}
      {tab === "攻略" && place.gallery.length > 1 && <View style={[s.row, { height: 155, gap: 8 }]}>
        <Image source={main} style={{ flex: 1, height: "100%", borderRadius: 12 }} />
        <View style={{ flex: 1, height: "100%", gap: 8 }}>{rest.map(source => <Image key={source} source={source} focalY={source === "fuji" ? .72 : .5} style={{ flex: 1, borderRadius: 12 }} />)}</View>
      </View>}
      <View style={[s.card, { padding: 16, gap: 16 }]}>
        <Section title={`${place.city} 3 天经典路线`} icon="location-outline" />
        {tab !== "行程" && tab !== "景点" && <Text style={s.body}>{place.route}</Text>}
        <Button label="用这条路线规划" icon="arrow-forward" onPress={plan} />
      </View>
    </View>
  </ScrollView>;
}
export function RandomTravel({ back, open }: { back: () => void; open: (id: PlaceId) => void }) {
  const [result, setResult] = useState<PlaceId | null>(null);
  const { height } = useWindowDimensions();
  return <View style={{ flex: 1, backgroundColor: "#c8e5ff" }}><Header title="随机旅行" back={back} />
    <Image source={art.dice} style={{ flex: 1, width: "100%", maxWidth: height * (result ? 0.56 : 0.64), alignSelf: "center" }} />
    <View style={{ gap: 9, paddingTop: 15, paddingBottom: 36, paddingHorizontal: 25 }}><Text style={[s.title, { textAlign: "center", color: "#174689" }]}>{result ? `${places[result].country} · ${places[result].city}` : "让命运决定下一站"}</Text><Text style={[s.body, { textAlign: "center", color: "#255999", marginBottom: 13 }]}>{result ? places[result].caption : "来一场说走就走的旅行吧！"}</Text>
      <Button label={result ? "再掷一次" : "掷骰子"} icon="dice" onPress={() => setResult(pickNextPlace(placeIds, result) ?? null)} />
      {result && <Button label="查看目的地" light icon="arrow-forward" onPress={() => open(result)} />}
    </View>
  </View>;
}
