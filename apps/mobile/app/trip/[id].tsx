import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../../src/api";

const ink = "#25283B";
const secondary = "#777B8C";
const brand = "#5967E8";
const background = "#F7F5F1";
const white = "#FFFFFF";
const border = "#E8E8EF";

export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const tripQuery = useQuery({ queryKey: ["trip", id], queryFn: () => api.getTrip(id), enabled: Boolean(id) });
  const destinationQuery = useQuery({
    queryKey: ["destination", tripQuery.data?.destinationId],
    queryFn: () => api.getDestination(tripQuery.data!.destinationId),
    enabled: Boolean(tripQuery.data?.destinationId),
  });
  const addItem = useMutation({
    mutationFn: (poiId: string) => api.addTripItem(id, tripQuery.data?.version ?? 0, { day_index: 1, poi_id: poiId }),
    onSuccess: (trip) => queryClient.setQueryData(["trip", id], trip),
  });
  const trip = tripQuery.data;
  const existingPoiIds = new Set(trip?.items.map((item) => item.poiId) ?? []);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: background }}>
      <Stack.Screen options={{ headerShown: true, title: "我的行程" }} />
      {trip ? (
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
          <View style={{ backgroundColor: "#E9E8FF", padding: 20, borderRadius: 22, gap: 8 }}>
            <Text style={{ color: brand, fontWeight: "700" }}>已保存 · 第 {trip.version} 版</Text>
            <Text style={{ color: ink, fontSize: 26, fontWeight: "800" }}>{trip.title}</Text>
            <Text style={{ color: secondary }}>预算上限 {trip.currency} {(trip.budgetTotalMinor / 100).toLocaleString()}</Text>
          </View>
          <View style={{ gap: 10 }}>
            <Text style={{ color: ink, fontSize: 19, fontWeight: "700" }}>第一天</Text>
            {trip.items.map((item, index) => {
              const poi = destinationQuery.data?.pois.find((candidate) => candidate.id === item.poiId);
              return (
                <View key={item.id} style={{ backgroundColor: white, borderWidth: 1, borderColor: border, borderRadius: 16, padding: 16, flexDirection: "row", gap: 12 }}>
                  <Text style={{ color: brand, fontWeight: "800" }}>{String(index + 1).padStart(2, "0")}</Text>
                  <Text style={{ color: ink, fontWeight: "700" }}>{poi?.name ?? item.poiId}</Text>
                </View>
              );
            })}
          </View>
          <View style={{ gap: 10 }}>
            <Text style={{ color: ink, fontSize: 19, fontWeight: "700" }}>继续添加地点</Text>
            {destinationQuery.data?.pois.filter((poi) => !existingPoiIds.has(poi.id)).map((poi) => (
              <Pressable key={poi.id} disabled={addItem.isPending} onPress={() => addItem.mutate(poi.id)} style={{ backgroundColor: white, borderWidth: 1, borderColor: border, borderRadius: 16, padding: 16, flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ color: ink, fontWeight: "700" }}>{poi.name}</Text>
                <Text style={{ color: brand, fontWeight: "700" }}>加入</Text>
              </Pressable>
            ))}
          </View>
          {addItem.isError ? <Text style={{ color: "#D95458" }}>{addItem.error.message}</Text> : null}
        </ScrollView>
      ) : (
        <Text style={{ color: secondary, padding: 20 }}>{tripQuery.isLoading ? "正在加载行程…" : tripQuery.error?.message ?? "未找到行程"}</Text>
      )}
    </SafeAreaView>
  );
}
