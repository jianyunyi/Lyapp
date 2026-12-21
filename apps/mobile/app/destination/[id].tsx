import { useQuery } from "@tanstack/react-query";
import { Link, Stack, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../../src/api";

const ink = "#25283B";
const secondary = "#777B8C";
const brand = "#5967E8";
const background = "#F7F5F1";
const white = "#FFFFFF";
const border = "#E8E8EF";

export default function DestinationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useQuery({ queryKey: ["destination", id], queryFn: () => api.getDestination(id), enabled: Boolean(id) });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: background }}>
      <Stack.Screen options={{ headerShown: true, title: "目的地" }} />
      {detail.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={brand} /> : null}
      {detail.isError ? <Text style={{ color: "#D95458", padding: 20 }}>{detail.error.message}</Text> : null}
      {detail.data ? (
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
          <View style={{ backgroundColor: "#E9E8FF", borderRadius: 24, padding: 24, gap: 8 }}>
            <Text style={{ color: brand, fontWeight: "700" }}>{detail.data.destination.countryName}</Text>
            <Text style={{ color: ink, fontSize: 30, fontWeight: "800" }}>{detail.data.destination.name}</Text>
            <Text style={{ color: secondary }}>{detail.data.destination.recommendationReason}</Text>
          </View>
          <View style={{ backgroundColor: white, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: border, gap: 8 }}>
            <Text style={{ color: ink, fontSize: 18, fontWeight: "700" }}>预算参考</Text>
            <Text style={{ color: secondary }}>
              {detail.data.destination.budgetRange
                ? `${detail.data.destination.budgetRange.currency} ${(detail.data.destination.budgetRange.minMinor / 100).toLocaleString()}–${(detail.data.destination.budgetRange.maxMinor / 100).toLocaleString()} / 人`
                : "暂无可靠预算"}
            </Text>
            <Text style={{ color: secondary, fontSize: 12 }}>样本数据 · {detail.data.destination.sourceMeta.freshnessStatus} · 金额为估算参考</Text>
          </View>
          <View style={{ gap: 10 }}>
            <Text style={{ color: ink, fontSize: 20, fontWeight: "700" }}>可以加入行程的地点</Text>
            {detail.data.pois.map((poi) => (
              <View key={poi.id} style={{ backgroundColor: white, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: border, gap: 4 }}>
                <Text style={{ color: ink, fontWeight: "700", fontSize: 16 }}>{poi.name}</Text>
                <Text style={{ color: secondary }}>{poi.category}</Text>
              </View>
            ))}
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
