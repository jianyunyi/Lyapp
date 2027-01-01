import { maxRouteStops, moveRouteStop, moveRouteStopToDay, routeDraft, routeInput, type DraftStop, type Trip } from "@travelverse/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useNavigation } from "expo-router";
import { usePreventRemove } from "@react-navigation/native";
import { useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiRequestError } from "../../src/api";
import { color, s } from "../../src/travelverse/ui";
import { TripExpenses } from "../../src/travelverse/TripExpenses";

export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery({ queryKey: ["trip", id], queryFn: () => api.getTrip(id), enabled: Boolean(id) });
  return <SafeAreaView edges={["left", "right", "bottom"]} style={s.screen}>
    <Stack.Screen options={{ headerShown: true, title: "我的行程" }} />
    {query.data ? <TripEditor key={id} initial={query.data} /> : <View style={{ padding: 20, gap: 12 }}>
      <Text style={s.body}>{query.isLoading ? "正在加载行程…" : query.error?.message ?? "未找到行程"}</Text>
      {query.isError && <Action label="重试读取" onPress={() => void query.refetch()} />}
    </View>}
  </SafeAreaView>;
}

function TripEditor({ initial }: { initial: Trip }) {
  const navigation = useNavigation();
  const client = useQueryClient();
  const [trip, setTrip] = useState(initial);
  const [stops, setStops] = useState(() => routeDraft(initial.items));
  const [day, setDay] = useState(1);
  const [message, setMessage] = useState("");
  const [expenseDirty, setExpenseDirty] = useState(false);
  const [expensePending, setExpensePending] = useState(false);
  const nextKey = useRef(0);
  const [moveKey, setMoveKey] = useState<string>();
  const destination = useQuery({ queryKey: ["destination", trip.destinationId], queryFn: () => api.getDestination(trip.destinationId) });
  const pois = destination.data?.pois ?? [];
  const days = Array.from({ length: trip.durationDays }, (_, index) => index + 1);
  const today = stops.filter(({ item }) => item.dayIndex === day);
  const canAdd = pois.filter((poi) => !today.some(({ item }) => item.poiId === poi.id));
  const dirty = JSON.stringify(routeInput(stops)) !== JSON.stringify(routeInput(routeDraft(trip.items)));
  const accept = (saved: Trip) => {
    setTrip(saved);
    setStops(routeDraft(saved.items));
    client.setQueryData(["trip", trip.id], saved);
    void client.invalidateQueries({ queryKey: ["trips"] });
  };
  const save = useMutation({
    mutationFn: () => api.replaceTripRoute(trip, routeInput(stops)),
    onSuccess: (saved) => { accept(saved); setMessage("路线已保存"); },
  });
  const reload = useMutation({
    mutationFn: () => api.getTrip(trip.id),
    onSuccess: (saved) => { accept(saved); save.reset(); setMessage("已载入最新路线"); },
  });
  const busy = save.isPending || reload.isPending;
  const conflict = save.error instanceof ApiRequestError && save.error.status === 409;
  usePreventRemove(dirty || busy || expenseDirty || expensePending, ({ data }) => {
    if (busy || expensePending) {
      Alert.alert("正在处理行程", "请等本次操作完成后再返回。");
      return;
    }
    Alert.alert("放弃未保存的修改？", "离开后仅保留已保存的路线和费用。", [
      { text: "继续编辑", style: "cancel" },
      { text: "放弃并离开", style: "destructive", onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  function edit(update: (value: DraftStop[]) => DraftStop[]) {
    setStops(update); setMessage("");
    if (!conflict) save.reset();
  }
  const amount = (minor: number) => `${trip.currency} ${(minor / 100).toLocaleString("zh-CN", { maximumFractionDigits: 2 })}`;

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16 }}>
    <View style={[s.card, { padding: 20, backgroundColor: color.blueSoft }]}>
      <Text style={[s.strong, { color: color.blue }]}>第 {trip.version} 版{dirty ? " · 有未保存修改" : " · 已保存"}</Text>
      <Text accessibilityRole="header" style={[s.title, { fontSize: 24 }]}>{trip.title}</Text>
      <Text style={s.body}>{trip.durationDays} 天 · {trip.memberCount} 人 · {destination.data?.destination.name ?? "旅行"}</Text>
      <Text style={s.strong}>预算上限 {amount(trip.budgetTotalMinor)}</Text>
      <Text style={s.muted}>人均约 {amount(Math.floor(trip.budgetTotalMinor / trip.memberCount))} · 计划金额</Text>
    </View>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {days.map((value) => <Action key={value} label={`第 ${value} 天`} selected={value === day} onPress={() => { setDay(value); setMoveKey(undefined); }} />)}
    </View>
    <Text accessibilityRole="header" style={s.heading}>第 {day} 天的安排</Text>
    {!today.length && <Text style={s.muted}>这一天还没有安排，可从下方添加地点。</Text>}
    {today.map(({ item, key }, index) => {
      const name = pois.find((poi) => poi.id === item.poiId)?.name ?? item.poiId;
      return <View key={key} style={s.card}>
        <Text style={s.strong}>{index + 1}. {name}</Text>
        {!!item.note && <Text style={s.muted}>{item.note}</Text>}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <Action label="上移" description={`上移${name}`} disabled={busy || index === 0} onPress={() => edit((value) => moveRouteStop(value, key, -1))} />
          <Action label="下移" description={`下移${name}`} disabled={busy || index === today.length - 1} onPress={() => edit((value) => moveRouteStop(value, key, 1))} />
          {days.length > 1 && <Action label="改天" description={`更改${name}的天数`} disabled={busy} onPress={() => setMoveKey(moveKey === key ? undefined : key)} />}
          <Action label="移除" description={`移除${name}`} disabled={busy} onPress={() => edit((value) => value.filter((stop) => stop.key !== key))} />
        </View>
        {moveKey === key && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{days.filter((value) => value !== day).map((value) =>
          <Action key={value} label={`移到第 ${value} 天`} disabled={busy} onPress={() => { edit((current) => moveRouteStopToDay(current, key, value)); setMoveKey(undefined); }} />)}</View>}
      </View>;
    })}
    <Text accessibilityRole="header" style={s.heading}>添加到第 {day} 天</Text>
    {destination.isPending && <Text style={s.muted}>正在加载地点…</Text>}
    {destination.isError && <Action label="地点加载失败，点击重试" onPress={() => void destination.refetch()} />}
    {destination.isSuccess && !canAdd.length && <Text style={s.muted}>没有可添加的地点。</Text>}
    {stops.length >= maxRouteStops && <Text style={s.muted}>一份路线最多保存 {maxRouteStops} 个停靠点。</Text>}
    {canAdd.map((poi) => <Action key={poi.id} label={`添加 ${poi.name}`} disabled={busy || stops.length >= maxRouteStops} onPress={() => {
      const key = `draft_${++nextKey.current}`;
      edit((value) => [...value, { key, item: { dayIndex: day, poiId: poi.id } }]);
    }} />)}
    <Action label={save.isPending ? "正在保存…" : "保存路线"} selected disabled={busy || !dirty || conflict} onPress={() => save.mutate()} />
    <Action label={reload.isPending ? "正在载入…" : "载入服务端路线"} disabled={busy} onPress={() => {
      if (!dirty) reload.mutate();
      else Alert.alert("载入最新路线？", "本次修改将被放弃。", [{ text: "取消", style: "cancel" }, { text: "载入", onPress: () => reload.mutate() }]);
    }} />
    {conflict && <Text style={s.muted}>本次修改仍在这里，可在重新载入前查看。</Text>}
    {(reload.error || save.error) && <Text accessibilityRole="alert" style={[s.body, { color: color.red }]}>{(reload.error ?? save.error)?.message}</Text>}
    {!!message && <Text accessibilityLiveRegion="polite" style={s.muted}>{message}</Text>}
    <TripExpenses tripId={trip.id} onDirty={setExpenseDirty} onPending={setExpensePending} />
  </ScrollView>;
}

function Action({ label, description, onPress, selected, disabled }: { label: string; description?: string; onPress: () => void; selected?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={description ?? label} accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress}
    style={[s.button, { backgroundColor: selected ? color.blue : color.blueSoft, opacity: disabled ? .45 : 1 }]}>
    <Text style={[s.strong, { color: selected ? color.white : color.blue }]}>{label}</Text>
  </Pressable>;
}
