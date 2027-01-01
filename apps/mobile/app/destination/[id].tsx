import { useQuery } from "@tanstack/react-query";
import { capturedDate, freshnessLabel, sourceLabel, sourceLink } from "@travelverse/contracts";
import { Link, Stack, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../../src/api";
import { Button, color, s } from "../../src/travelverse/ui";
import { useCatalogFavorites } from "../../src/travelverse/useCatalogFavorites";
import { useFavoritePOIs } from "../../src/travelverse/useFavoritePOIs";

const { ink, muted: secondary, blue: brand, bg: background, white, border } = color;

export default function DestinationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useQuery({ queryKey: ["destination", id], queryFn: () => api.getDestination(id), enabled: Boolean(id) });
  const source = detail.data?.destination.sourceMeta;
  const link = sourceLink(source?.sourceUrl);
  const favorites = useCatalogFavorites();
  const { query: savedPOIs, change: changePOI } = useFavoritePOIs(Boolean(detail.data?.pois.length));
  const saved = favorites.data?.some(place => place.id === id) ?? false;

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} style={{ flex: 1, backgroundColor: background }}>
      <Stack.Screen options={{ headerShown: true, title: "目的地" }} />
      {detail.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={brand} /> : null}
      {detail.isError && <View style={s.container}><Text accessibilityRole="alert" style={s.muted}>{detail.error.message}</Text><Button label="重试读取目的地" onPress={() => void detail.refetch()} /></View>}
      {detail.data ? (
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
          <View style={{ backgroundColor: color.blueSoft, borderRadius: 24, padding: 24, gap: 8 }}>
            <Text style={{ color: brand, fontWeight: "700" }}>{detail.data.destination.countryName}</Text>
            <Text style={{ color: ink, fontSize: 30, fontWeight: "800" }}>{detail.data.destination.name}</Text>
            <Text style={{ color: secondary }}>{detail.data.destination.recommendationReason}</Text>
          </View>
          <Button light label={saved ? "取消收藏" : "收藏目的地"} icon={saved ? "heart" : "heart-outline"} disabled={favorites.isPending} onPress={() => {
            try { favorites.setSaved(detail.data.destination, !saved); }
            catch { Alert.alert("无法更新收藏", "请检查设备存储后重试。"); }
          }} />
          <View style={{ backgroundColor: white, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: border, gap: 8 }}>
            <Text style={{ color: ink, fontSize: 18, fontWeight: "700" }}>预算参考</Text>
            <Text style={{ color: secondary }}>
              {detail.data.destination.budgetRange
                ? `${detail.data.destination.budgetRange.currency} ${(detail.data.destination.budgetRange.minMinor / 100).toLocaleString()}–${(detail.data.destination.budgetRange.maxMinor / 100).toLocaleString()} / 人`
                : "暂无可靠预算"}
            </Text>
            {detail.data.destination.budgetRange?.isEstimate && <Text style={s.tiny}>金额为估算参考。</Text>}
            {source && <Text style={s.tiny}>{sourceLabel(source)} · {freshnessLabel(source.freshnessStatus)} · {capturedDate(source.capturedAt) ?? "采集日期未知"}</Text>}
            {link && <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(link).catch(() => Alert.alert("暂时无法打开来源"))}><Text style={{ color: brand, paddingVertical: 8 }}>查看来源</Text></Pressable>}
          </View>
          <View style={{ gap: 10 }}>
            <Text style={{ color: ink, fontSize: 20, fontWeight: "700" }}>可以加入行程的地点</Text>
            {!detail.data.pois.length && <Text style={s.muted}>暂无关联地点，也可以先建立空白行程。</Text>}
            {savedPOIs.isError && <><Text accessibilityRole="alert" style={s.muted}>暂时无法读取景点收藏。</Text><Button light label="重试读取收藏" onPress={() => void savedPOIs.refetch()} /></>}
            {changePOI.isError && <Text accessibilityRole="alert" style={s.muted}>暂时无法更新景点收藏，请重试。</Text>}
            {detail.data.pois.map((poi) => {
              const poiSaved = savedPOIs.data?.some(item => item.id === poi.id) ?? false;
              return (
              <View key={poi.id} style={{ backgroundColor: white, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: border, gap: 4 }}>
                <Text style={{ color: ink, fontWeight: "700", fontSize: 16 }}>{poi.name}</Text>
                <Text style={{ color: secondary }}>{poi.category}</Text>
                <Text style={s.tiny}>{sourceLabel(poi.sourceMeta)} · {freshnessLabel(poi.sourceMeta.freshnessStatus)}</Text>
                <Button light label={poiSaved ? `取消收藏${poi.name}` : `收藏${poi.name}`} icon={poiSaved ? "heart" : "heart-outline"}
                  disabled={!savedPOIs.data || changePOI.isPending} onPress={() => changePOI.mutate({ poi, saved: !poiSaved })} />
              </View>
            ); })}
          </View>
          <Link href={{ pathname: "/map/destination", params: { id } }} asChild>
            <Pressable style={{ height: 54, borderRadius: 16, borderWidth: 1, borderColor: brand, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: brand, fontSize: 16, fontWeight: "700" }}>在地图上查看</Text>
            </Pressable>
          </Link>
          <Link href={{ pathname: "/trip/new", params: { destinationId: id } }} asChild>
            <Pressable style={{ height: 54, backgroundColor: brand, borderRadius: 16, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: white, fontSize: 16, fontWeight: "700" }}>开始规划行程</Text>
            </Pressable>
          </Link>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}
