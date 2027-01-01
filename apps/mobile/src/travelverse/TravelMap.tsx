import { parisPins as pins } from "../../assets/travelverse/paris";
import { artworkFrames } from "../../assets/travelverse/artwork";
import { Image } from "./Artwork";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import type { CameraRef } from "@maplibre/maplibre-react-native";
import { mapApi } from "../api";
import { art, places } from "./places";
import { Button, color, Glyph, IconButton, s, Segments } from "./ui";

let nativeMap: typeof import("@maplibre/maplibre-react-native") | undefined;
try { nativeMap = require("@maplibre/maplibre-react-native"); } catch { /* The bundled preview still works without native map modules. */ }
const modes = ["地图", "精选", "路线"] as const;
const preview = artworkFrames.map;
const center: [number, number] = [2.324, 48.862];

const openExternalMap = (url: string) => void Linking.openURL(url).catch(() => Alert.alert("暂时无法打开地图"));

export function TravelMap({ openDetail, openCityMap }: { openDetail: () => void; openCityMap: () => void }) {
  const [mode, setMode] = useState<typeof modes[number]>("地图");
  const [pin, setPin] = useState<typeof pins[number]>(pins[0]);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const camera = useRef<CameraRef>(null);
  const config = useQuery({ queryKey: ["map-config"], queryFn: mapApi.getConfig, staleTime: 3_600_000 });
  const choose = (next: typeof pin) => { setPin(next); camera.current?.easeTo({ center: [...next.point], duration: 400 }); };
  const showRoute = () => {
    setMode("路线");
    camera.current?.fitBounds([2.288, 48.846, 2.352, 48.876], { padding: { top: 45, right: 32, bottom: 65, left: 32 }, duration: 420 });
  };
  const reset = () => { setPin(pins[0]); camera.current?.easeTo({ center, zoom: 12.1, duration: 360 }); };
  const badge = (item: typeof pin) => <View style={{ width: 29, height: 29, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: 16, borderBottomRightRadius: 5, backgroundColor: item.tint, borderColor: color.white, borderWidth: 2, justifyContent: "center", alignItems: "center" }}><Glyph name={item.icon} size={15} tint={color.white} /></View>;
  const Map = nativeMap?.Map, Camera = nativeMap?.Camera, Marker = nativeMap?.Marker;
  const live = !!Map && loaded && !failed;
  const previewTarget = (x: number, y: number, label: string, onPress: () => void, selected = false) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={{ position: "absolute", left: `${(x - preview.x) / preview.width * 100}%`, top: `${(y - preview.y) / preview.height * 100}%`, width: 44, height: 44, borderRadius: 22, borderWidth: selected ? 2 : 0, borderColor: "#ffffffdf", transform: [{ translateX: -22 }, { translateY: -22 }] }} />;
  return <View style={{ flex: 1, paddingHorizontal: 12, gap: 10, paddingBottom: 8 }}>
    <Button light label="搜索地名或地址" icon="search-outline" onPress={openCityMap} />
    <Segments values={modes} current={mode} set={next => next === "路线" ? showRoute() : setMode(next)} />
    <View style={{ flex: 1, minHeight: 180, borderRadius: 18, backgroundColor: "#d9ebdd", overflow: "hidden" }}>
      {Map && Camera && Marker && config.data && !failed && <Map mapStyle={config.data.mapStyle} style={{ flex: 1, opacity: loaded ? 1 : 0 }} pointerEvents={loaded ? "auto" : "none"} onDidFinishLoadingMap={() => setLoaded(true)} onDidFailLoadingMap={() => setFailed(true)} logo={false} attribution attributionPosition={{ left: 6, bottom: 5 }}>
        <Camera ref={camera} initialViewState={{ center, zoom: 12.1 }} />
        {pins.map(item => <Marker key={item.id} id={item.id} lngLat={[...item.point]} onPress={() => choose(item)}>{badge(item)}</Marker>)}
      </Map>}
      {live ? <View style={{ gap: 8, right: 11, bottom: 12, position: "absolute" }}><IconButton name="navigate-outline" label="查看路线" onPress={showRoute} filled /><IconButton name="locate-outline" label="回到巴黎中心" onPress={reset} filled /></View> : <Image source={art.map} stretch style={StyleSheet.absoluteFillObject}>
        {pins.map(item => previewTarget(item.x, item.y, item.title, () => choose(item), item.id === pin.id))}
        {previewTarget(722, 318, "查看路线", showRoute)}
        {previewTarget(722, 358, "回到巴黎中心", reset)}
        <Text pointerEvents="none" style={{ position: "absolute", bottom: 6, left: 6, backgroundColor: "#ffffffde", color: color.ink, fontSize: 10, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 4 }}>巴黎示意图</Text>
      </Image>}
      {mode === "精选" && <View style={[s.card, { margin: 10, position: "absolute", left: 0, top: 0, right: 0, padding: 6 }]}><View style={[s.row, { gap: 3, flexWrap: "wrap" }]}>{pins.slice(0, 4).map(item => <Pressable key={item.id} accessibilityRole="button" onPress={() => choose(item)} style={{ padding: 7 }}><Text style={{ color: item.id === pin.id ? color.blue : color.ink, fontSize: 11, fontWeight: "700" }}>{item.title}</Text></Pressable>)}</View></View>}
    </View>
    {mode === "路线" ? <View style={s.card}><Text style={s.strong}>巴黎一日漫步 · 路线示例</Text><Text style={s.muted}>埃菲尔铁塔 → 凯旋门 → 卢浮宫</Text><Button label="在地图应用打开" icon="navigate-outline" onPress={() => openExternalMap("https://www.google.com/maps/dir/?api=1&origin=Eiffel+Tower+Paris&destination=Louvre+Paris&waypoints=Arc+de+Triomphe+Paris&travelmode=walking")} /></View> : <View style={[s.card, s.row]}><Image source={places.paris.image} style={{ width: 84, height: 88, borderRadius: 11 }} /><View style={{ gap: 6, flex: 1, alignItems: "flex-start" }}><Text style={s.heading}>{pin.title}</Text><Text style={s.muted}>{pin.note}</Text><Button label={pin.id === "eiffel" ? "查看详情" : "在地图应用打开"} onPress={() => pin.id === "eiffel" ? openDetail() : openExternalMap(`https://www.google.com/maps/search/?api=1&query=${pin.point[1]},${pin.point[0]}`)} /></View></View>}
  </View>;
}

