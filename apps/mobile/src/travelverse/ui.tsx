import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export const color = { bg: "#f6f8fb", white: "#ffffff", ink: "#17273d", muted: "#56677d", blue: "#1268cd", sky: "#42a7ff", blueSoft: "#eaf3ff", border: "#dfe7f0", orange: "#f4a644", red: "#e9505f" };
export type Icon = ComponentProps<typeof Ionicons>["name"];
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg }, container: { paddingHorizontal: 16, paddingBottom: 24, gap: 16 },
  tabs: { flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingHorizontal: 8, paddingVertical: 8, backgroundColor: color.white, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border },
  tab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 2 },
  header: { minHeight: 48, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 }, between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { color: color.ink, fontSize: 20, lineHeight: 28, fontWeight: "600" }, heading: { color: color.ink, fontSize: 18, lineHeight: 28, fontWeight: "600" }, strong: { color: color.ink, fontSize: 14, fontWeight: "700" }, body: { color: color.ink, fontSize: 14, lineHeight: 20 }, muted: { color: color.muted, fontSize: 12, lineHeight: 16 }, tiny: { color: color.muted, fontSize: 12, lineHeight: 16 },
  card: { backgroundColor: color.white, borderRadius: 16, padding: 12, gap: 12 }, button: { minHeight: 44, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, alignItems: "center", justifyContent: "center", gap: 8, flexDirection: "row" }, icon: { minWidth: 44, minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  menu: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.border },
  segment: { flexDirection: "row", alignItems: "center", gap: 8 }, segmentItem: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 18, paddingHorizontal: 10 },
  input: { color: color.ink, fontSize: 14, flex: 1, padding: 0, minHeight: 44 },
  tag: { backgroundColor: color.blueSoft, color: "#2362a5", fontSize: 10, fontWeight: "700", paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5, overflow: "hidden" },
});

export function Glyph({ name, size = 20, tint = color.ink }: { name: Icon; size?: number; tint?: string }) {
  return <Ionicons name={name} size={size} color={tint} />;
}
export function IconButton({ name, label, onPress, tint = color.ink, filled = false }: { name: Icon; label: string; onPress: () => void; tint?: string; filled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.icon, filled && { backgroundColor: "#ffffffdf" }, pressed && { opacity: .7 }]}><Glyph name={name} tint={tint} /></Pressable>;
}
export function Button({ label, onPress, icon, light = false, disabled = false }: { label: string; onPress: () => void; icon?: Icon; light?: boolean; disabled?: boolean }) {
  const tint = disabled ? color.muted : light ? color.ink : color.white;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.button, { backgroundColor: disabled ? color.border : light ? color.white : color.blue, opacity: pressed ? .8 : 1 }]}>
    <Text style={{ color: tint, fontSize: 16, lineHeight: 24, fontWeight: "600" }}>{label}</Text>
    {icon && <Glyph name={icon} size={18} tint={tint} />}
  </Pressable>;
}
export function Header({ title, back, action }: { title: string; back?: () => void; action?: ReactNode }) {
  return <View style={s.header}>{back ? <IconButton name="chevron-back" label="返回" onPress={back} /> : <View style={{ width: 44 }} />}<Text accessibilityRole="header" style={s.heading}>{title}</Text>{action ?? <View style={{ width: 44 }} />}</View>;
}
export function Section({ title, icon, onMore }: { title: string; icon?: Icon; onMore?: () => void }) {
  return <View style={s.between}><View style={[s.row, { gap: 5 }]}>{icon ? <Glyph name={icon} size={18} tint={color.blue} /> : null}<Text accessibilityRole="header" style={s.heading}>{title}</Text></View>{onMore ? <Pressable accessibilityRole="button" accessibilityLabel={`查看更多${title}`} onPress={onMore} style={[s.row, { gap: 2, minHeight: 44 }]}><Text style={s.muted}>更多</Text><Glyph name="chevron-forward" size={12} tint={color.muted} /></Pressable> : null}</View>;
}
export function Segments<T extends string>({ values, current, set, kind = "pill" }: { values: readonly T[]; current: T; set: (value: T) => void; kind?: "pill" | "line" }) {
  return <View style={s.segment}>{values.map(value => <Pressable accessibilityRole="tab" accessibilityState={{ selected: value === current }} key={value} onPress={() => set(value)} style={[s.segmentItem, { flex: 1 }, kind === "pill" ? { backgroundColor: value === current ? color.blue : "#ffffffba" } : { paddingHorizontal: 2, borderRadius: 0, borderBottomWidth: 2, borderBottomColor: value === current ? color.blue : "transparent" }]}><Text numberOfLines={1} style={{ color: kind === "pill" && value === current ? color.white : value === current ? color.ink : color.muted, fontSize: 14, fontWeight: value === current ? "600" : "500" }}>{value}</Text></Pressable>)}</View>;
}
export function MenuRow({ icon, title, onPress }: { icon: Icon; title: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={s.menu}><Glyph name={icon} size={19} /><Text style={[s.strong, { flex: 1 }]}>{title}</Text><Glyph name="chevron-forward" size={15} tint={color.muted} /></Pressable>;
}

