import { Camera, Map, Marker, type CameraRef } from "@maplibre/maplibre-react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { hasMapCoordinates, placeMapUrl, sourceLabel, type PoiSummary } from "@travelverse/contracts";
import { useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, mapApi } from "../../src/api";
import { PlaceSearch } from "../../src/travelverse/PlaceSearch";
import { Button, color, s } from "../../src/travelverse/ui";

const { blue: brand, bg: background, white } = color;

export default function DestinationMapScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <DestinationMap key={id} id={id} />;
}

function DestinationMap({ id }: { id?: string }) {
  const router = useRouter();
  const config = useQuery({ queryKey: ["map-config"], queryFn: () => mapApi.getConfig(), staleTime: 60 * 60 * 1000 });
  const detail = useQuery({ queryKey: ["destination", id], queryFn: () => api.getDestination(id!), enabled: Boolean(id) });
  const [choosingCity, setChoosingCity] = useState(!id);
  const cities = useQuery({ queryKey: ["map-cities"], queryFn: () => api.searchDestinations(""), enabled: choosingCity });
  const pois = detail.data?.pois ?? [];
  const [selectedId, setSelectedId] = useState("");
  const [onlinePlace, setOnlinePlace] = useState<PoiSummary>();
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const camera = useRef<CameraRef>(null);
  const [center, setCenter] = useState<{ lat: number; lng: number }>();
  const nearby = useMutation({ mutationFn: ({ lat, lng }: { lat: number; lng: number }) => mapApi.nearby(id!, lat, lng) });
  const nearbyPois = (nearby.data?.items ?? []).filter(poi => !pois.some(existing => existing.id === poi.id));
  const displayed = [...pois, ...nearbyPois];
  const positioned = displayed.filter(poi => hasMapCoordinates(poi.coordinates));
  const selected = onlinePlace ?? displayed.find(poi => poi.id === selectedId) ?? positioned[0];
  const initial = selected && hasMapCoordinates(selected.coordinates) ? selected : positioned[0];
  function select(poi: PoiSummary) {
    setOnlinePlace(undefined);
    setSelectedId(poi.id);
    if (loaded && hasMapCoordinates(poi.coordinates)) {
      camera.current?.easeTo({ center: [poi.coordinates.lng, poi.coordinates.lat], duration: 350 });
    }
  }
  function locate(place: PoiSummary) {
    setOnlinePlace(place);
    if (loaded) camera.current?.easeTo({ center: [place.coordinates.lng, place.coordinates.lat], zoom: 13, duration: 350 });
  }
  function openMap(place: PoiSummary) {
    void Linking.openURL(placeMapUrl(place.coordinates)).catch(() => Alert.alert("暂时无法打开地图"));
  }

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} style={{ flex: 1, backgroundColor: background }}>
      <Stack.Screen options={{ headerShown: true, title: "地图" }} />
      {detail.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={brand} /> : null}
      {detail.isError && <View style={s.container}><Text accessibilityRole="alert" style={s.muted}>{detail.error.message}</Text><Button label="重试读取地点" onPress={() => void detail.refetch()} /></View>}
      {initial && config.data && !failed && <View style={{ flex: 1, minHeight: 160, maxHeight: 360 }}>
        <Map key={attempt} mapStyle={config.data.mapStyle} style={{ flex: 1 }} logo attribution attributionPosition={{ bottom: 8, right: 8 }}
          onDidFinishLoadingMap={() => {
            setLoaded(true);
            if (onlinePlace) camera.current?.jumpTo({ center: [onlinePlace.coordinates.lng, onlinePlace.coordinates.lat], zoom: 13 });
          }}
          onDidFailLoadingMap={() => { setLoaded(false); setFailed(true); }}
          onRegionWillChange={() => setCenter(undefined)}
          onRegionDidChange={({ nativeEvent }) => {
            const [longitude, lat] = nativeEvent.center;
            const lng = ((longitude + 180) % 360 + 360) % 360 - 180;
            setCenter(Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lat) <= 90 ? { lat, lng } : undefined);
          }}>
          <Camera ref={camera} initialViewState={{ center: [initial.coordinates.lng, initial.coordinates.lat], zoom: 13 }} />
          {onlinePlace && <Marker key={onlinePlace.id} id={onlinePlace.id} lngLat={[onlinePlace.coordinates.lng, onlinePlace.coordinates.lat]}>
            <View style={{ width: 22, height: 22, borderRadius: 12, backgroundColor: color.red, borderWidth: 2, borderColor: white }} />
          </Marker>}
          {positioned.map(poi => {
            const active = selected?.id === poi.id;
            return <Marker id={poi.id} key={poi.id} lngLat={[poi.coordinates.lng, poi.coordinates.lat]} onPress={() => select(poi)}>
              <View style={{ width: active ? 22 : 16, height: active ? 22 : 16, borderRadius: 12, backgroundColor: active ? color.red : brand, borderWidth: 2, borderColor: white }} />
            </Marker>;
          })}
        </Map>
      </View>}
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.container, { paddingTop: 12 }]}>
        <PlaceSearch selected={onlinePlace?.id} onSelect={locate} />
        {onlinePlace && <View style={s.card}>
          <Text accessibilityLiveRegion="polite" style={s.strong}>{onlinePlace.name}</Text>
          {onlinePlace.address && onlinePlace.address !== onlinePlace.name && <Text style={s.muted}>{onlinePlace.address}</Text>}
          <Text style={s.tiny}>{sourceLabel(onlinePlace.sourceMeta)}</Text>
          <Button light label="在地图应用打开" icon="navigate-outline" onPress={() => openMap(onlinePlace)} />
        </View>}
        <View style={s.between}><Text style={[s.heading, { flex: 1 }]}>{detail.data?.destination.name ?? "城市目录"}</Text>{id && <Button light label={choosingCity ? "收起城市" : "切换城市"} onPress={() => setChoosingCity(value => !value)} />}</View>
        {choosingCity && <View style={s.card}>
          {cities.isLoading && <ActivityIndicator color={brand} />}
          {cities.isError && <Button label="重试读取城市" onPress={() => void cities.refetch()} />}
          {cities.data?.items.map(city => <Button light label={`${city.name} · ${city.countryName}`} key={city.id} disabled={city.id === id} onPress={() => router.replace({ pathname: "/map/destination", params: { id: city.id } })} />)}
          {cities.data?.items.length === 0 && <Text style={s.muted}>目录暂无城市。</Text>}
        </View>}
        {detail.data && <Text style={s.muted}>{displayed.length} 个地点 · {positioned.length} 个可在地图查看</Text>}
        {detail.data && !pois.length && <Text style={s.muted}>该目的地暂无关联地点。</Text>}
        {pois.length > 0 && !positioned.length && <Text style={s.muted}>这些地点暂无地图坐标，可继续查看列表。</Text>}
        {failed && initial && <View style={s.card}><Text accessibilityRole="alert" style={s.muted}>底图加载失败，仍可查看地点列表。</Text><Button light label="重试底图" onPress={() => { setCenter(undefined); setAttempt(value => value + 1); setFailed(false); }} /></View>}
        {initial && config.data && !failed && <Text style={s.tiny}>{config.data.attribution}</Text>}
        {id && !onlinePlace && positioned.length > 0 && !failed && (config.data?.searchProvider === "off" ? <Text style={s.muted}>附近地点搜索暂不可用。</Text> : <Button light label={nearby.isPending ? "正在搜索…" : "搜索地图中心附近 3 公里"} disabled={!loaded || nearby.isPending || !center || !config.data} onPress={() => { if (center) nearby.mutate(center); }} />)}
        {nearby.isError && <Text accessibilityRole="alert" style={s.muted}>暂时无法搜索附近地点，仍可查看目录地点。</Text>}
        {nearby.data && <Text style={s.tiny}>{nearbyPois.length ? `上次搜索新增 ${nearbyPois.length} 个地点 · ${nearby.data.attribution}` : "上次搜索未找到新的地点。"}</Text>}
        {displayed.map(poi => {
          const active = selected?.id === poi.id;
          const hasCoordinates = hasMapCoordinates(poi.coordinates);
          return <View key={poi.id} style={[s.card, { borderWidth: 1, borderColor: active ? brand : color.border }]}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => select(poi)} style={{ minHeight: 44, justifyContent: "center", gap: 4 }}>
              <Text style={s.strong}>{poi.name}</Text>
              <Text style={s.muted}>{poi.category} · {sourceLabel(poi.sourceMeta)}{hasCoordinates ? "" : " · 暂无坐标"}</Text>
            </Pressable>
            {active && hasCoordinates && <Button light label="在地图应用打开" icon="navigate-outline" onPress={() => openMap(poi)} />}
          </View>;
        })}
        {detail.data && id && <Link href={{ pathname: "/destination/[id]", params: { id } }} asChild>
          <Pressable style={s.card} accessibilityRole="link"><Text style={s.strong}>查看目的地详情</Text></Pressable>
        </Link>}
      </ScrollView>
    </SafeAreaView>
  );
}
