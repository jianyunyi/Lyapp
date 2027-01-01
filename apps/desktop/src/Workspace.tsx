import { useState } from "react";
import { kyotoTrip } from "@travelverse/contracts";
import { Artwork } from "./Artwork";

const money = (value: number) => `¥${value.toLocaleString("zh-CN")}`;

export function Workspace({ onDiscover, onTrips, initialTab = "route" }: { onDiscover: () => void; onTrips: () => void; initialTab?: "route" | "budget" }) {
  const [tab, setTab] = useState<"route" | "budget">(initialTab);
  const [day, setDay] = useState(1);
  const [stops, setStops] = useState([...kyotoTrip.stops]);
  const remaining = kyotoTrip.budget - kyotoTrip.estimated;

  return <div className="workspace">
    <div>
      <header className="workspace-head"><span>工作台 / 京都慢行</span><span className="workspace-badge">首版 · 示例</span></header>
      <div className="workspace-content">
        <div className="workspace-intro"><div><span className="eyebrow">行程工作台 / KYOTO</span><h1>{tab === "budget" ? "行程复盘" : kyotoTrip.title}</h1><p>日本 · 关西　/　3 天 2 晚　/　2 个地点</p></div><button className="primary-button" onClick={onDiscover}>规划新行程 ↗</button></div>
        <nav className="tv-segments" aria-label="工作台导航">
          <button aria-pressed={tab === "route"} onClick={() => setTab("route")}>路线</button>
          <button aria-pressed={tab === "budget"} onClick={() => setTab("budget")}>预算</button>
          <button onClick={onTrips}>我的行程</button>
        </nav>
        <div className="workspace-grid">
          <section className="workspace-card">
            <div className="workspace-split"><h2>{tab === "route" ? "路线安排" : "预算明细"}</h2><span className="workspace-badge">示例草稿</span></div>
            {tab === "route" ? <>
              <div className="workspace-days" aria-label="行程日期">{Array.from({ length: kyotoTrip.days }, (_, index) => index + 1).map((value) => <button key={value} aria-pressed={day === value} onClick={() => setDay(value)}>第 {value} 天</button>)}</div>
              {day === 1 ? stops.map((stop, index) => <article className="workspace-stop" key={stop.id}>
                <span className="stop-number">0{index + 1}</span><div><span className="eyebrow">{kyotoTrip.slots[index]} / {stop.category}</span><h3>{stop.name}</h3><span>{stop.fee}</span></div>
                <button className="quiet-button" aria-label={`${stop.name}调序`} onClick={() => setStops((current) => [...current].reverse())}>↕ 调序</button>
              </article>) : <div className="workspace-empty"><strong>这一天还没有安排</strong><p>留出一点时间，给路上偶遇的风景。</p></div>}
              <p className="workspace-note">调序仅在当前页面生效，示例不会写入已保存行程。</p>
            </> : <>
              <div className="workspace-stop"><div><h3>预算上限</h3><span>拟定总预算</span></div><strong>{money(kyotoTrip.budget)}</strong></div>
              <div className="workspace-stop"><div><h3>预计支出</h3><span>示例估算</span></div><strong>{money(kyotoTrip.estimated)}</strong></div>
              {[["住宿",1200],["交通",380],["餐饮",520],["门票与其他",150]].map(([label, value]) => <div className="workspace-stop" key={label}><div><h3>{label}</h3></div><strong>{money(Number(value))}</strong></div>)}
            </>}
          </section>
          <div>
            <section className="workspace-card workspace-budget"><span className="eyebrow">BUDGET / CNY</span><h2>行程预算</h2><p className="workspace-amount">{money(kyotoTrip.estimated)} <small>/ {money(kyotoTrip.budget)}</small></p><progress aria-label="预计预算使用量" value={kyotoTrip.estimated} max={kyotoTrip.budget} /><div className="workspace-split"><span>预计支出</span><strong>剩余 {money(remaining)}</strong></div><p className="workspace-note">示例估算，实际费用以出行为准。</p></section>
            <figure className="workspace-photo"><span><Artwork name="kyoto" alt="京都风景" /></span><figcaption>京都 · 旅途掠影</figcaption></figure>
          </div>
        </div>
      </div>
    </div>
  </div>;
}

