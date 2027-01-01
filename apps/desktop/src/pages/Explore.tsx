import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { PoiSummary } from "@travelverse/contracts";
import {
  AirplaneTilt, ArrowRight, ArrowsLeftRight, CalendarDots, CaretRight, ChatCircle, Crown,
  DiceFive, Gear, Heart, Image as ImageIcon, MagnifyingGlass, MapPin, MapTrifold,
  PaperPlaneTilt, Plus, ShareNetwork, Sparkle, Star, User, X,
} from "@phosphor-icons/react";
import { collectionCards, collectionCount, collectionTabs, unlocked, type CollectionCard } from "../../../mobile/src/travelverse/collection";
import { budgetLimits, buildTravelIdea, createTripForm, updateBudget, type TravelIdea, type TripForm } from "../../../mobile/src/travelverse/model";
import { parisPins as pins } from "../../../mobile/assets/travelverse/paris";
import { artworkFrames } from "../../../mobile/assets/travelverse/artwork";
import { Artwork } from "../Artwork";
import type { ArtworkName } from "../Artwork";
import { images } from "../images";
import { places } from "../places";
import type { Place } from "../places";
import { PlaceSearch } from "./PlaceSearch";
import { getMapTileUrl } from "../api/client";

const LiveMap = lazy(() => import("./LiveMap"));

export function Board({ title, description, action }: { title: ReactNode; description?: string; action?: ReactNode }) {
  return <header className="tv-board"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</header>;
}

type OpenPlace = (place: Place, tab?: string) => void | Promise<void>;
const frame = artworkFrames.map;
const paris = places.find(place => place.id === "paris")!;
const route = [pins[0], pins[3], pins[2]];
const highlights = pins.slice(0, 4);
type MapSource = "loading" | "preview" | "failed" | { tileUrl: string };
const mapPosition = (x: number, y: number) => ({ left: ((x - frame.x) / frame.width) * 100 + "%", top: ((y - frame.y) / frame.height) * 100 + "%" });

export function MapScreen({ compact = false, onOpen, onExpand }: { compact?: boolean; onOpen: OpenPlace; onExpand?: () => void }) {
  const [tab, setTab] = useState("地图");
  const [selection, setSelection] = useState<typeof pins[number] | PoiSummary>();
  const [source, setSource] = useState<MapSource>(compact ? "preview" : "loading");
  const canvas = useRef<HTMLDivElement>(null);
  const mapFailed = useCallback(() => setSource("failed"), []);
  useEffect(() => {
    if (source !== "loading") return;
    let active = true;
    getMapTileUrl().then(tileUrl => {
      if (active) setSource(tileUrl ? { tileUrl } : "preview");
    }).catch(() => { if (active) mapFailed(); });
    return () => { active = false; };
  }, [source, mapFailed]);
  const live = typeof source === "object";
  const selected = selection && "point" in selection ? selection : undefined;
  const pin = selected ?? pins[0];
  const located = live && selection && "coordinates" in selection ? selection : undefined;
  const results = tab === "路线" ? route : tab === "精选" ? highlights : pins;
  const switchMode = (mode: string) => { setTab(mode); setSelection(undefined); };
  const locate = (place: PoiSummary) => {
    setTab("地图");
    setSelection({ ...place });
    canvas.current?.scrollIntoView({ block: "nearest" });
  };
  const showPin = () => {
    if (pin.id === "eiffel") void onOpen(paris);
    else window.open(`https://www.google.com/maps/search/?api=1&query=${pin.point[1]},${pin.point[0]}`, "_blank", "noopener,noreferrer");
  };
  return <section className={compact ? "tv-panel tv-map tv-map-compact" : "tv-map"} aria-label="旅行地图">
    {compact ? <header className="tv-mini-heading"><h2><MapTrifold weight="duotone" size={22} />旅行地图</h2><button className="tv-text-button" onClick={onExpand}>展开地图 <CaretRight size={15} /></button></header> : <Board title="地图发现" description="搜索地名和地址，浏览巴黎精选地标与路线示例。" />}
    {!compact && <PlaceSearch onLocate={live ? locate : undefined} />}
    <div className="tv-map-layout">
      <div className="tv-map-main"><div className="tv-segments" aria-label="地图模式">{["地图", "精选", "路线"].map((item) => <button key={item} aria-pressed={item === tab} onClick={() => switchMode(item)}>{item}</button>)}</div>
        {source === "failed" && <div className="tv-map-error" role="status">在线底图暂不可用，已切换到巴黎示意图。
          <button className="tv-text-button" onClick={() => setSource("loading")}>重试底图</button>
        </div>}
        <div className="tv-map-canvas" ref={canvas}>
          {source === "loading" ? <span className="tv-map-caption">正在加载地图…</span> : live ? <Suspense fallback={<span className="tv-map-caption">正在加载地图…</span>}>
            <LiveMap tileUrl={source.tileUrl} pins={results} route={tab === "路线"} selected={selected} place={located}
              onSelect={setSelection} onFailure={mapFailed} />
          </Suspense> : <>
          <Artwork name={images.map} alt="巴黎地标示意图" preserveAspectRatio="none" />
          {tab === "路线" && <svg className="tv-map-route" viewBox={[frame.x,frame.y,frame.width,frame.height].join(" ")} preserveAspectRatio="none" aria-hidden="true"><polyline points={route.map(item => [item.x,item.y].join(",")).join(" ")} fill="none" stroke="#1984f7" strokeDasharray="4 4" strokeWidth="2" /></svg>}
          {pins.map(item => <button key={item.id} aria-label={item.title} aria-pressed={pin === item} title={item.title} className="tv-map-marker" style={mapPosition(item.x, item.y)} onClick={() => { if (!results.some(stop => stop.id === item.id)) setTab("地图"); setSelection(item); }} />)}
          <button className="tv-map-marker" style={mapPosition(722,318)} onClick={() => switchMode("路线")} aria-label="查看路线" />
          <button className="tv-map-marker" style={mapPosition(722,358)} onClick={() => switchMode("地图")} aria-label="重置地图" />
          {compact && tab === "精选" && <div className="tv-nearby">{results.map(item => <button key={item.id} aria-pressed={pin === item} onClick={() => setSelection(item)}>{item.title}</button>)}</div>}
          <span className="tv-map-caption">巴黎示意图</span>
          </>}
        </div>
      </div>
      <aside className="tv-map-list">
        {located ? <div className="tv-map-place tv-located-place" aria-live="polite">
          <strong>{located.name}</strong>
          {located.address && located.address !== located.name && <small>{located.address}</small>}
          <button className="tv-text-button" onClick={() => switchMode("地图")}>返回巴黎地图</button>
        </div> : <button className="tv-map-place" onClick={showPin}>
          <span className="tv-map-photo"><Artwork name={images.paris} alt="巴黎城市风光" /></span>
          <span><strong>{pin.title}</strong><small>{pin.id === "eiffel" ? <><Star size={14} weight="fill" />4.8 · 建筑地标</> : pin.note}</small></span>
          <CaretRight size={20} />
        </button>}
      {!compact && <div className="tv-panel tv-map-results"><h2>{tab === "路线" ? "路线站点" : "精选景点"}</h2><p>选择地点查看详情。</p>{results.map((item, itemIndex) => <button key={item.title} onClick={() => setSelection(item)} aria-pressed={!located && pin === item}><MapPin size={17} /><span>{item.title}<small>{tab === "路线" ? `站点 ${itemIndex + 1}` : paris.name}</small></span><CaretRight size={16} /></button>)}</div>}</aside>
    </div>
  </section>;
}

const cityOptions = [...new Set(["北京", "上海", "广州", "深圳", "杭州", "成都", "重庆", "西安", ...places.map(item => item.name)])];
const asCny = (value: number) => `¥${value.toLocaleString("zh-CN")}`;
type PlannerProps = {
  city: string;
  destination?: string;
  initial?: TravelIdea;
  onOpen: OpenPlace;
  onSave: (idea: TravelIdea) => void;
  onTrips: () => void;
};
export function Planner({ city, destination, initial, onOpen, onSave, onTrips }: PlannerProps) {
  const [form, setForm] = useState<TripForm>(() => initial ?? (destination ? createTripForm(city, destination, 3) : createTripForm(city)));
  const locations = [...new Set([...cityOptions, city, destination, initial?.origin, initial?.destination]
    .filter((value): value is string => Boolean(value)))];
  const [result, setResult] = useState(() => buildTravelIdea(form).idea);
  const [error, setError] = useState("");
  const [min, max] = form.budget;
  const percent = (value: number) => (value - budgetLimits.min) * 100 / (budgetLimits.max - budgetLimits.min) + "%";
  const place = places.find(item => item.name === result?.destination);
  function change(fields: Partial<TripForm>) {
    setForm({ ...form, ...fields }); setError(""); setResult(undefined);
  }
  useEffect(() => {
    if (!initial) {
      setForm(current => ({ ...current, origin: city }));
      setResult(current => current && buildTravelIdea({ ...current, origin: city }).idea);
    }
  }, [city, initial]);
  function plan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = buildTravelIdea(form);
    setError(next.error ?? ""); setResult(next.idea);
  }
  return <><Board title="行程规划" description="设定出发日期和预算范围，看看有哪些出行方案。" />
    <div className="tv-feature-grid"><form className="tv-panel tv-planner" onSubmit={plan}>
      <div className="tv-plan-cities">
        <label>出发地<select value={form.origin} onChange={event => change({ origin: event.target.value })}>{locations.map(item => <option key={item}>{item}</option>)}</select></label>
        <button className="tv-icon-button tv-swap" aria-label="交换出发地和目的地" type="button" onClick={() => change({ origin: form.destination, destination: form.origin })}><ArrowsLeftRight size={19} /></button>
        <label>目的地<select value={form.destination} onChange={event => change({ destination: event.target.value })}>{locations.map(item => <option key={item}>{item}</option>)}</select></label>
      </div>
      <div className="tv-form-row tv-plan-dates">
        <label>出发日期<input type="date" required value={form.departure} onChange={event => change({ departure: event.target.value })} /></label>
        <label>返程日期<input type="date" required value={form.returnDate} onChange={event => change({ returnDate: event.target.value })} /></label>
      </div>
      <fieldset className="tv-budget-slider"><legend>人均预算范围</legend><b>{asCny(min)} – {asCny(max)}</b><div className="tv-budget-track">
        <span style={{ left: percent(min), right: `calc(100% - ${percent(max)})` }} />
        {(["min", "max"] as const).map(thumb => <input key={thumb} type="range" {...budgetLimits} aria-label={thumb === "min" ? "最低预算" : "最高预算"} value={thumb === "min" ? min : max} onChange={event => change({ budget: updateBudget(form.budget, thumb, Number(event.target.value)) })} />)}
      </div></fieldset>
      {error && <p className="tv-form-error" role="alert">{error}</p>}<button className="tv-primary"><Sparkle size={17} />生成行程方案</button>
    </form>
    <section className="tv-panel tv-plan-result" aria-live="polite">
      <header className="tv-mini-heading"><h2>推荐方案</h2><button className="tv-text-button" onClick={onTrips}>我的行程 <CaretRight size={15} /></button></header>
      {result ? <>
        <article>{place?.photo && <span data-photo={place.photo}><Artwork name={place.photo} /></span>}<div>
          <h3>{result.destination} {result.duration} 日游</h3>
          {result.samplePrice ? <p><strong>{asCny(result.samplePrice)}</strong> / 人</p> : <p><strong>{result.budget.map(asCny).join(" – ")}</strong></p>}
          <small>{result.samplePrice ? "示例估算" : "人均预算"} · {result.origin}出发</small>
        </div></article>
        <p>{place ? place.stops.join(" → ") : `${result.destination}自由行，抵达后探索市区，返程前预留交通时间。`}</p>
        <button className="tv-primary" onClick={() => onSave(result)}>{initial ? "保存修改" : "保存行程"}<ArrowRight size={17} /></button>
        {place && <button className="tv-text-button" onClick={() => void onOpen(place, "行程")}>查看目的地路线<CaretRight size={16} /></button>}
      </> : <p>调整后点击「生成行程方案」，查看新的推荐方案。</p>}
    </section></div>
  </>;
}

type Post = { id: string; author: string; caption: string; body: string; art?: ArtworkName; likes: number; comments: number; recommended?: boolean };
const initialPosts: Post[] = [
  { id: "fuji", author: "旅行小达人", caption: "2 小时前 · 日本", body: "富士山真的太美了！\n随手拍的～", art: images.fuji, likes: 328, comments: 76, recommended: true },
  { id: "italy", author: "爱旅行的喵", caption: "3 小时前 · 欧洲", body: "求推荐！下个月去意大利，有什么避雷的地方吗？", likes: 108, comments: 24 },
];
function readList<T>(key: string): T[] { try { const parsed = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(parsed) ? parsed : []; } catch { return []; } }
function writeList<T>(key: string, list: T[]) { try { localStorage.setItem(key, JSON.stringify(list)); return true; } catch { return false; } }
export function Community({ onNotice }: { onNotice: (value: string) => void }) {
  const [tab, setTab] = useState("广场");
  const [query, setQuery] = useState<string | null>(null);
  async function sharePost(text: string) {
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); onNotice("动态已复制"); }
    } catch (error) { if (!(error instanceof Error && error.name === "AbortError")) onNotice("当前浏览器无法分享"); }
  }
  const [local, setLocal] = useState(() => readList<Post>("travelverse.community.posts"));
  const [liked, setLiked] = useState(() => readList<string>("travelverse.community.likes"));
  const [following, setFollowing] = useState(() => readList<string>("travelverse.community.following"));
  const [comments, setComments] = useState(() => readList<{ id: string; body: string }>("travelverse.community.comments"));
  const [current, setCurrent] = useState("");
  const [comment, setComment] = useState("");
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const posts = [...local, ...initialPosts].filter((post) => tab === "广场" || (tab === "关注" ? following.includes(post.author) : post.recommended)).filter(post => !query || [post.author,post.caption,post.body].some(value => value.includes(query.trim())));
  const toggle = (key: string, item: string, list: string[], change: (list: string[]) => void) => {
    const next = list.includes(item) ? list.filter((id) => id !== item) : [...list, item];
    if (writeList(key, next)) change(next);
    else onNotice("无法写入本机，请检查浏览器存储权限");
  };
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const body = draft.trim(); if (!body) return;
    const next = [{ id: `post_${Date.now()}`, author: "旅行的猫咪", caption: "刚刚 · 我的旅行", body, likes: 0, comments: 0 }, ...local];
    if (!writeList("travelverse.community.posts", next)) { onNotice("无法写入本机，动态草稿已保留"); return; }
    setLocal(next); setDraft(""); setComposing(false); setQuery(null); setTab("广场"); onNotice("动态已保存在本机");
  }
  return <><Board title="旅行广场" description="浏览示例动态，在本机记录旅途见闻。" action={<button onClick={() => setComposing(!composing)} aria-expanded={composing} className="tv-primary"><Plus size={17} />发布动态</button>} />
    <div className="tv-community"><div className="tv-feed-header"><div className="tv-segments">{["广场", "关注", "推荐"].map((item) => <button key={item} aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</button>)}</div>
    <button className="tv-icon-button" aria-label={query === null ? "搜索动态" : "关闭搜索"} onClick={() => setQuery(query === null ? "" : null)}>{query === null ? <MagnifyingGlass size={21} /> : <X size={21} />}</button></div>
    {query !== null && <input type="search" autoFocus aria-label="搜索动态" placeholder="搜索动态或作者" value={query} onChange={event => setQuery(event.target.value)} />}
    {composing && <form className="tv-panel tv-compose" onSubmit={send}><label>写一条旅行动态<textarea autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={500} required placeholder="这一站，有什么好玩的？" /></label><p>动态保存在当前设备。</p><button className="tv-primary"><PaperPlaneTilt size={16} />保存到本机</button></form>}
    {posts.length ? posts.map((post) => <article key={post.id} className="tv-panel tv-post"><header><span className="tv-avatar"><Artwork name={post.author === "旅行的猫咪" ? images.avatar : images.traveler} /></span><div><h2>{post.author}</h2><small>{post.caption} · {post.id.startsWith("post_") ? "本机动态" : "示例动态"}</small></div>{post.author !== "旅行的猫咪" && <button className="tv-outline" aria-pressed={following.includes(post.author)} onClick={() => toggle("travelverse.community.following", post.author, following, setFollowing)}>{following.includes(post.author) ? "已关注" : "关注"}</button>}</header><p className="tv-post-text">{post.body}</p>{post.art && <div className="tv-post-art"><Artwork name={post.art} alt="富士山和樱花" /></div>}<footer><button aria-pressed={liked.includes(post.id)} onClick={() => toggle("travelverse.community.likes", post.id, liked, setLiked)} aria-label={`点赞 ${post.likes + Number(liked.includes(post.id))}`}><Heart size={19} weight={liked.includes(post.id) ? "fill" : "regular"} />{post.likes + Number(liked.includes(post.id))}</button><button aria-expanded={current === post.id} onClick={() => { setCurrent(current === post.id ? "" : post.id); setComment(""); }} aria-label={`查看和写评论，${post.comments + comments.filter(item => item.id === post.id).length} 条评论`}><ChatCircle size={19} />{post.comments + comments.filter((item) => item.id === post.id).length}</button><button aria-label="分享动态" onClick={() => void sharePost(post.body)}><ShareNetwork size={18} />分享</button></footer>{current === post.id && <div className="tv-comment">{comments.filter((item) => item.id === post.id).map((item, index) => <p key={index}><strong>旅行的猫咪</strong> {item.body}</p>)}<form onSubmit={(event) => { event.preventDefault(); if (!comment.trim()) return; const next = [...comments, { id: post.id, body: comment.trim() }]; if (writeList("travelverse.community.comments", next)) { setComments(next); setComment(""); } else onNotice("无法保存本机评论，内容已保留"); }}><input aria-label="写评论" value={comment} onChange={(event) => setComment(event.target.value)} placeholder="写下你的评论" maxLength={200} required /><button className="tv-primary">发送</button></form></div>}</article>) : <div className="tv-panel tv-empty"><User size={32} /><h2>{query ? "没有匹配的动态" : "还没有关注的动态"}</h2><button className="tv-primary" onClick={() => { setQuery(null); setTab("广场"); }}>逛逛广场</button></div>}</div>
  </>;
}

export function RandomTrip({ onOpen }: { onOpen: OpenPlace }) {
  const [result, setResult] = useState<Place | null>(null);
  const [rolling, setRolling] = useState(false);
  useEffect(() => {
    if (!rolling) return;
    const timer = window.setTimeout(() => {
      const options = places.filter((item) => item.photo && item.id !== result?.id);
      setResult(options[Math.floor(Math.random() * options.length)]); setRolling(false);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [rolling, result]);
  return <><Board title="随机旅行" description="给下一站一点惊喜。" /><div className="tv-random-page"><div className="tv-random-art"><Artwork name={images.random} /></div><div className="tv-random-copy"><Sparkle size={28} /><h2>{result ? `下一站，${result.name}！` : "让命运决定下一站"}</h2><p>{result ? result.caption : "来一场说走就走的旅行吧！"}</p><button className="tv-primary" onClick={() => setRolling(true)} disabled={rolling}><DiceFive size={20} />{rolling ? "正在掷骰子…" : result ? "再掷一次" : "掷骰子"}</button>{result && <button className="tv-outline" onClick={() => void onOpen(result)}>查看旅行攻略 <ArrowRight size={17} /></button>}</div></div></>;
}

type GalleryProps = { collected: string[]; onCollect: (id: string) => void; onOpen: OpenPlace };
export function Gallery({ collected, onCollect, onOpen }: GalleryProps) {
  const [tab, setTab] = useState<typeof collectionTabs[number]>("全部");
  const [selected, setSelected] = useState<CollectionCard>();
  const count = collectionCount(collected);
  const destination = (card: CollectionCard) => places.find(item => item.id === (card.destination === "kyoto" ? "dest_kyoto" : card.destination))!;
  function choose(card: CollectionCard) {
    if (unlocked(card, collected) || card.id === card.destination) void onOpen(destination(card));
    else setSelected(current => current === card ? undefined : card);
  }
  return <><Board title="旅行图鉴" description="把旅途中遇见的地标和风物收入图鉴。" />
    <div className="tv-panel tv-collection-progress"><div><Artwork name="badge" /></div><section><h2>旅行者徽章</h2>
      <p aria-live="polite">收集进度 · {Math.round(count / collectionCards.length * 100)}%（{count}/{collectionCards.length}）</p>
      <progress max={collectionCards.length} value={count} aria-label="旅行图鉴进度" /></section></div>
    <div className="tv-segments tv-collection-tabs" aria-label="图鉴类别">{collectionTabs.map(item => <button key={item} onClick={() => { setTab(item); setSelected(undefined); }} aria-pressed={tab === item}>{item}</button>)}</div>
    {selected && <div className="tv-panel tv-collect-detail"><div><h3>{selected.name}</h3><small>{destination(selected).countryName} · {destination(selected).name}</small></div><button className="tv-primary" onClick={() => { onCollect(selected.id); setSelected(undefined); }}>收集图鉴</button></div>}
    <div className="tv-collection-grid">{collectionCards.filter(item => tab === "全部" || item.category === tab).map(item => {
      const found = unlocked(item, collected);
      return <button key={item.id} className={`tv-panel tv-collect-card ${found ? "" : "locked"}`} aria-description={found ? undefined : item.name} aria-pressed={selected === item} onClick={() => choose(item)}>
        <span>{found || item.id === "fuji" ? <Artwork name={item.image} /> : <b aria-hidden="true">?</b>}</span>
        <strong>{found ? item.name : "待解锁"}</strong><small>{item.category}</small>
      </button>;
    })}</div></>;
}

export function Profile({ favorites, footprints, city, onAction, onShare }: { favorites: number; footprints: number; city: string; onShare: () => void; onAction: (action: "trips" | "favorites" | "gallery" | "community" | "welcome") => void }) {
  const [settings, setSettings] = useState(false);
  const list = [{ icon: CalendarDots, label: "我的行程", action: "trips" }, { icon: Star, label: "我的收藏", action: "favorites" }, { icon: MapPin, label: "分享出发城市", action: "share" }, { icon: ImageIcon, label: "旅行图鉴", action: "gallery" }] as const;
  return <><Board title="我的" description="在这里管理自己的旅行记录。" /><div className="tv-feature-grid"><div className="tv-panel tv-profile-card"><header><span className="tv-user-photo"><Artwork name={images.avatar} /></span><div><h2>旅行的猫咪 <Crown size={18} /></h2><p><span>Lv. 6</span> 旅行达人 · {city}</p></div></header><div className="tv-profile-stats"><button onClick={() => onAction("gallery")}><b>{footprints}</b>足迹</button><button onClick={() => onAction("favorites")}><b>{favorites}</b>收藏</button><button onClick={() => onAction("community")}><b>{readList<string>("travelverse.community.following").length}</b>关注</button></div><button className="tv-profile-badge" onClick={() => onAction("gallery")}><span><strong>旅行图鉴</strong><small>已收集 {footprints} / {collectionCards.length} 张图鉴</small></span><ImageIcon size={32} weight="duotone" /></button></div><div className="tv-panel tv-profile-menu">{list.map(({ icon: Icon, label, action }) => <button key={action} onClick={() => action === "share" ? onShare() : onAction(action)}><Icon size={19} />{label}<CaretRight size={16} /></button>)}<button aria-expanded={settings} onClick={() => setSettings(!settings)}><Gear size={19} />设置<CaretRight size={16} /></button>{settings && <div className="tv-profile-settings"><p>收藏和示例动态保存在当前设备。</p><button onClick={() => onAction("welcome")}><AirplaneTilt size={17} />查看欢迎页<ArrowRight size={16} /></button></div>}</div></div></>;
}
