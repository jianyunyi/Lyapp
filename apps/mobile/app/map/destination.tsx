import { Camera, Map, Marker } from "@maplibre/maplibre-react-native";
import { useQuery } from "@tanstack/react-query";
import { Link, Stack, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, mapApi, mapFallbackConfig } from "../../src/api";

const ink = "#25283B";
const secondary = "#777B8C";
const brand = "#5967E8";
const white = "#FFFFFF";
const border = "#E8E8EF";

export default function DestinationMapScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const config = useQuery({ queryKey: ["map-config"], queryFn: () => mapApi.getConfig(), staleTime: 60 * 60 * 1000 });
  const detail = useQuery({ queryKey: ["destination", id], queryFn: () => api.getDestination(id), enabled: Boolean(id) });
  const pois = detail.data?.pois ?? [];
  const first = pois[0];
  const styleURL = config.data?.styleUrl ?? mapFallbackConfig.styleUrl;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F7F5F1" }}>
      <Stack.Screen options={{ headerShown: true, title: "地图" }} />
      {detail.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={brand} /> : null}
      {detail.isError ? <Text style={{ color: "#D95458", padding: 20 }}>{detail.error.message}</Text> : null}
      <View style={{ flex: 1 }}>
        <Map mapStyle={styleURL} style={{ flex: 1 }} logo attribution attributionPosition={{ bottom: 8, right: 8 }}>
          {first ? <Camera center={[first.coordinates.lng, first.coordinates.lat]} zoom={13} /> : null}
          {pois.map((poi) => (
            <Marker key={poi.id} lngLat={[poi.coordinates.lng, poi.coordinates.lat]}>
              <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: brand, borderWidth: 2, borderColor: white }} />
            </Marker>
          ))}
        </Map>
      </View>
      <View style={{ backgroundColor: white, borderTopWidth: 1, borderColor: border, padding: 16, gap: 10 }}>
        <Text style={{ color: ink, fontSize: 17, fontWeight: "700" }}>{detail.data?.destination.name ?? "地点"}</Text>
        <Text style={{ color: secondary, fontSize: 12 }}>{pois.length} 个地点 · {config.data?.attribution ?? mapFallbackConfig.attribution}</Text>
        {!first ? <Text style={{ color: secondary }}>该目的地暂无坐标数据，返回列表选择城市。</Text> : null}
        <Link href={{ pathname: "/destination/[id]", params: { id } }} asChild>
          <Pressable style={{ height: 46, borderRadius: 14, borderWidth: 1, borderColor: border, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: ink, fontWeight: "700" }}>返回地点列表</Text>
          </Pressable>
        </Link>
      </View>
    </SafeAreaView>
  );
}