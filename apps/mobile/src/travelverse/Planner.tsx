import { Image } from "./Artwork";
import { useRef, useState } from "react";
import { Keyboard, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { budgetLimits, buildTravelIdea, createTripForm, updateBudget, type Budget, type TravelIdea, type TripForm } from "./model";
import { places } from "./places";
import { Button, color, Glyph, Header, IconButton, s } from "./ui";

function BudgetSlider({ budget, set }: { budget: Budget; set: (budget: Budget) => void }) {
  const { min, max, step } = budgetLimits;
  const [width, setWidth] = useState(1);
  const rail = useRef<View>(null);
  const moving = useRef<"min" | "max">("min");
  const left = useRef(0);
  const pos = (v: number) => (v - min) / (max - min) * width;
  const value = (x: number) => min + ((x - left.current) / width) * (max - min);
  return <View ref={rail} style={{ marginHorizontal: 13, height: 42, justifyContent: "center" }} onLayout={e => setWidth(e.nativeEvent.layout.width)}
    onStartShouldSetResponder={() => true} onResponderGrant={e => {
      const x = e.nativeEvent.pageX;
      rail.current?.measureInWindow(origin => {
        left.current = origin;
        moving.current = value(x) < (budget[0] + budget[1]) / 2 ? "min" : "max";
        set(updateBudget(budget, moving.current, value(x)));
      });
    }} onResponderMove={e => set(updateBudget(budget, moving.current, value(e.nativeEvent.pageX)))}>
    <View pointerEvents="none" style={{ backgroundColor: "#cfd9ef", height: 7, borderRadius: 7 }}><View style={{ position: "absolute", left: pos(budget[0]), right: width - pos(budget[1]), top: 0, bottom: 0, borderRadius: 7, backgroundColor: color.blue }} /></View>
    {(["min", "max"] as const).map((thumb, i) => <View key={thumb} pointerEvents="none" accessible accessibilityRole="adjustable" accessibilityLabel={i ? "最高预算" : "最低预算"} accessibilityValue={{ min, max, now: budget[i] }} accessibilityActions={[{ name: "increment" }, { name: "decrement" }]} onAccessibilityAction={e => set(updateBudget(budget, thumb, budget[i] + (e.nativeEvent.actionName === "increment" ? step : -step)))} style={{ position: "absolute", left: pos(budget[i]) - 10, height: 20, width: 20, backgroundColor: color.white, borderWidth: 2, borderColor: color.blue, borderRadius: 12 }} />)}
  </View>;
}

export function Planner({ back, initial, save, trips }: { back: () => void; initial?: TripForm; save: (idea: TravelIdea) => void; trips: () => void }) {
  const { width } = useWindowDimensions();
  const dateInput = { minWidth: 0, width: 0, fontSize: width < 360 ? 12 : 14, fontWeight: "700" as const };
  const [form, setForm] = useState<TripForm>(() => initial ?? createTripForm());
  const [chosen, setChosen] = useState<TravelIdea | undefined>(() => buildTravelIdea(form).idea);
  const scroll = useRef<ScrollView>(null);
  const destination = Object.values(places).find(item => item.city === chosen?.destination);
  const [error, setError] = useState("");
  const change = (fields: Partial<TripForm>) => { setForm({ ...form, ...fields }); setError(""); setChosen(undefined); };
  const generate = () => {
    const result = buildTravelIdea(form);
    setError(result.error ?? "");
    setChosen(result.idea);
    Keyboard.dismiss();
    if (result.idea) requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
  };
  return <><Header title="行程规划" back={back} /><ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.container}>
    <View style={[s.row, { gap: 3 }]}>{(["origin", "destination"] as const).map((field, i) => <View key={field} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 4 }}>
      {i === 1 && <IconButton name="swap-horizontal" tint={color.blue} label="对调出发地和目的地" onPress={() => change({ origin: form.destination, destination: form.origin })} />}
      <View style={[s.card, { flex: 1, gap: 0 }]}><Text style={s.muted}>{i ? "目的地" : "出发地"}</Text><TextInput accessibilityLabel={i ? "目的地" : "出发地"} style={[s.input, { fontSize: 16, fontWeight: "600", flex: undefined }]} value={form[field]} onChangeText={text => change({ [field]: text })} /></View>
    </View>)}</View>
    <View style={[s.card, { gap: 1 }]}><Text style={s.muted}>出行时间</Text><View style={[s.row, { gap: 5 }]}><TextInput accessibilityLabel="出发日期" placeholder="YYYY-MM-DD" maxLength={10} value={form.departure} onChangeText={departure => change({ departure })} style={[s.input, dateInput]} /><Text style={s.muted}>至</Text><TextInput accessibilityLabel="返程日期" placeholder="YYYY-MM-DD" maxLength={10} value={form.returnDate} onChangeText={returnDate => change({ returnDate })} style={[s.input, dateInput]} /><Glyph name="calendar-outline" size={17} tint={color.muted} /></View></View>
    <View style={[s.card, { gap: 3 }]}><Text style={s.muted}>人均预算范围</Text><Text style={s.heading}>¥ {form.budget[0]} – {form.budget[1]}</Text><BudgetSlider budget={form.budget} set={budget => change({ budget })} /></View>
    {!!error && <Text accessibilityRole="alert" style={{ color: color.red }}>{error}</Text>}
    <Button label="生成行程方案" icon="sparkles" onPress={generate} />
    <View style={s.between}>
      <Text accessibilityRole="header" style={s.heading}>推荐方案</Text>
      <Pressable accessibilityRole="button" onPress={trips} style={[s.row, { minHeight: 44, gap: 4 }]}>
        <Text style={s.muted}>我的行程</Text><Glyph name="chevron-forward" size={14} tint={color.muted} />
      </Pressable>
    </View>
    {chosen ? <View style={[s.card, { padding: 16, gap: 16 }]}>
      <View style={s.row}>
        {destination && <Image source={destination.image} focalY={destination.image === "fuji" ? .72 : .5} style={{ width: 80, height: 88, borderRadius: 12 }} />}
        <View style={{ flex: 1, gap: 4 }} accessibilityLiveRegion="polite">
          <Text style={s.heading}>{chosen.destination} {chosen.duration} 日游</Text>
          <Text style={[s.strong, { color: color.blue, fontSize: 16 }]}>
            {chosen.samplePrice ? `¥${chosen.samplePrice.toLocaleString("zh-CN")}` : chosen.budget.map(value => `¥${value.toLocaleString("zh-CN")}`).join(" – ")}
          </Text>
          <Text style={s.muted}>{chosen.samplePrice ? "人均示例估算" : "人均预算"} · {chosen.origin}出发</Text>
        </View>
      </View>
      <Text style={s.body}>{destination?.route ?? `${chosen.destination}自由行，抵达后探索市区，返程前预留交通时间。`}</Text>
      <Button label="保存行程" icon="arrow-forward" onPress={() => save(chosen)} />
    </View> : <Text style={s.muted}>调整后点击「生成行程方案」，查看新的推荐方案。</Text>}
  </ScrollView></>;
}

