import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../../src/api";
import { createTripWithPois, parseTripInputs } from "../../src/tripFlow";
import { color } from "../../src/travelverse/ui";

const { ink, muted: secondary, blue: brand, bg: background, white, border } = color;

export default function NewTripScreen() {
  const { destinationId } = useLocalSearchParams<{ destinationId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("周末旅行");
  const [budget, setBudget] = useState("3000");
  const [days, setDays] = useState("3");
  const [members, setMembers] = useState("1");
  const [selected, setSelected] = useState<string[]>([]);
  const detail = useQuery({ queryKey: ["destination", destinationId], queryFn: () => api.getDestination(destinationId), enabled: Boolean(destinationId) });
  const create = useMutation({
    mutationFn: async () => {
      if (!detail.data) throw new Error("目的地信息尚未加载");
      return createTripWithPois(api, {
        title: title.trim() || `${detail.data.destination.name}旅行`,
        destination_id: detail.data.destination.id,
        currency: "CNY",
        ...parseTripInputs(days, members, budget),
      }, selected);
    },
    onSuccess: (trip) => {
      queryClient.setQueryData(["trip", trip.id], trip);
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      router.replace(`/trip/${trip.id}`);
    },
  });
  const toggle = (id: string) => setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);

  return <SafeAreaView edges={["left", "right", "bottom"]} style={{ flex: 1, backgroundColor: background }}>
    <Stack.Screen options={{ headerShown: true, title: "创建行程" }} />
    {detail.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={brand} /> : null}
    {!detail.data && !detail.isLoading && <View style={{ padding: 20, gap: 10 }}><Text accessibilityRole="alert" style={{ color: color.red }}>{detail.error?.message ?? "缺少目的地信息"}</Text>{destinationId && <Pressable accessibilityRole="button" onPress={() => void detail.refetch()}><Text style={{ color: brand }}>重试</Text></Pressable>}</View>}
    {detail.data ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 18 }}>
      <Text style={{ color: ink, fontSize: 26, fontWeight: "800" }}>把想法排进日程</Text>
      <Text style={{ color: secondary }}>{detail.data.destination.name} · 选择想去的地点，创建第一版行程草稿。</Text>
      <View style={{ gap: 8 }}><Text style={{ color: ink, fontWeight: "700" }}>行程名称</Text><TextInput accessibilityLabel="行程名称" editable={!create.isPending} maxLength={200} value={title} onChangeText={setTitle} style={inputStyle} /></View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1, gap: 8 }}><Text style={{ color: ink, fontWeight: "700" }}>天数（1–14）</Text><TextInput accessibilityLabel="行程天数" editable={!create.isPending} value={days} onChangeText={setDays} keyboardType="number-pad" style={inputStyle} /></View>
        <View style={{ flex: 1, gap: 8 }}><Text style={{ color: ink, fontWeight: "700" }}>人数</Text><TextInput accessibilityLabel="人数" editable={!create.isPending} value={members} onChangeText={setMembers} keyboardType="number-pad" style={inputStyle} /></View>
      </View>
      <View style={{ gap: 8 }}><Text style={{ color: ink, fontWeight: "700" }}>总预算（CNY）</Text><TextInput accessibilityLabel="总预算" editable={!create.isPending} value={budget} onChangeText={setBudget} keyboardType="decimal-pad" style={inputStyle} /></View>
      <View style={{ gap: 10 }}><Text style={{ color: ink, fontWeight: "700", fontSize: 17 }}>选择地点（可选）</Text>{detail.data.pois.map((poi) => <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected.includes(poi.id), disabled: create.isPending }} disabled={create.isPending} key={poi.id} onPress={() => toggle(poi.id)} style={{ backgroundColor: white, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: selected.includes(poi.id) ? brand : border, flexDirection: "row", justifyContent: "space-between" }}><View><Text style={{ color: ink, fontWeight: "700" }}>{poi.name}</Text><Text style={{ color: secondary, marginTop: 4 }}>{poi.category}</Text></View><Text style={{ color: selected.includes(poi.id) ? brand : secondary, fontWeight: "700" }}>{selected.includes(poi.id) ? "已选择" : "选择"}</Text></Pressable>)}</View>
      {!selected.length && <Text style={{ color: secondary }}>可以先建立空白行程，稍后添加地点。</Text>}
      {create.isError ? <Text accessibilityRole="alert" style={{ color: color.red }}>{create.error.message}</Text> : null}
      <Pressable accessibilityRole="button" disabled={create.isPending} onPress={() => create.mutate()} style={{ height: 54, backgroundColor: create.isPending ? color.sky : brand, borderRadius: 16, alignItems: "center", justifyContent: "center" }}><Text style={{ color: white, fontSize: 16, fontWeight: "700" }}>{create.isPending ? "正在保存…" : "创建并保存行程"}</Text></Pressable>
    </ScrollView> : null}
  </SafeAreaView>;
}

const inputStyle = { height: 52, borderWidth: 1, borderColor: border, borderRadius: 14, backgroundColor: white, paddingHorizontal: 14, color: ink };
