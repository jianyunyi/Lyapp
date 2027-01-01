import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, MapPin, Path, Wallet } from "@phosphor-icons/react";
import type { PoiSummary } from "@travelverse/contracts";
import type { CreateTripInput } from "../api/client";
import { Artwork } from "../Artwork";
import { calculatePerPersonBudget, formatCnyMinorUnits } from "../lib/budget";
import { validateTrip } from "../lib/tripForm";
import { isNativeDesktop } from "../api/client";
import type { Place } from "../places";

type Props = {
  place: Place;
  poi: PoiSummary[];
  initialStops: PoiSummary[];
  busy: boolean;
  onBack: () => void;
  onSave: (input: CreateTripInput, local: boolean) => Promise<void>;
};

export function TripComposer({ place, poi, initialStops, busy, onBack, onSave }: Props) {
  const [title, setTitle] = useState(`${place.name}慢游`);
  const [days, setDays] = useState("3");
  const [people, setPeople] = useState("2");
  const [customTotal, setCustomTotal] = useState<string>();
  const [local, setLocal] = useState(!place.id.startsWith("dest_"));
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(() => initialStops.map(stop => stop.id));
  const stops = poi.filter(stop => selected.includes(stop.id));
  const count = Number(people);
  const validCount = Number.isInteger(count) && count >= 1 && count <= 1000;
  const estimate = place.budgetRange?.minMinor;
  const total = customTotal ?? (estimate !== undefined && validCount ? String(estimate * count / 100) : "");
  const { errors, amount: minor } = validateTrip({ title, days, people, total });
  const perPerson = !errors.people && minor !== null
    ? formatCnyMinorUnits(calculatePerPersonBudget(minor, count)).replace(/\.00$/, "")
    : "待填写";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setAttempted(true);
    setError("");
    if (minor === null || Object.keys(errors).length) {
      event.currentTarget.querySelector<HTMLInputElement>(`[name="${Object.keys(errors)[0]}"]`)?.focus();
      return;
    }
    try {
      await onSave({
        title: title.trim(), destination_id: place.id, duration_days: Number(days),
        member_count: count, currency: "CNY", budget_total_minor: minor,
        initial_poi_ids: stops.map(stop => stop.id),
      }, local);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "暂时无法保存行程");
    }
  }
  function field(name: keyof typeof errors) {
    return { name, disabled: busy, "aria-invalid": attempted && !!errors[name], "aria-describedby": attempted && errors[name] ? `invalid-${name}` : undefined };
  }
  const hint = (name: keyof typeof errors) => attempted && errors[name] &&
    <small id={`invalid-${name}`} className="tv-form-error">{errors[name]}</small>;

  return <>
    <button className="tv-back" disabled={busy} onClick={onBack}><ArrowLeft size={18} />返回攻略</button>
    <header className="tv-board"><h1>创建行程</h1></header>
    <form className="tv-feature-grid tv-composer" noValidate onSubmit={submit} aria-busy={busy}>
      <div className="tv-panel tv-trip-form">
        <label>行程名称<input {...field("title")} required maxLength={100} value={title} onChange={e => setTitle(e.target.value)} />{hint("title")}</label>
        <div className="tv-form-row">
          <label>出行天数<input {...field("days")} type="number" required min="1" max="14" value={days} onChange={e => setDays(e.target.value)} />{hint("days")}</label>
          <label>同行人数<input {...field("people")} type="number" required min="1" max="1000" value={people} onChange={e => setPeople(e.target.value)} />{hint("people")}</label>
          <label>总预算（元）<input {...field("total")} required type="text" inputMode="decimal" placeholder="填写总额"
            value={total} onChange={e => setCustomTotal(e.target.value)} />{hint("total")}</label>
        </div>
        {estimate !== undefined && <div className="tv-budget-hint">
          <span>参考人均 {formatCnyMinorUnits(estimate).replace(/\.00$/, "")} 起</span>
          {customTotal !== undefined && <button type="button" disabled={busy} onClick={() => setCustomTotal(undefined)}>按人数重新估算</button>}
        </div>}
        <fieldset disabled={busy}>
          <legend>选择地点（可选） <small>已选 {stops.length} / {poi.length}</small></legend>
          {poi.map(stop => <label className="tv-check" key={stop.id}>
            <input type="checkbox" checked={selected.includes(stop.id)} onChange={e => setSelected(e.target.checked
              ? [...selected, stop.id] : selected.filter(id => id !== stop.id))} />
            {stop.name}<small>{stop.category}</small>
          </label>)}
        </fieldset>
        {place.id.startsWith("dest_") && <label>保存位置
          <select value={local ? "local" : "api"} disabled={busy} onChange={e => { setLocal(e.target.value === "local"); setError(""); }}>
            <option value="api">{isNativeDesktop() ? "本次演示 · 退出应用后清空" : "当前访客 · 由旅行服务保存"}</option>
            <option value="local">仅本机 · 重新打开后仍可查看</option>
          </select>
        </label>}
        {!place.id.startsWith("dest_") && <p>这份行程仅保存在本机。</p>}
        {error && <p className="tv-form-error" role="alert">{error}。输入已保留，请重试{!local && "或选择仅本机保存"}。</p>}
      </div>
      <aside className="tv-panel tv-trip-preview" aria-label="行程预览">
        <div className="tv-preview-cover" data-photo={place.photo}>
          {place.photo && <Artwork name={place.photo} />}
          <div><span><MapPin size={16} weight="fill" />{place.countryName}</span><h2>{place.name}</h2></div>
        </div>
        <div className="tv-preview-body">
          <h3><Path size={20} />{days || "—"} 天 · {people || "—"} 人 · {stops.length} 站</h3>
          <p role="status">{stops.length ? stops.map(stop => stop.name).join(" → ") : "可以先建立空白行程，稍后添加地点。"}</p>
          <div className="tv-preview-actions">
            <div className="tv-preview-cost"><Wallet size={20} />人均预算<output>{perPerson}</output></div>
            <button disabled={busy} className="tv-primary">{busy ? "正在保存…" : "保存行程"} <ArrowRight size={17} /></button>
          </div>
        </div>
      </aside>
    </form>
  </>;
}
