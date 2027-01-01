import { collect, collectionCount } from "../../mobile/src/travelverse/collection";
import { features, matchesDestination } from "../../mobile/src/travelverse/discovery";
import { buildTravelIdea, saveIdea, type TravelIdea } from "../../mobile/src/travelverse/model";
import { useEffect, useRef, useState } from "react";
import { TripComposer } from "./pages/TripComposer";
import type { CreateTripInput } from "./api/client";
import {
  AirplaneTilt, ArrowLeft, ArrowRight, Bell, CaretRight, Heart, MagnifyingGlass,
  MapPin, Path, Plus, ShareNetwork, Star,
} from "@phosphor-icons/react";
import { MobileNav, Sidebar, Toolbar, titles, type Screen } from "./Navigation";
import { Discover, PlaceGrid, type Collection } from "./pages/Discover";
import "@fontsource-variable/manrope";
import { capturedDate, freshnessLabel, hasMapCoordinates, sourceLabel, sourceLink, type PoiSummary, type Trip } from "@travelverse/contracts";
import { createTrip, getDestination, isNativeDesktop, listTrips, RequestError, searchDestinations } from "./api/client";
import { fixtureTrip } from "./fixtures";
import { formatCnyMinorUnits } from "./lib/budget";
import { useFavoritePOIs } from "./lib/useFavoritePOIs";
import { allPlaces, asPlace, localStops, places, seasonNotes } from "./places";
import { readStrings, readTrips } from "./lib/savedData";
import type { Place } from "./places";
import { images } from "./images";
import { Artwork } from "./Artwork";
import { Board, Community, Gallery, MapScreen, Planner, Profile, RandomTrip } from "./pages/Explore";
import { Workspace } from "./Workspace";
import { RouteWorkspace } from "./RouteWorkspace";
import "./styles/app.css";

const favoriteKey = "travelverse.desktop.favorites";
const favoritePlacesKey = "travelverse.desktop.favorite-places";
const tripKey = "travelverse.desktop.local-trips";
const collectionKey = "travelverse.desktop.collection";
const ideasKey = "travelverse.desktop.ideas";
const cityKey = "travelverse.desktop.city";
function read<T>(key: string, fallback: T): T {
  try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value) as T; } catch { return fallback; }
}
function store<T>(key: string, value: T) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
function readIdeas(): TravelIdea[] {
  const saved = read<TravelIdea[]>(ideasKey, []);
  if (!Array.isArray(saved)) return [];
  return saved.flatMap(item => {
    try { return buildTravelIdea(item).idea ?? []; } catch { return []; }
  });
}
function readFavoritePlaces(): Place[] {
  const saved = read<Place[]>(favoritePlacesKey, []);
  if (!Array.isArray(saved)) return [];
  return saved.flatMap(item => {
    if (!item || typeof item.id !== "string") return [];
    const known = allPlaces.find(p => p.id === item.id);
    if (known) return [known];
    if (typeof item.name !== "string" || typeof item.countryName !== "string" || !item.sourceMeta ||
        typeof item.sourceMeta.sourceType !== "string") return [];
    return [asPlace({ id: item.id, name: item.name, countryName: item.countryName, sourceMeta: item.sourceMeta })];
  });
}
const money = (value: number) => formatCnyMinorUnits(value).replace(/\.00$/, "");
const totalRange = (place: Place) => place.budgetRange ? `${money(place.budgetRange.minMinor)} – ${money(place.budgetRange.maxMinor)}` : "暂无参考";

export function App({ serviceGeneration = 0 }: { serviceGeneration?: number }) {
  const [screen, setScreen] = useState<Screen>("home");
  const [city, setCity] = useState(() => {
    const value = read(cityKey, "北京");
    return typeof value === "string" && value.trim() ? value : "北京";
  });
  const [feature, setFeature] = useState(0);
  const [collection, setCollection] = useState<Collection>("精选");
  const [searchStatus, setSearchStatus] = useState<"ready" | "loading" | "offline">("ready");
  const previous = useRef<Screen[]>([]);
  const [favorites, setFavorites] = useState(() => readStrings(read(favoriteKey, [])));
  const favoritePOIs = useFavoritePOIs(serviceGeneration);
  const [favoriteDetails, setFavoriteDetails] = useState(readFavoritePlaces);
  const [collected, setCollected] = useState(() => readStrings(read(collectionKey, [])));
  const [ideas, setIdeas] = useState(readIdeas);
  const [editing, setEditing] = useState<TravelIdea>();
  const [planDestination, setPlanDestination] = useState<string>();
  const [localTrips, setLocalTrips] = useState(() => readTrips(read(tripKey, [])));
  const [remoteTrips, setRemoteTrips] = useState<Trip[]>([]);
  const [tripListState, setTripListState] = useState<"loading" | "ready" | "error">("loading");
  const [tripListAttempt, setTripListAttempt] = useState(0);
  const routeDirty = useRef(false);
  const setRouteDirty = useRef((value: boolean) => { routeDirty.current = value; }).current;
  const workPending = useRef(false);
  const setWorkPending = useRef((value: boolean) => { workPending.current = value; }).current;
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [place, setPlace] = useState(places[2]);
  const [poi, setPoi] = useState<PoiSummary[]>(localStops(places[2]));
  const [detailStatus, setDetailStatus] = useState<"ready" | "loading" | "offline">("ready");
  const [detailTab, setDetailTab] = useState("攻略");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const destinationRequest = useRef(0);
  const searchRequest = useRef(0);
  const trace = useRef<string | undefined>(undefined);

  const trips = [...localTrips, ...remoteTrips];
  useEffect(() => {
    if (!serviceGeneration) return;
    setRemoteTrips([]);
    setActiveTrip(current => current?.id.startsWith("local_") ? current : null);
    setTripListState("loading");
  }, [serviceGeneration]);
  useEffect(() => {
    let active = true;
    void listTrips().then((items) => {
      if (active) {
        setRemoteTrips((current) => [...new Map([...items, ...current.filter((known) => !items.some((item) => item.id === known.id && item.version >= known.version))].map((item) => [item.id, item])).values()]);
        setTripListState("ready");
      }
    }).catch(() => { if (active) setTripListState("error"); });
    return () => { active = false; };
  }, [tripListAttempt, serviceGeneration]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 3500); return () => clearTimeout(timer); }, [notice]);

  function collectCard(id: string) {
    const next = collect(collected, id);
    if (next === collected) return;
    setCollected(next);
    setNotice(store(collectionKey, next) ? "已收集新图鉴" : "图鉴仅保留在当前页面");
  }
  function savePlan(idea: TravelIdea) {
    const next = saveIdea(ideas, idea, editing);
    setIdeas(next);
    previous.current = ["home", "profile"];
    go("trips", false);
    setNotice(store(ideasKey, next) ? "行程已保存到本机" : "无法写入本机，行程仅保留在当前页面");
  }
  async function shareCity() {
    const text = `我的出发城市是${city}。`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setNotice("已复制出发城市，未包含实时位置"); }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setNotice("当前浏览器无法分享");
    }
  }
  function go(page: Screen, record = true) {
    if (page !== screen && (workPending.current || busy)) {
      setNotice("正在保存行程，请稍候");
      return false;
    }
    if (page !== screen && routeDirty.current && !window.confirm("行程有未保存的修改。确定离开吗？")) return false;
    if (page === "planner" && record && screen !== "planner") {
      setEditing(undefined);
      const featured = features[feature];
      const selected = screen === "home" && submitted === null
        ? places.find(item => item.id === (featured.id === "kyoto" ? "dest_kyoto" : featured.id))
        : screen === "detail" || screen === "create" ? place : undefined;
      setPlanDestination(selected?.name);
    }
    if (page === "home") previous.current = [];
    else if (record && page !== screen) previous.current.push(screen);
    setScreen(page); setNotice("");
    window.scrollTo({ top: 0 });
    return true;
  }
  function back() {
    const pages = previous.current;
    const destination = pages[pages.length - 1] ?? "home";
    if (go(destination, false)) pages.pop();
  }
  async function sharePlace() {
    const text = [place.name, place.caption, place.tips[0]].join("\n");
    try {
      if (navigator.share) await navigator.share({ title: place.name, text });
      else { await navigator.clipboard.writeText(text); setNotice("攻略已复制"); }
    } catch (error) { if (!(error instanceof Error && error.name === "AbortError")) setNotice("当前浏览器无法分享"); }
  }
  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((value) => value !== id) : [...favorites, id];
    const item = [place, ...results, ...allPlaces].find((candidate) => candidate.id === id);
    const details = [...favoriteDetails.filter((candidate) => candidate.id !== id), ...(next.includes(id) && item ? [item] : [])];
    setFavorites(next);
    setFavoriteDetails(details);
    const saved = store(favoritePlacesKey, details) && store(favoriteKey, next);
    setNotice(saved ? (next.includes(id) ? "已加入收藏" : "已取消收藏") : "收藏变更仅保留在当前页面");
  }
  function openHome() {
    if (!go("home")) return;
    searchRequest.current++;
    setSubmitted(null); setQuery(""); setSearchStatus("ready");
  }
  function navigate(page: Screen) { if (page === "home") openHome(); else go(page); }
  function browse() {
    if (!go("home")) return;
    searchRequest.current++;
    setSubmitted(""); setQuery(""); setResults(allPlaces); setSearchStatus("ready");
  }
  async function openPlace(item: Place, tab = "攻略") {
    if (!go("detail")) return;
    if (screen !== "home" || !submitted || !trace.current) trace.current = crypto.randomUUID();
    collectCard(item.id === "dest_kyoto" ? "kyoto" : item.id);
    setPlace(item); setPoi(localStops(item)); setDetailTab(tab);
    const request = ++destinationRequest.current;
    if (!item.id.startsWith("dest_")) { setDetailStatus("ready"); return; }
    setDetailStatus("loading");
    try {
      const detail = await getDestination(item.id, trace.current);
      if (request === destinationRequest.current) { setPlace(asPlace(detail.destination)); setPoi(detail.pois); setDetailStatus("ready"); }
    } catch {
      if (request === destinationRequest.current) setDetailStatus("offline");
    }
  }
  async function search(value: string) {
    const term = value.trim();
    if (!term) { openHome(); return; }
    const request = ++searchRequest.current;
    if (!go("home")) return;
    trace.current = crypto.randomUUID();
    setQuery(term); setSubmitted(term); setSearchStatus("loading");
    const fallback = allPlaces.filter(item => matchesDestination(term, item.id, [item.name, item.countryName, item.caption, ...item.stops]));
    setResults(fallback);
    try {
      const external = (await searchDestinations(term, trace.current)).map(asPlace);
      if (request !== searchRequest.current) return;
      setResults([...external, ...fallback.filter(local => !external.some(item => item.id === local.id))]);
      setSearchStatus("ready");
    } catch {
      if (request === searchRequest.current) setSearchStatus("offline");
    }
  }
  const routeStops = poi.slice(0, 3);
  function beginTrip() {
    // Keep the options stable if a destination request finishes while the form is open.
    destinationRequest.current++;
    go("create");
  }
  async function saveTrip(input: CreateTripInput, local: boolean) {
    setBusy(true);
    try {
      let trip: Trip;
      if (!local) {
        try { trip = await createTrip(input, trace.current); } catch (error) {
          throw error instanceof RequestError ? error : new Error("无法确认保存结果，请先核对我的行程");
        }
        setRemoteTrips((current) => [trip, ...current.filter(t => t.id !== trip.id)]);
      } else {
        trip = fixtureTrip({ title: input.title, destinationId: input.destination_id, durationDays: input.duration_days, memberCount: input.member_count, budgetTotalMinor: input.budget_total_minor, poiIds: input.initial_poi_ids }, `local_${crypto.randomUUID()}`);
        const next = [trip, ...localTrips];
        if (!store(tripKey, next)) throw new Error("无法写入本机，请检查可用空间和存储权限");
        setLocalTrips(next);
      }
      setActiveTrip(trip); go("trip");
      setNotice(local ? "行程已保存到本机" : isNativeDesktop() ? "行程已保存到本次演示" : "行程已保存");
    } finally { setBusy(false); }
  }
  const showTrip = (trip: Trip) => { setActiveTrip(trip); go("trip"); };
  const placeFor = (id: string) => allPlaces.find((item) => item.id === id);
  const workspaceTrip = activeTrip ?? trips[0];
  function updateRemoteTrip(saved: Trip) {
    setRemoteTrips((previous) => previous.map((item) => item.id === saved.id ? saved : item));
    setActiveTrip(saved);
  }
  function updateLocalTrip(saved: Trip) {
    const next = localTrips.map((item) => item.id === saved.id ? saved : item);
    if (!store(tripKey, next)) throw new Error("无法写入本机。路线修改仍在这里，可以重试。");
    setLocalTrips(next);
    setActiveTrip(saved);
  }
  const placeActions = { favorites, onOpen: openPlace, onFavorite: toggleFavorite };
  const selectCity = (value: string) => { setCity(value); store(cityKey, value); };
  const navigation = { screen, navigate };
  const loading = searchStatus === "loading";
  const favoritePlaces = favorites.flatMap((id) => {
    const item = favoriteDetails.find((candidate) => candidate.id === id) ?? placeFor(id);
    return item ? [item] : [];
  });

  const gallery = place.id === "santorini" ? [images.santoriniTown, images.santoriniSea, images.santorini]
    : place.id === "dest_kyoto" ? ["kyotoPagoda", images.kyotoCanal, images.kyoto] as const
    : place.id === "fuji" ? [images.hero, images.fuji] : place.photo ? [place.photo] : [];
  const detailSource = sourceLink(place.sourceMeta.sourceUrl);
  const favoritePOIFeedback = favoritePOIs.error && <p role="alert" className="tv-offline">{favoritePOIs.error}{!favoritePOIs.items && <button onClick={favoritePOIs.retry}>重试读取收藏</button>}</p>;
  function poiFavoriteButton(item: PoiSummary) {
    const saved = favoritePOIs.items?.some(entry => entry.id === item.id) ?? false;
    return <button className="tv-text-button" disabled={!favoritePOIs.items || favoritePOIs.pending}
      aria-label={`${saved ? "取消收藏" : "收藏"}${item.name}`} aria-pressed={saved}
      onClick={() => void favoritePOIs.toggle(item, !saved).then(ok => { if (ok) setNotice(saved ? "已取消景点收藏" : "已收藏景点"); })}>
      <Heart size={17} weight={saved ? "fill" : "regular"} />{saved ? "已收藏" : "收藏"}
    </button>;
  }
  return <div className="tv-shell" data-screen={screen} data-native={isNativeDesktop() || undefined}>
    <a className="tv-skip" href="#tv-main">跳至主要内容</a>
    <Sidebar {...navigation} />
    <div className="tv-main">
      <Toolbar {...navigation} city={city} onCity={selectCity} query={query} onQuery={setQuery} onSearch={search} />
      {isNativeDesktop() && <p className="tv-demo-notice"><strong>本地演示</strong> 样本行程和景点收藏在退出后清空。创建行程时可选择“仅本机”长期保留。</p>}
      <main id="tv-main" className="tv-content" tabIndex={-1}>
        {(["planner", "gallery", "random", "favorites", "trips", "workspace", "map", "messages"] as Screen[]).includes(screen) && <header className="tv-mobile-title"><button aria-label="返回" onClick={back}><ArrowLeft size={20} /></button><h1>{titles[screen]}</h1></header>}
        {notice && <div className="tv-toast" role="status">{notice}</div>}
        {screen === "home" && (submitted === null ?
          <Discover {...placeActions} onNavigate={navigate} onBrowse={browse} feature={feature} onFeature={setFeature}
            collection={collection} onCollection={setCollection} /> :
          <section className="tv-search-results" aria-busy={loading}>
            <Board title={submitted ? "搜索结果" : "全部目的地"}
              description={loading ? `正在查找“${submitted}”…` : `${submitted ? `“${submitted}” · ` : ""}${results.length} 个目的地`}
              action={<button className="tv-text-button" onClick={openHome}><ArrowLeft size={16} /> 返回首页</button>} />
            {searchStatus === "offline" && <p role="status" className="tv-offline">暂时无法联网搜索，仅显示本机攻略。<button onClick={() => void search(submitted)}>重试</button></p>}
            {results.length ? <PlaceGrid {...placeActions} showSource items={results} /> : loading ?
              <div className="tv-place-grid tv-skeletons" aria-hidden="true">{[1, 2, 3, 4].map(id => <span key={id} />)}</div> :
              <div className="tv-panel tv-empty" role="status">
                <MagnifyingGlass size={32} /><h2>没有找到匹配的目的地</h2><p>试试搜索京都、富士山或埃菲尔铁塔。</p>
                <button className="tv-primary" onClick={browse}>浏览全部目的地</button>
              </div>}
          </section>)}
        {screen === "welcome" && <section className="tv-welcome"><span className="tv-welcome-art"><Artwork name={images.welcome} /></span><div><AirplaneTilt size={44} /><h1>去旅行吧！</h1><p>探索世界 · 发现更大的精彩</p><button className="tv-white" onClick={openHome}>开启旅程 <ArrowRight size={19} /></button></div></section>}
        {screen === "map" && <MapScreen onOpen={openPlace} />}
        {(screen === "planner" || previous.current.includes("planner")) && <div hidden={screen !== "planner"} className="tv-planner-view">
          <Planner key={editing ? JSON.stringify(editing) : planDestination ?? "new"} city={city} destination={planDestination} initial={editing} onOpen={openPlace} onSave={savePlan} onTrips={() => go("trips")} />
        </div>}
        {screen === "community" && <Community onNotice={setNotice} />}
        {screen === "random" && <RandomTrip onOpen={openPlace} />}
        {screen === "gallery" && <Gallery collected={collected} onCollect={collectCard} onOpen={openPlace} />}
        {screen === "profile" && <Profile favorites={favorites.length + (favoritePOIs.items?.length ?? 0)} footprints={collectionCount(collected)} city={city} onAction={go} onShare={shareCity} />}
        {screen === "messages" && <><Board title="消息" description="查看本机旅行通知。" /><div className="tv-panel tv-empty"><Bell size={34} /><h2>欢迎加入行迹</h2><p>在旅行广场浏览示例动态，或在本机记录旅途见闻。</p><button className="tv-primary" onClick={() => go("community")}>去旅行广场</button></div></>}
        {screen === "favorites" && <>
          <Board title="我的收藏" description="目的地收藏保存在本机。目录景点收藏与当前访客会话关联。" />
          {favoritePlaces.length > 0 && <PlaceGrid {...placeActions} items={favoritePlaces} />}
          <section className="tv-panel tv-favorite-pois"><h2>景点收藏</h2>{favoritePOIFeedback}
            {!favoritePOIs.items && !favoritePOIs.error && <p role="status">正在读取景点收藏…</p>}
            {favoritePOIs.items?.length === 0 && <p>还没有景点收藏。打开目的地的景点页即可收藏。</p>}
            <ul className="tv-stop-list">{favoritePOIs.items?.map(item => <li key={item.id}><MapPin size={17} /><strong>{item.name}</strong><small>{item.category}</small>
              {hasMapCoordinates(item.coordinates) && <a href={`https://www.google.com/maps/search/?api=1&query=${item.coordinates.lat},${item.coordinates.lng}`} target="_blank" rel="noreferrer">查看地图</a>}
              {poiFavoriteButton(item)}</li>)}</ul>
          </section>
        </>}
        {screen === "detail" && <section className="tv-detail"><div className="tv-detail-actions"><button className="tv-back" aria-label="返回" onClick={back}><ArrowLeft size={18} /><span>返回</span></button><button aria-label={favorites.includes(place.id) ? "取消收藏" : "收藏"} aria-pressed={favorites.includes(place.id)} onClick={() => toggleFavorite(place.id)}><Heart size={18} weight={favorites.includes(place.id) ? "fill" : "regular"} /></button><button aria-label="分享攻略" onClick={sharePlace}><ShareNetwork size={18} /></button></div>
          <div className="tv-detail-hero">{place.photo && <span className="tv-detail-art" data-photo={place.photo}><Artwork name={place.photo} alt={place.name + "风光"} /></span>}<div><p className="tv-place-country"><MapPin size={15} /> {place.countryName}</p><h1>{place.name}</h1><p>{place.caption}</p><span className="tv-detail-rating">{place.rating && <><Star size={17} weight="fill" /> {place.rating} <small>· 灵感参考</small></>}</span></div></div>
          <div className="tv-detail-grid"><div className="tv-panel tv-guide"><div className="tv-tabs" aria-label="目的地信息">{["攻略", "行程", "景点", "美食", "住宿", "避雷"].map((tab) => <button key={tab} onClick={() => setDetailTab(tab)} aria-pressed={detailTab === tab}>{tab}</button>)}</div><div className="tv-guide-content">
            {detailStatus === "loading" && <p role="status">正在读取地点目录…</p>}
            {detailStatus === "offline" && <p role="status" className="tv-offline">无法读取地点目录，当前显示本机可用资料。<button onClick={() => void openPlace(place, detailTab)}>重试</button></p>}
            {detailTab === "攻略" && <><p>{place.tips[0]}</p>
              <p className="tv-season"><strong>适游季节</strong>　{seasonNotes[place.id] ?? "暂无已核实的季节信息，建议出发前查询当地天气。"}</p>
              {gallery.length > 0 && <div className="tv-detail-photos">{gallery.map(photo => <span key={photo}><Artwork name={photo} alt={place.name + "风光"} /></span>)}</div>}</>}
            {detailTab === "行程" && <ol className="tv-stop-list">{place.stops.map((item, index) => <li key={item}><span>第 {index + 1} 天</span><strong>{item}</strong></li>)}</ol>}
            {detailTab === "景点" && <>{place.id.startsWith("dest_") && detailStatus === "ready" && favoritePOIFeedback}
              {poi.length > 0 ? <ul className="tv-stop-list">{poi.map((item) => <li key={item.id}><MapPin size={17} /><strong>{item.name}</strong><small>{item.category} · {sourceLabel(item.sourceMeta)}</small>{hasMapCoordinates(item.coordinates) ? <a href={`https://www.google.com/maps/search/?api=1&query=${item.coordinates.lat},${item.coordinates.lng}`} target="_blank" rel="noreferrer" aria-label={`在地图查看${item.name}`}>查看地图</a> : <small>暂无坐标</small>}
                {place.id.startsWith("dest_") && detailStatus === "ready" && poiFavoriteButton(item)}</li>)}</ul> : <p>该目的地暂无关联地点。</p>}</>}
            {detailTab === "美食" && <p>{place.food}</p>}{detailTab === "住宿" && <p>{place.stay}</p>}{detailTab === "避雷" && <p><strong>避雷指南 · </strong>{place.tips[1]}</p>}
            <p className="tv-guide-source">{sourceLabel(place.sourceMeta)} · {freshnessLabel(place.sourceMeta.freshnessStatus)} · {capturedDate(place.sourceMeta.capturedAt) ?? "采集日期未知"}{detailSource && <> · <a href={detailSource} target="_blank" rel="noreferrer">查看来源</a></>}</p>
          </div></div><aside className="tv-panel tv-route-panel"><span className="tv-promo-label"><MapPin size={16} /> 行程推荐</span><h2>{place.name} {routeStops.length ? "3 天经典路线" : "行程规划"}</h2><p>{routeStops.map(stop => stop.name).join(" · ") || "可以先建立空白行程"}</p><strong>{totalRange(place)}</strong><small>{place.budgetRange?.isEstimate ? "人均预算估算" : "人均预算参考"}</small><button className="tv-primary" disabled={detailStatus === "loading"} onClick={beginTrip}>{routeStops.length ? "用这条路线规划" : "开始规划行程"} <ArrowRight size={17} /></button></aside></div>
        </section>}
        {screen === "create" && <TripComposer place={place} poi={poi} initialStops={routeStops} busy={busy} onBack={back} onSave={saveTrip} />}
        {screen === "trips" && <><Board title="我的行程" description="查看已经安排好的旅程。" action={<button className="tv-primary" onClick={() => go("planner")}><Plus size={17} />新建规划</button>} />{tripListState === "error" && <p role="status" className="tv-offline">服务端行程暂时无法加载。<button onClick={() => { setTripListState("loading"); setTripListAttempt((value) => value + 1); }}>重试</button></p>}{tripListState === "loading" && <p role="status" className="workspace-note">正在读取服务端行程…</p>}{ideas.length + trips.length > 0 ? <div className="tv-panel tv-trip-list">
          {ideas.map(idea => <button key={JSON.stringify(idea)} onClick={() => { go("planner"); setEditing(idea); }}>
            <span className="tv-trip-icon"><Path size={20} /></span>
            <span><strong>{idea.origin} → {idea.destination} · {idea.duration} 天</strong><small>{idea.departure} 至 {idea.returnDate}</small><small>人均预算 ¥{idea.budget.join(" – ")} · 本机</small></span>
            <CaretRight style={{ marginLeft: "auto" }} size={18} />
          </button>)}
          {trips.map((trip) => <button key={trip.id} onClick={() => showTrip(trip)}><span className="tv-trip-icon"><Path size={20} /></span><span><strong>{trip.title}</strong><small>{placeFor(trip.destinationId)?.name ?? "旅行"} · {trip.durationDays} 天 · {trip.memberCount} 人{trip.id.startsWith("local_") ? " · 本机" : isNativeDesktop() ? " · 本次演示" : ""}</small></span><strong>{new Intl.NumberFormat("zh-CN", { style: "currency", currency: trip.currency, maximumFractionDigits: 2 }).format(trip.budgetTotalMinor / 100)}</strong><CaretRight size={18} /></button>)}</div> : <div className="tv-panel tv-empty"><Path size={34} /><h2>还没有行程</h2><p>选择心动的目的地，开始规划旅行。</p><button className="tv-primary" onClick={() => go("planner")}>开始规划</button></div>}</>}
        {(screen === "trip" || screen === "workspace") && (workspaceTrip ? <RouteWorkspace key={workspaceTrip.id} trip={workspaceTrip} trips={trips}
          place={placeFor(workspaceTrip.destinationId)} onSelect={setActiveTrip} onSaveLocal={updateLocalTrip} onSaved={updateRemoteTrip} onBack={() => go("trips")} onDirty={setRouteDirty} onPending={setWorkPending} />
          : <Workspace onDiscover={() => go("planner")} onTrips={() => go("trips")} />)}
      </main>
      <MobileNav {...navigation} />
    </div>
  </div>;
}

