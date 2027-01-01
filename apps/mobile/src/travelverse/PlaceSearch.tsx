import { useMutation } from "@tanstack/react-query";
import { hasMapCoordinates, isPlaceQuery, type PoiSummary } from "@travelverse/contracts";
import { useState } from "react";
import { Keyboard, Pressable, Text, TextInput, View } from "react-native";
import { mapApi } from "../api";
import { Button, color, Glyph, s } from "./ui";

export function PlaceSearch({ selected, onSelect }: { selected?: string; onSelect: (place: PoiSummary) => void }) {
  const [draft, setDraft] = useState("");
  const search = useMutation({ mutationFn: mapApi.searchPlaces });
  const canSearch = !search.isPending && isPlaceQuery(draft);
  function submit() {
    if (!canSearch) return;
    Keyboard.dismiss();
    search.mutate(draft);
  }

  return <View style={s.card}>
    <Text accessibilityRole="header" style={s.heading}>搜索地名或地址</Text>
    <View style={s.row}>
      <TextInput accessibilityLabel="搜索地名或地址" value={draft} onChangeText={value => {
        setDraft(value);
        search.reset();
      }} editable={!search.isPending} autoCapitalize="none" autoCorrect={false} returnKeyType="search"
        placeholder="例如 京都清水寺" placeholderTextColor={color.muted} onSubmitEditing={submit}
        style={[s.input, { paddingHorizontal: 12, backgroundColor: color.bg, borderRadius: 12 }]} />
      <Button label="搜索" disabled={!canSearch} onPress={submit} />
    </View>
    {search.isError ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.muted}>{search.error.message}。你仍可浏览城市目录。</Text>
      : <Text accessibilityLiveRegion="polite" style={s.muted}>{search.isPending ? "正在搜索地点…" : search.data ? search.data.items.length ? `找到 ${search.data.items.length} 个地点，选择后可定位。` : "没有匹配地点，试试加上城市名称。" : "输入至少 2 个字符开始搜索。"}</Text>}
    {search.data?.items.map(place => {
      const active = selected === place.id;
      const positioned = hasMapCoordinates(place.coordinates);
      return <Pressable key={place.id} accessibilityRole="button" accessibilityState={{ selected: active, disabled: !positioned }} disabled={!positioned} onPress={() => onSelect(place)}
        style={({ pressed }) => [s.row, { minHeight: 44, paddingVertical: 8, opacity: pressed ? .7 : 1 }]}>
        <Glyph name="location-outline" tint={color.blue} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[s.strong, active && { color: color.blue }]}>{place.name}</Text>
          {place.address && place.address !== place.name && <Text style={s.muted}>{place.address}</Text>}
          {!positioned && <Text style={s.muted}>暂无坐标</Text>}
        </View>
        <Glyph name={active ? "checkmark-circle" : "chevron-forward"} tint={color.blue} />
      </Pressable>;
    })}
    {!!search.data?.items.length && <Text style={s.tiny}>{search.data.attribution}</Text>}
  </View>;
}
