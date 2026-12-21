import { useQuery } from "@tanstack/react-query";
import { Link } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../src/api";

const colors = { ink: "#25283B", secondary: "#777B8C", brand: "#5967E8", bg: "#F7F5F1", white: "#FFFFFF", border: "#E8E8EF" };

export default function HomeScreen() {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const destinations = useQuery({ queryKey: ["destinations", submitted], queryFn: () => api.searchDestinations(submitted) });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 20 }}>
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.brand, fontSize: 13, fontWeight: "800", letterSpacing: 1.4 }}>TRAVELVERSE</Text>
          <Text style={{ color: colors.ink, fontSize: 30, fontWeight: "800" }}>发现下一次出发</Text>
          <Text style={{ color: colors.secondary, fontSize: 15 }}>先选一个目的地，再把灵感变成可执行的旅程。</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => setSubmitted(query.trim())}
            placeholder="搜索目的地，例如 京都"
            placeholderTextColor={colors.secondary}
            returnKeyType="search"
            style={{ flex: 1, height: 52, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, color: colors.ink, fontSize: 16 }}
          />
          <Pressable onPress={() => setSubmitted(query.trim())} style={{ minWidth: 76, height: 52, borderRadius: 16, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: colors.white, fontWeight: "700" }}>搜索</Text>
          </Pressable>
        </View>
        <View style={{ gap: 12 }}>
          <Text style={{ color: colors.ink, fontSize: 20, fontWeight: "700" }}>目的地灵感</Text>
          {destinations.isLoading ? <ActivityIndicator color={colors.brand} /> : null}
          {destinations.isError ? <Text style={{ color: "#D95458" }}>{destinations.error.message}</Text> : null}
          {destinations.data?.items.map((destination) => (
            <Link key={destination.id} href={`/destination/${destination.id}`} asChild>
              <Pressable style={{ backgroundColor: colors.white, borderRadius: 20, padding: 18, gap: 10, borderWidth: 1, borderColor: colors.border }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={{ color: colors.ink, fontSize: 22, fontWeight: "800" }}>{destination.name}</Text>
                  <Text style={{ color: colors.brand, fontWeight: "700" }}>查看 →</Text>
                </View>
                <Text style={{ color: colors.secondary }}>{destination.recommendationReason}</Text>
                <Text style={{ color: colors.secondary, fontSize: 13 }}>
                  预算参考 {destination.budgetRange ? `${destination.budgetRange.currency} ${(destination.budgetRange.minMinor / 100).toLocaleString()}–${(destination.budgetRange.maxMinor / 100).toLocaleString()}` : "待补充"}
                  {destination.budgetRange?.isEstimate ? " · 估算" : ""}
                </Text>
                <Text style={{ color: colors.secondary, fontSize: 12 }}>数据状态：{destination.sourceMeta.freshnessStatus} · 样本数据</Text>
              </Pressable>
            </Link>
          ))}
          {!destinations.isLoading && !destinations.isError && destinations.data?.items.length === 0 ? <Text style={{ color: colors.secondary }}>暂时没有匹配结果，试试其他目的地。</Text> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
