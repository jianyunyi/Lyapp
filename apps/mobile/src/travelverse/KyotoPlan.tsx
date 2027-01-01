import { useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { budgets, days, initialData, moveStop, placeStop, stopIds, totals, type Day, type LocalData } from "../ios/plan";
import { readData, writeData } from "../ios/storage";
import { Button, Header, IconButton, s, Section } from "./ui";

const stops = { temple: "清水寺", canal: "祇园白川" };
export function KyotoPlan({ back }: { back: () => void }) {
  const [data, setData] = useState(() => { try { return readData(); } catch { return initialData; } });
  const [day, setDay] = useState<Day>(28);
  const { draft } = data;
  const summary = totals(data.saved ?? draft);
  function update(next: LocalData) {
    setData(next);
    try { writeData(next); } catch { Alert.alert("保存失败", "当前更改仅在本次使用期间保留。"); }
  }
  return <><Header title="京都慢行" back={back} /><ScrollView contentContainerStyle={s.container}>
    <View style={s.row}>{days.map(value => <View key={value} style={{ flex: 1 }}><Button label={`第 ${value - 27} 天`} light={day !== value} onPress={() => setDay(value)} /></View>)}</View>
    <View style={s.card}><Section title="路线顺序" />{draft.stops.filter(item => item.day === day).map(item => <View style={s.between} key={item.id}><Text style={s.strong}>{stops[item.id]}</Text><View style={s.row}>{([-1, 1] as const).map(direction => <IconButton key={direction} name={direction < 0 ? "arrow-up" : "arrow-down"} label={`${direction < 0 ? "上移" : "下移"}${stops[item.id]}`} onPress={() => update({ ...data, draft: moveStop(draft, item.id, direction) })} />)}</View></View>)}{stopIds.filter(id => !draft.stops.some(item => item.day === day && item.id === id)).map(id => <Button key={id} label={`将${stops[id]}移到今天`} onPress={() => update({ ...data, draft: placeStop(draft, id, day) })} />)}</View>
    <Section title="预算上限 / 人" /><View style={s.row}>{budgets.map(budget => <View key={budget} style={{ flex: 1 }}><Button label={`¥${budget}`} light={budget !== draft.budget} onPress={() => update({ ...data, draft: { ...draft, budget } })} /></View>)}</View>
    <Button label="保存行程" onPress={() => update({ ...data, saved: draft })} />
    <View style={s.card}><Text style={s.strong}>{data.saved ? "已保存的行程" : "当前草稿"} · 京都慢行</Text><Text style={s.body}>已计划 ¥{summary.planned} · {summary.remaining < 0 ? "超出" : "剩余"} ¥{Math.abs(summary.remaining)}</Text><Text style={s.muted}>预算为示例估算。路线与草稿会保存在本机。</Text></View>
  </ScrollView></>;
}
