import { useMutation, useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../../src/api";
import { createTripWithPois } from "../../src/tripFlow";

const ink = "#25283B", secondary = "#777B8C", brand = "#5967E8", bg = "#F7F5F1", white = "#FFFFFF", border = "#E8E8EF";

export default function NewTripScreen() {
  const { destinationId } = useLocalSearchParams<{ destinationId: string }>();
  const router = useRouter();
  const [title, setTitle] = useState("周末旅行");
  const [budget, setBudget] = useState("3000");
  const [selected, setSelected] = useState<string[]>([]);
  const detail = useQuery({ queryKey: ["destination", destinationId], queryFn: () => api.getDestination(destinationId), enabled: Boolean(destinationId) });
  const create = useMutation({
    mutationFn: async () => {
      if (!detail.data) throw new Error("目的地信息尚未加载");
      const trip = await createTripWithPois(api, {
        title: title.trim() || `${detail.data.destination.name}旅行`,
        destination_id: detail.data.destination.id,
        member_count: 1,
        currency: "CNY",
        budget_total_minor: Math.max(0, Number(budget) || 0) * 100,
      }, selected);
      return trip.id;
    },
    onSuccess: (id) => router.replace(`/trip/${id}`),
  });
  const toggle = (id: string) => setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);

  return <SafeAreaView style={{ flex: 1, backgroundColor: bg }}>
    <Stack.Screen options={{ headerShown: true, title: "创建行程" }} />
    {detail.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={brand} /> : null}
    {detail.data ? <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
      <Text style={{ color: ink, fontSize: 26, fontWeight: "800" }}>把想法排进日程</Text>
      <Text style={{ color: secondary }}>{detail.data.destination.name} · 选择想去的地点，创建第一版行程草稿。</Text>
      <View style={{ gap: 8 }}><Text style={{ color: ink, fontWeight: "700" }}>行程名称</Text><TextInput value={title} onChangeText={setTitle} style={{ height: 52, borderWidth: 1, borderColor: border, borderRadius: 14, backgroundColor: white, paddingHorizontal: 14, color: ink }} /></View>
      <View style={{ gap: 8 }}><Text style={{ color: ink, fontWeight: "700" }}>总预算（CNY）</Text><TextInput value={budget} onChangeText={setBudget} keyboardType="decimal-pad" style={{ height: 52, borderWidth: 1, borderColor: border, borderRadius: 14, backgroundColor: white, paddingHorizontal: 14, color: ink }} /></View>
      <View style={{ gap: 10 }}><Text style={{ color: ink, fontWeight: "700", fontSize: 17 }}>选择地点</Text>{detail.data.pois.map((poi) => <Pressable key={poi.id} onPress={() => toggle(poi.id)} style={{ backgroundColor: white, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: selected.includes(poi.id) ? brand : border, flexDirection: "row", justifyContent: "space-between" }}><View><Text style={{ color: ink, fontWeight: "700" }}>{poi.name}</Text><Text style={{ color: secondary, marginTop: 4 }}>{poi.category}</Text></View><Text style={{ color: selected.includes(poi.id) ? brand : secondary, fontWeight: "700" }}>{selected.includes(poi.id) ? "已选择" : "选择"}</Text></Pressable>)}</View>
      {create.isError ? <Text style={{ color: "#D95458" }}>{create.error.message}</Text> : null}
      <Pressable disabled={create.isPending} onPress={() => create.mutate()} style={{ height: 54, backgroundColor: create.isPending ? "#9999D8" : brand, borderRadius: 16, alignItems: "center", justifyContent: "center" }}><Text style={{ color: white, fontSize: 16, fontWeight: "700" }}>{create.isPending ? "正在保存…" : "创建并保存行程"}</Text></Pressable>
    </ScrollView> : null}
  </SafeAreaView>;
}
