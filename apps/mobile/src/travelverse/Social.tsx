import { collectionCards as cards, collectionCount, collectionTabs, unlocked as isUnlocked, type CollectionCard } from "./collection";
import { Image } from "./Artwork";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { art } from "./places";
import { Button, color, Glyph, Header, IconButton, MenuRow, s, Section, Segments } from "./ui";
import type { LocalPost, TravelState } from "./model";

const feedTabs = ["广场", "关注", "推荐"] as const;
const samplePosts = [
  { id: "fuji", author: "旅行小达人", face: "traveler", date: "2 小时前 · 日本", body: "富士山真的是太美了！\n随手拍的～", image: art.fuji, likes: 328, comment: "推荐清晨去湖边，晴天能看到倒影。" },
  { id: "italy", author: "爱旅行的喵", face: "author", date: "3 小时前 · 欧洲", body: "求推荐！下个月去意大利，有什么必逛的地方吗？", image: undefined, likes: 144, comment: "罗马的古迹适合留出一整天步行。" },
] as const;
export function Community({ data, update }: { data: TravelState; update: (next: TravelState) => void }) {
  const [tab, setTab] = useState<typeof feedTabs[number]>("广场");
  const [query, setQuery] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [thread, setThread] = useState<string | null>(null);
  const visible = samplePosts.filter(post => (tab !== "关注" || data.following.includes(post.id)) && (tab !== "推荐" || post.id === "fuji") && `${post.author}${post.body}`.includes(query?.trim() ?? ""));
  const localPosts = tab === "广场" ? data.posts.filter(post => `旅行的猫咪${post.body}`.includes(query?.trim() ?? "")) : [];
  const toggle = (field: "following" | "likedPosts", id: string) => update({ ...data, [field]: data[field].includes(id) ? data[field].filter(item => item !== id) : [...data[field], id] });
  const publish = () => {
    if (!draft?.trim()) return;
    const post: LocalPost = { id: `local-${Date.now()}`, body: draft.trim() };
    update({ ...data, posts: [post, ...data.posts] });
    setDraft(null); setTab("广场"); setQuery(null);
  };
  return <View style={{ flex: 1 }}>
    <View style={[s.header, { gap: 8 }]}><View style={{ flex: 1 }}><Segments values={feedTabs} current={tab} set={setTab} kind="line" /></View><IconButton name={query === null ? "search-outline" : "close"} label={query === null ? "搜索动态" : "关闭搜索"} onPress={() => setQuery(query === null ? "" : null)} /></View>
    {query !== null && <View style={[s.card, s.row, { marginHorizontal: 16 }]}><Glyph name="search-outline" tint={color.muted} /><TextInput accessibilityLabel="搜索动态" placeholder="搜索动态" value={query} onChangeText={setQuery} autoFocus style={s.input} /></View>}
    <ScrollView contentContainerStyle={[s.container, { paddingTop: 8, paddingBottom: 75 }]} keyboardShouldPersistTaps="handled">
      {draft !== null && <View style={s.card}><Text style={s.heading}>写一条旅行动态</Text><Text style={s.muted}>动态保存在这台设备上。</Text><TextInput accessibilityLabel="动态内容" autoFocus multiline maxLength={300} placeholder="记录旅途中的发现…" value={draft} onChangeText={setDraft} style={[s.input, { minHeight: 80, textAlignVertical: "top" }]} /><View style={s.between}><Button label="取消" light onPress={() => setDraft(null)} /><Button label="本机发布" onPress={publish} /></View></View>}
      {localPosts.map(post => <View key={post.id} style={s.card}><View style={s.row}><Image source={art.cat} style={s2.avatar} /><View><Text style={s.strong}>旅行的猫咪</Text><Text style={s.tiny}>本机动态</Text></View></View><Text style={s.body}>{post.body}</Text></View>)}
      {visible.map(post => <View key={post.id} style={s.card}>
        <View style={s.between}><View style={s.row}><Image source={art[post.face]} style={s2.avatar} /><View><View style={[s.row, { gap: 5 }]}><Text style={s.strong}>{post.author}</Text><Text style={[s.tag, { color: "#81712d", backgroundColor: "#fcf0bf" }]}>Lv.6</Text></View><Text style={s.tiny}>{post.date} · 示例</Text></View></View><Pressable accessibilityRole="button" onPress={() => toggle("following", post.id)} style={{ paddingVertical: 12, paddingHorizontal: 2 }}><Text style={{ color: color.blue, fontSize: 12, fontWeight: "700" }}>{data.following.includes(post.id) ? "已关注" : "+ 关注"}</Text></Pressable></View>
        <Text style={[s.body, { fontWeight: "700" }]}>{post.body}</Text>
        {post.image && <Image source={post.image} focalY={0.71} accessibilityLabel="樱花和富士山" style={{ width: "100%", aspectRatio: 1.75, borderRadius: 12 }} />}
        <View style={[s.row, { gap: 25 }]}>{([
          [data.likedPosts.includes(post.id) ? "heart" : "heart-outline", String(post.likes + Number(data.likedPosts.includes(post.id))), () => toggle("likedPosts", post.id), data.likedPosts.includes(post.id) ? color.red : color.ink, "点赞"],
          ["chatbubble-outline", post.id === "fuji" ? "76" : "28", () => setThread(thread === post.id ? null : post.id), color.ink, "查看评论"],
          ["share-social-outline", post.id === "fuji" ? "24" : "9", () => void Share.share({ message: post.body }).catch(() => Alert.alert("暂时无法分享")), color.ink, "分享动态"],
        ] as const).map(([icon, count, action, tint, label]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={action} style={[s.row, { gap: 5, minHeight: 42 }]}><Glyph name={icon} tint={tint} size={20} /><Text style={s.muted}>{count}</Text></Pressable>)}</View>
        {thread === post.id && <View style={{ backgroundColor: color.bg, padding: 10, borderRadius: 10 }}><Text style={s.tiny}>示例评论</Text><Text style={s.body}>{post.comment}</Text></View>}
      </View>)}
      {visible.length === 0 && localPosts.length === 0 && <Text style={s.muted}>{query ? "没有找到相关动态。" : "这里会显示你关注的旅行者。"}</Text>}
    </ScrollView>
    <Pressable accessibilityRole="button" accessibilityLabel="写动态" onPress={() => { setTab("广场"); setDraft(draft === null ? "" : null); }} style={[s2.fab, { right: 18, bottom: 18 }]}><Glyph name="pencil-outline" tint={color.white} /></Pressable>
  </View>;
}

export function Collection({ back, visited, select }: { back: () => void; visited: string[]; select: (card: CollectionCard) => void }) {
  const [tab, setTab] = useState<typeof collectionTabs[number]>("全部");
  const unlocked = (card: typeof cards[number]) => isUnlocked(card, visited);
  const progress = Math.round(collectionCount(visited) / cards.length * 100);
  return <><Header title="图鉴收集" back={back} action={<IconButton name="information-circle-outline" label="了解收集方式" onPress={() => Alert.alert("收集方式", "打开目的地详情或点选图鉴卡片即可收集新图鉴。") } />} /><ScrollView contentContainerStyle={s.container}>
    <View style={[s.card, s.row, { paddingVertical: 16, backgroundColor: color.blueSoft }]}>
      <Image source={art.badge} style={{ width: 64, height: 64, borderRadius: 31 }} />
      <View style={{ flex: 1, gap: 5 }}><Text style={s.strong}>旅行者徽章</Text><Text style={s.muted}>收集进度 · {progress}%</Text><View style={{ height: 8, borderRadius: 6, backgroundColor: "#d1def3" }}><View style={{ width: `${progress}%`, height: 8, borderRadius: 6, backgroundColor: color.blue }} /></View></View>
    </View>
    <Segments values={collectionTabs} current={tab} set={setTab} />
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9 }}>{cards.filter(card => tab === "全部" || card.category === tab).map(card => <Pressable key={card.id} accessibilityRole="button" accessibilityLabel={unlocked(card) ? card.name : `未解锁：${card.name}`} onPress={() => select(card)} style={{ width: "31%", flexGrow: 0, overflow: "hidden", borderRadius: 12, backgroundColor: "#e2e8f3" }}>
      <View style={{ aspectRatio: 0.93, alignItems: "center", justifyContent: "center" }}>{(unlocked(card) || card.id === "fuji") ? <Image source={card.image} style={{ width: "100%", height: "100%", opacity: unlocked(card) ? 1 : 0.33 }} /> : <Glyph name="help" tint="#adbacc" size={34} />}</View>
      <Text numberOfLines={1} style={[s.tiny, { backgroundColor: color.white, textAlign: "center", paddingVertical: 5 }]}>{unlocked(card) ? card.name : "待解锁"}</Text>
    </Pressable>)}</View>
  </ScrollView></>;
}

const profileLinks = [
  ["calendar-outline", "我的行程", "trips"], ["star-outline", "我的收藏", "favorites"], ["location-outline", "分享出发城市", "share"], ["images-outline", "旅行图鉴", "collection"], ["settings-outline", "设置", "settings"],
] as const;
export type ProfileAction = typeof profileLinks[number][2];
export function Profile({ data, catalogCount, go }: { data: TravelState; catalogCount: number; go: (screen: ProfileAction | "community") => void }) {
  return <ScrollView contentContainerStyle={[s.container, { paddingTop: 25 }]}>
    <View style={[s.row, { gap: 16, paddingHorizontal: 4 }]}><Image source={art.cat} accessibilityLabel="猫咪头像" style={{ width: 75, height: 75, borderRadius: 38 }} /><View style={{ gap: 7, flex: 1 }}><Text style={s.title}>旅行的猫咪 <Text style={{ fontSize: 17 }}>👑</Text></Text><View style={s.row}><Text style={[s.tag, { backgroundColor: color.blueSoft, color: color.blue }]}>Lv.6</Text><Text style={s.muted}>旅行达人</Text></View></View></View>
    <View style={[s.between, { paddingHorizontal: 10 }]}>{([[collectionCount(data.collected), "足迹", "collection"], [data.favorites.length + catalogCount, "收藏", "favorites"], [data.following.length, "关注", "community"]] as const).map(([value, label, to]) => <Pressable key={label} accessibilityRole="button" onPress={() => go(to)} style={{ flex: 1, alignItems: "center", padding: 10 }}><Text style={s.title}>{value}</Text><Text style={s.muted}>{label}</Text></Pressable>)}</View>
    <Pressable accessibilityRole="button" onPress={() => go("collection")}><View style={[s.card, s.between, { backgroundColor: "#275998", padding: 16 }]}>
      <View><Text style={[s.heading, { color: color.white }]}>旅行图鉴</Text>
        <Text style={[s.muted, { color: color.white }]}>已收集 {collectionCount(data.collected)} / {cards.length} 张图鉴</Text></View>
      <Glyph name="images-outline" size={32} tint={color.white} />
    </View></Pressable>
    <View style={[s.card, { gap: 0, paddingVertical: 0 }]}>{profileLinks.map(([icon, title, key]) => <MenuRow icon={icon} title={title} key={key} onPress={() => go(key)} />)}</View>
  </ScrollView>;
}

export function Inbox({ community }: { community: () => void }) {
  return <><Header title="消息" /><ScrollView contentContainerStyle={s.container}><Section title="旅行通知" /><View style={[s.card, s.row]}><View style={{ backgroundColor: color.blueSoft, borderRadius: 14, padding: 10 }}><Glyph name="notifications-outline" tint={color.blue} /></View><View style={{ flex: 1 }}><Text style={s.strong}>欢迎加入行迹！</Text><Text style={s.muted}>在广场浏览示例动态，记录自己的旅途见闻。</Text></View></View><Button label="去旅行广场" onPress={community} /></ScrollView></>;
}
const s2 = StyleSheet.create({ avatar: { width: 43, height: 43, borderRadius: 22, backgroundColor: color.blueSoft }, fab: { position: "absolute", width: 48, height: 48, borderRadius: 24, justifyContent: "center", alignItems: "center", backgroundColor: color.blue } });


