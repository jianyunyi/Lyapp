import { useEffect, useState } from "react";
import { maxRouteStops, moveRouteStop, moveRouteStopToDay, routeDraft, routeInput, type DraftStop, type Trip } from "@travelverse/contracts";
import { getDestination, getTrip, isNativeDesktop, replaceTripRoute, RequestError, type DestinationDetail } from "./api/client";
import { localStops, type Place } from "./places";
import { BudgetWorkspace } from "./BudgetWorkspace";

const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("zh-CN", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);

export function RouteWorkspace({ trip, trips, place, onSelect, onSaveLocal, onSaved, onBack, onDirty, onPending }: {
  trip: Trip;
  trips: Trip[];
  place?: Place;
  onSelect: (trip: Trip) => void;
  onSaveLocal: (trip: Trip) => void;
  onSaved: (trip: Trip) => void;
  onBack: () => void;
  onDirty: (value: boolean) => void;
  onPending: (value: boolean) => void;
}) {
  const local = trip.id.startsWith("local_");
  const [current, setCurrent] = useState(trip);
  const [stops, setStops] = useState(() => routeDraft(trip.items));
  const [day, setDay] = useState(1);
  const [tab, setTab] = useState<"route" | "budget">("route");
  const [selected, setSelected] = useState("");
  const [detail, setDetail] = useState<DestinationDetail>();
  const [loadState, setLoadState] = useState<"loading" | "error" | "ready">("loading");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [budgetDirty, setBudgetDirty] = useState(false);
  const [budgetPending, setBudgetPending] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const dirty = JSON.stringify(routeInput(stops)) !== JSON.stringify(routeInput(routeDraft(current.items)));
  const options = detail?.pois ?? (local && place ? localStops(place) : []);
  const dayStops = stops.filter((stop) => stop.item.dayIndex === day);
  const estimate = (detail?.destination ?? place)?.budgetRange;
  const available = options.filter((poi) => !dayStops.some((stop) => stop.item.poiId === poi.id));

  useEffect(() => {
    if (local && !current.destinationId.startsWith("dest_")) return;
    let active = true;
    void getDestination(current.destinationId).then((data) => {
      if (active) { setDetail(data); setLoadState("ready"); }
    }).catch(() => { if (active) setLoadState("error"); });
    return () => { active = false; };
  }, [current.destinationId, local, attempt]);

  useEffect(() => {
    onDirty(dirty || budgetDirty);
    onPending(saving || budgetPending);
    if (!dirty && !saving && !budgetDirty && !budgetPending) return;
    function leave(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener("beforeunload", leave);
    return () => { onDirty(false); onPending(false); window.removeEventListener("beforeunload", leave); };
  }, [dirty, saving, budgetDirty, budgetPending, onDirty, onPending]);

  function edit(update: (previous: DraftStop[]) => DraftStop[]) {
    setStops(update);
    setMessage("");
    if (!conflict) setError("");
  }

  async function persist(reload = false) {
    if (saving || budgetPending || (!reload && (!dirty || conflict))) return;
    if (reload && dirty && !window.confirm("重新载入会放弃本次路线修改。确定继续吗？")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const saved = reload ? await getTrip(current.id) : local ? {
        ...current,
        items: stops.map(({ key, item }) => ({ ...item, id: item.id ?? key })).sort((a, b) => a.dayIndex - b.dayIndex),
        version: current.version + 1,
        updatedAt: new Date().toISOString(),
      } : await replaceTripRoute(current, routeInput(stops));
      if (local) onSaveLocal(saved);
      else onSaved(saved);
      setCurrent(saved);
      setStops(routeDraft(saved.items));
      setConflict(false);
      setMessage(reload ? "已载入最新路线" : "路线已保存");
    } catch (cause) {
      if (cause instanceof RequestError && cause.status === 409) setConflict(true);
      setError(cause instanceof Error ? cause.message : "路线暂时无法保存，请重试");
    } finally { setSaving(false); }
  }

  return <section className="workspace">
    <header className="workspace-head"><span>工作台 / 我的行程</span><span className="workspace-badge">{local ? "本机行程" : isNativeDesktop() ? "演示行程 · 退出后清空" : "服务端行程"}</span></header>
    <div className="workspace-content">
      <div className="workspace-intro"><div><span className="eyebrow">行程工作台</span><h1>{current.title}</h1><p>{detail?.destination.name ?? place?.name ?? "旅行"} · {current.durationDays} 天 · {current.memberCount} 人</p></div>
        <label className="workspace-control">切换行程<select value={current.id} disabled={saving || budgetPending} onChange={(event) => {
          const next = trips.find((candidate) => candidate.id === event.target.value);
          if (next && (!(dirty || budgetDirty) || window.confirm("切换行程会放弃本次修改。确定继续吗？"))) onSelect(next);
        }}>{trips.map((candidate) => <option value={candidate.id} key={candidate.id}>{candidate.title}</option>)}</select></label></div>
      <nav className="tv-segments" aria-label="工作台导航">
        <button disabled={budgetPending} aria-pressed={tab === "route"} onClick={() => { if (!budgetDirty || window.confirm("返回路线会放弃正在编辑的费用。确定继续吗？")) setTab("route"); }}>路线</button>
        <button disabled={saving} aria-pressed={tab === "budget"} onClick={() => setTab("budget")}>预算</button>
        <button disabled={saving || budgetPending} onClick={onBack}>我的行程</button>
      </nav>
      <div className="workspace-grid">
        <section className="workspace-card">
          <div className="workspace-split"><h2>{tab === "route" ? "路线安排" : "预算明细"}</h2><span className="workspace-badge">{dirty ? "有未保存修改" : `第 ${current.version} 版`}</span></div>
          {tab === "route" ? <>
            <div className="workspace-days" aria-label="行程日期">{Array.from({ length: current.durationDays }, (_, index) => index + 1).map((value) =>
              <button key={value} aria-pressed={day === value} onClick={() => { setDay(value); setSelected(""); }}>第 {value} 天</button>)}</div>
            {!dayStops.length && <div className="workspace-empty"><strong>这一天还没有安排</strong><p>从下方选择地点加入路线。</p></div>}
            <ol className="workspace-route-list">{dayStops.map(({ item, key }, index) => {
              const option = options.find((candidate) => candidate.id === item.poiId);
              const name = option?.name ?? item.poiId;
              return <li className="workspace-stop" key={key}>
                <span className="stop-number">{String(index + 1).padStart(2, "0")}</span>
                <div><h3>{name}</h3>{option && <span>{option.category}</span>}{item.note && <p>{item.note}</p>}</div>
                <div className="workspace-actions">
                  <button className="quiet-button" disabled={saving || index === 0} aria-label={`上移${name}`} onClick={() => edit((previous) => moveRouteStop(previous, key, -1))}>↑</button>
                  <button className="quiet-button" disabled={saving || index === dayStops.length - 1} aria-label={`下移${name}`} onClick={() => edit((previous) => moveRouteStop(previous, key, 1))}>↓</button>
                  <select aria-label={`${name}安排天数`} disabled={saving} value={item.dayIndex} onChange={(event) => { const next = Number(event.target.value); edit((previous) => moveRouteStopToDay(previous, key, next)); }}>
                    {Array.from({ length: current.durationDays }, (_, n) => <option key={n} value={n + 1}>第 {n + 1} 天</option>)}
                  </select>
                  <button className="quiet-button" disabled={saving} aria-label={`移除${name}`} onClick={() => edit((previous) => previous.filter((stop) => stop.key !== key))}>移除</button>
                </div>
              </li>;
            })}</ol>
            <div className="workspace-actions workspace-add">
              <label className="workspace-control">加入第 {day} 天<select value={selected} disabled={saving || !available.length} onChange={(event) => setSelected(event.target.value)}>
                <option value="">{available.length ? "选择地点" : "没有可添加的地点"}</option>
                {available.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select></label>
              <button className="quiet-button" disabled={saving || !selected || stops.length >= maxRouteStops} onClick={() => {
                const key = `route_${crypto.randomUUID()}`;
                edit((previous) => [...previous, { key, item: { dayIndex: day, poiId: selected } }]); setSelected("");
              }}>添加地点</button>
            </div>
            {loadState === "loading" && !options.length && current.destinationId.startsWith("dest_") && <p className="workspace-note">正在加载地点…</p>}
            {loadState === "error" && <p className="workspace-note">地点数据暂未加载。<button className="quiet-button" onClick={() => { setLoadState("loading"); setAttempt(attempt + 1); }}>重试</button></p>}
            {stops.length >= maxRouteStops && <p className="workspace-note">一份路线最多保存 {maxRouteStops} 个停靠点。</p>}
          </> : <>
            <div className="workspace-stop"><div><h3>预算上限</h3><span>创建行程时填写</span></div><strong>{money(current.budgetTotalMinor, current.currency)}</strong></div>
            <div className="workspace-stop"><div><h3>人均参考</h3><span>按 {current.memberCount} 人均摊</span></div><strong>{money(Math.floor(current.budgetTotalMinor / current.memberCount), current.currency)}</strong></div>
            <BudgetWorkspace trip={current} local={local} onDirty={setBudgetDirty} onPending={setBudgetPending} onSaveLocal={(localBudget) => {
              const saved = { ...current, localBudget, updatedAt: new Date().toISOString() };
              onSaveLocal(saved);
              setCurrent(saved);
            }} />
          </>}
          {(tab === "route" || dirty) && <div className="workspace-actions workspace-save"><button className="tv-primary" disabled={saving || budgetPending || !dirty || conflict} onClick={() => void persist()}>{saving ? "处理中…" : "保存路线"}</button>
            {!local && <button className="quiet-button" disabled={saving || budgetPending} onClick={() => void persist(true)}>载入服务端路线</button>}
            {local && dirty && <button className="quiet-button" disabled={saving} onClick={() => { setStops(routeDraft(current.items)); setError(""); }}>撤销修改</button>}</div>}
          {error && <p role="alert" className="workspace-error">{error}{conflict ? "。本次修改仍在这里，载入前可查看。" : ""}</p>}
          {message && <p role="status" className="workspace-note">{message}</p>}
        </section>
        <section className="workspace-card workspace-budget"><span className="eyebrow">行程概况</span><h2>计划预算</h2>
          <p className="workspace-amount">{money(current.budgetTotalMinor, current.currency)}</p>
          <p>{current.durationDays} 天 · {current.memberCount} 人 · {stops.length} 个停靠点</p>
          <dl className="tv-estimate">
            <dt>人均预算</dt><dd>{money(Math.floor(current.budgetTotalMinor / current.memberCount), current.currency)}</dd>
            <dt>目的地人均{estimate?.isEstimate ? "估算" : "参考"}</dt>
            <dd>{estimate ? `${money(estimate.minMinor, estimate.currency)} – ${money(estimate.maxMinor, estimate.currency)}` : "暂无可靠参考"}</dd>
          </dl>
        </section>
      </div>
    </div>
  </section>;
}
