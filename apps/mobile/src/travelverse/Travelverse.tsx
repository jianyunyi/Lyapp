import { collect, unlocked, type CollectionCard } from "./collection";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Alert, BackHandler, Pressable, ScrollView, Share, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api";
import { Image } from "./Artwork";
import { Detail, RandomTravel, Welcome } from "./Explore";
import { Home, type HomeCollection } from "./Home";
import { matchesDestination } from "./discovery";
import { createTripForm, saveIdea, emptyTravelState, placeIds, type PlaceId, type TravelIdea, type TravelState, type TripForm } from "./model";
import { imageFor, places } from "./places";
import { Planner } from "./Planner";
import { Collection, Community, Inbox, Profile, type ProfileAction } from "./Social";
import { readTravelState, writeTravelState } from "./storage";
import { TravelMap } from "./TravelMap";
import { Button, color, Glyph, Header, MenuRow, s, Section } from "./ui";
import { KyotoPlan } from "./KyotoPlan";
import { useCatalogFavorites } from "./useCatalogFavorites";
import { useFavoritePOIs } from "./useFavoritePOIs";

const tabs = [["home", "首页", "home-outline", "home"], ["community", "广场", "chatbubbles-outline", "chatbubbles"], ["random", "随机旅行", "dice-outline", "dice"], ["inbox", "消息", "chatbubble-ellipses-outline", "chatbubble-ellipses"], ["profile", "我的", "person-outline", "person"]] as const;
type Tab = typeof tabs[number][0];
type Screen = Tab | "welcome" | "detail" | "plan" | "search" | "city" | "map" | "collection" | "favorites" | "trips" | "settings" | "kyotoPlan";

export default function Travelverse() {
  const router = useRouter();
  const catalog = useCatalogFavorites();
  const [local] = useState(() => {
    try { return { data: readTravelState(), warning: "" }; }
    catch { return { data: emptyTravelState, warning: "无法读取本机记录。新的更改会重新保存。" }; }
  });
  const [data, setData] = useState<TravelState>(local.data);
  const [warning, setWarning] = useState(local.warning);
  const [stack, setStack] = useState<Screen[]>([data.started ? "home" : "welcome"]);
  const [selected, setSelected] = useState<PlaceId>("fuji");
  const [feature, setFeature] = useState(0);
  const [collection, setCollection] = useState<HomeCollection>("精选");
  const [tips, setTips] = useState(false);
  const city = data.city ?? "北京";
  const [editing, setEditing] = useState<TravelIdea>();
  const [initial, setInitial] = useState<TripForm>(() => createTripForm());
  const screen = stack[stack.length - 1];
  const { query: favoritePOIs } = useFavoritePOIs(screen === "profile");
  const go = (next: Screen) => setStack(current => [...current, next]);
  const root = (next: Screen) => setStack(next === "home" ? ["home"] : ["home", next]);
  const back = () => setStack(current => current.length > 1 ? current.slice(0, -1) : ["home"]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stack.length < 2) return false;
      back();
      return true;
    });
    return () => subscription.remove();
  }, [stack.length]);
  function update(next: TravelState) {
    setData(next);
    try { writeTravelState(next); setWarning(""); }
    catch { setWarning("无法写入本机记录，当前更改仅在本次使用中保留。"); }
  }
  function open(id: PlaceId, showTips = false) {
    setSelected(id); setTips(showTips); go("detail");
    const collected = collect(data.collected, id);
    if (collected !== data.collected) update({ ...data, collected });
  }
  function plan(form?: TripForm, saved?: TravelIdea) {
    setEditing(saved);
    setInitial(form ?? createTripForm(city));
    go("plan");
  }
  function save(idea: TravelIdea) {
    update({ ...data, savedTrips: saveIdea(data.savedTrips, idea, editing) });
    root("trips");
  }
  function toggleFavorite(id: PlaceId) {
    const favorites = data.favorites.includes(id) ? data.favorites.filter(item => item !== id) : [...data.favorites, id];
    update({ ...data, favorites });
  }
  function planDestination(id: PlaceId) { plan(createTripForm(city, places[id].city, 3)); }
  function profile(action: ProfileAction | "community") {
    if (action === "share") {
      Alert.alert("分享出发城市", `仅分享出发城市“${city}”，不会读取或发送实时定位。`, [{ text: "取消", style: "cancel" }, { text: "选择分享方式", onPress: () => void Share.share({ message: `我的出发城市是${city}。` }).catch(() => Alert.alert("暂时无法分享")) }]);
    } else go(action);
  }
  function chooseCollection(card: CollectionCard) {
    if (unlocked(card, data.collected) || card.id === card.destination) return open(card.destination);
    const destination = places[card.destination];
    Alert.alert(card.name, `${destination.country} · ${destination.city}`, [
      { text: "返回", style: "cancel" },
      { text: "收集图鉴", onPress: () => update({ ...data, collected: collect(data.collected, card.id) }) },
    ]);
  }
  if (screen === "welcome") return <><StatusBar style="light" /><Welcome start={() => { update({ ...data, started: true }); root("home"); }} /></>;
  const favorite = data.favorites.includes(selected);
  if (screen === "detail") return <View style={s.screen}><StatusBar style="light" /><Detail id={selected} tips={tips} back={back} saved={favorite} toggle={() => toggleFavorite(selected)} plan={() => planDestination(selected)} /></View>;
  return <SafeAreaView style={[s.screen, screen === "random" && { backgroundColor: "#abd6ff" }]}><StatusBar style="dark" />
    {!!warning && <Text accessibilityRole="alert" style={[s.muted, { color: color.red, padding: 8 }]}>{warning}</Text>}
    <View style={{ flex: 1 }} key={screen}>
      {screen === "home" && <Home city={city} go={go} open={open} plan={planDestination} favorites={data.favorites} toggle={toggleFavorite}
        feature={feature} setFeature={setFeature} collection={collection} setCollection={setCollection} />}
      {screen === "community" && <Community data={data} update={update} />}
      {screen === "map" && <TravelMap openDetail={() => open("paris")} openCityMap={() => router.push("/map/destination")} />}
      {screen === "inbox" && <Inbox community={() => root("community")} />}
      {screen === "profile" && <Profile data={data} catalogCount={(catalog.data?.length ?? 0) + (favoritePOIs.data?.length ?? 0)} go={profile} />}
      {screen === "plan" && <Planner back={back} initial={initial} save={save} trips={() => go("trips")} />}
      {screen === "random" && <RandomTravel back={back} open={open} />}
      {screen === "collection" && <Collection back={back} visited={data.collected} select={chooseCollection} />}
      {(screen === "favorites" || screen === "search") && <PlaceSearch back={back} open={open} favorites={screen === "favorites" ? data.favorites : undefined} />}
      {screen === "city" && <><Header title="选择出发城市" back={back} /><ScrollView contentContainerStyle={s.container}><View style={s.card}>{["北京", "上海", "广州", "深圳", "成都", "杭州", "重庆", "西安"].map(name => <MenuRow key={name} icon={city === name ? "checkmark-circle" : "location-outline"} title={name} onPress={() => { update({ ...data, city: name }); back(); }} />)}</View></ScrollView></>}
      {screen === "settings" && <><Header title="设置" back={back} /><ScrollView contentContainerStyle={s.container}><View style={s.card}><MenuRow icon="location-outline" title={`出发地 · ${city}`} onPress={() => go("city")} /><MenuRow icon="airplane-outline" title="重看欢迎页" onPress={() => go("welcome")} /></View><Text style={s.muted}>目的地收藏、图鉴、动态和本机计划保存在此设备中。目录景点收藏和服务端行程与当前访客会话关联。目的地说明、评分、费用和示例动态仅供规划参考。</Text></ScrollView></>}
      {screen === "trips" && <><Header title="我的行程" back={back} /><ScrollView contentContainerStyle={s.container}>
        <ServiceTrips onDiscover={() => go("search")} />
        <Section title="本机旅行计划" />
        {data.savedTrips.map(item => <Pressable accessibilityRole="button" key={JSON.stringify(item)} style={[s.card, s.row]} onPress={() => plan(item, item)}><Image source={imageFor(item.destination)} style={{ width: 64, height: 68, borderRadius: 9 }} /><View style={{ flex: 1, gap: 5 }}><Text style={s.strong}>{item.origin} → {item.destination} · {item.duration} 天</Text><Text style={s.muted}>{item.departure} 至 {item.returnDate}</Text><Text style={s.muted}>预算 ¥{item.budget.join(" – ")}</Text></View><Glyph name="chevron-forward" size={14} /></Pressable>)}
        {!data.savedTrips.length && <Text style={s.muted}>还没有本机旅行计划。</Text>}
        <Button label="创建本机旅行计划" onPress={() => plan()} />
        <Section title="经典路线" /><View style={s.card}><MenuRow title="京都慢行 · 路线与预算示例" icon="calendar-outline" onPress={() => go("kyotoPlan")} /></View>
      </ScrollView></>}
      {screen === "kyotoPlan" && <KyotoPlan back={back} />}
    </View>
    {screen !== "random" && <View style={s.tabs}>{tabs.map(([to, label, icon, selectedIcon]) => {
      const active = screen === to || (screen === "map" && to === "home") || (to === "profile" && (screen === "settings" || screen === "favorites" || screen === "trips"));
      const tint = active ? color.blue : color.muted;
      return <Pressable accessibilityRole="tab" key={to} accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={() => to === "random" ? go(to) : root(to)} style={s.tab}>{to === "random" ? <View style={{ backgroundColor: color.blue, height: 44, width: 44, borderRadius: 23, justifyContent: "center", alignItems: "center" }}><Glyph name={icon} tint={color.white} size={24} /></View> : <><Glyph name={active ? selectedIcon : icon} tint={tint} size={21} /><Text style={[s.tiny, { color: tint, fontWeight: "600" }]}>{label}</Text></>}</Pressable>;
    })}</View>}
  </SafeAreaView>;
}

function ServiceTrips({ onDiscover }: { onDiscover: () => void }) {
  const router = useRouter();
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["trips"], queryFn: api.listTrips, enabled: false });
  useFocusEffect(useCallback(() => {
    void refetch();
  }, [refetch]));
  return <>
    <Section title="服务端行程" />
    {isPending && <Text accessibilityLiveRegion="polite" style={s.muted}>正在读取行程…</Text>}
    {isError && <><Text accessibilityRole="alert" style={s.muted}>暂时无法读取服务端行程。本机计划仍可使用。</Text><Button label="重试读取行程" light onPress={() => void refetch()} /></>}
    {!isError && !isPending && !data?.length && <Text style={s.muted}>还没有服务端行程。请搜索并打开一个服务端目的地开始规划。</Text>}
    {data?.map((trip) => <Pressable accessibilityRole="button" key={trip.id} style={[s.card, s.row]} onPress={() => router.push(`/trip/${trip.id}`)}>
      <Glyph name="calendar-outline" tint={color.blue} /><View style={{ flex: 1 }}><Text style={s.strong}>{trip.title}</Text><Text style={s.muted}>{trip.durationDays} 天 · {trip.memberCount} 人 · {trip.items.length} 个停靠点</Text></View><Glyph name="chevron-forward" size={14} />
    </Pressable>)}
    <Button label="搜索目的地" light onPress={onDiscover} />
  </>;
}

function PlaceSearch({ favorites, open, back }: { favorites?: PlaceId[]; open: (id: PlaceId) => void; back: () => void }) {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const router = useRouter();
  const remote = useQuery({ queryKey: ["destinations", submitted], queryFn: () => api.searchDestinations(submitted), enabled: !favorites && !!submitted });
  const catalog = useCatalogFavorites();
  const { query: savedPOIs, change: changePOI } = useFavoritePOIs(Boolean(favorites));
  const poiMatches = (savedPOIs.data ?? []).filter(poi => matchesDestination(query, poi.id, [poi.name, poi.category]));
  const catalogMatches = favorites ? (catalog.data ?? []).filter(place => matchesDestination(query, place.id, [place.name, place.countryName])) : [];
  const matches = (favorites ?? placeIds).filter(id => {
    const { country, city, caption, route } = places[id];
    return matchesDestination(query, id, [country, city, caption, route]);
  });
  return <><Header title={favorites ? "我的收藏" : "探索目的地"} back={back} /><ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
    <View style={[s.card, s.row, { paddingVertical: 8 }]}><Glyph name="search-outline" tint={color.muted} /><TextInput accessibilityLabel="搜索目的地" placeholder="搜索目的地或景点" value={query} onChangeText={text => { setQuery(text); setSubmitted(""); }} onSubmitEditing={() => setSubmitted(query.trim())} returnKeyType="search" style={s.input} />{!favorites && <Pressable accessibilityRole="button" onPress={() => setSubmitted(query.trim())} style={{ paddingVertical: 8 }}><Text style={{ fontWeight: "700", color: color.blue }}>搜索</Text></Pressable>}</View>
    {matches.map(id => <Pressable accessibilityRole="button" key={id} style={[s.card, s.row]} onPress={() => open(id)}><Image source={places[id].image} style={{ width: 70, height: 76, borderRadius: 11 }} /><View style={{ flex: 1, gap: 6 }}><Text style={s.heading}>{places[id].country} · {places[id].city}</Text><Text style={s.muted}>{places[id].caption}</Text></View><Glyph name="chevron-forward" size={14} /></Pressable>)}
    {catalogMatches.map(place => <View style={s.card} key={place.id}>
      <MenuRow icon="location-outline" title={[place.name, place.countryName].filter(Boolean).join(" · ")} onPress={() => router.push({ pathname: "/destination/[id]", params: { id: place.id } })} />
      <Pressable accessibilityRole="button" accessibilityLabel={`取消收藏${place.name}`} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }} onPress={() => {
        try { catalog.setSaved(place, false); }
        catch { Alert.alert("无法更新收藏", "请检查设备存储后重试。"); }
      }}><Text style={{ color: color.blue }}>取消收藏</Text></Pressable>
    </View>)}
    {favorites && catalog.isError && <><Text accessibilityRole="alert" style={s.muted}>暂时无法读取目录收藏。</Text><Button light label="重试读取收藏" onPress={() => void catalog.refetch()} /></>}
    {favorites && catalog.isPending && <Text style={s.muted}>正在读取目录收藏…</Text>}
    {favorites && <>
      <Section title="景点收藏" />
      {savedPOIs.isPending && <Text accessibilityLiveRegion="polite" style={s.muted}>正在读取景点收藏…</Text>}
      {savedPOIs.isError && <><Text accessibilityRole="alert" style={s.muted}>暂时无法读取景点收藏。</Text><Button light label="重试读取景点收藏" onPress={() => void savedPOIs.refetch()} /></>}
      {changePOI.isError && <Text accessibilityRole="alert" style={s.muted}>暂时无法取消收藏，请重试。</Text>}
      {poiMatches.map(poi => <View style={s.card} key={poi.id}>
        <MenuRow title={poi.name} icon="pin-outline" onPress={() => router.push({ pathname: "/destination/[id]", params: { id: poi.destinationId } })} />
        <Button light label={`取消收藏${poi.name}`} disabled={changePOI.isPending} onPress={() => changePOI.mutate({ poi, saved: false })} />
      </View>)}
    </>}
    {!matches.length && !catalogMatches.length && (!favorites || catalog.isSuccess && savedPOIs.isSuccess && !poiMatches.length) && <Text style={s.muted}>{favorites ? (query.trim() ? "暂无匹配的收藏。" : "还没有收藏。打开目的地详情即可收藏。") : "本机暂无匹配，点击搜索可继续查询在线目的地。"}</Text>}
    {submitted && !favorites ? <><Section title="在线目的地" />{remote.isLoading && <Text style={s.muted}>正在查询…</Text>}{remote.isError ? <Pressable onPress={() => void remote.refetch()}><Text style={s.muted}>当前无法联网，点击重试。</Text></Pressable> : null}{remote.data?.items.map(place => <MenuRow icon="location-outline" key={place.id} title={place.name} onPress={() => router.push({ pathname: "/destination/[id]", params: { id: place.id } })} />)}{remote.data && remote.data.items.length === 0 && <Text style={s.muted}>没有匹配的在线目的地。</Text>}</> : null}
  </ScrollView></>;
}
