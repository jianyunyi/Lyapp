import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { capturedDate, freshnessLabel, sourceLabel, sourceLink } from "@travelverse/contracts";
import { loadDestination, searchDestinations } from "./api";
import "./style.css";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

function OperationsHome() {
  const [query, setQuery] = useState("京都");
  const [submitted, setSubmitted] = useState("京都");
  const [selectedId, setSelectedId] = useState("");
  const destinations = useQuery({ queryKey: ["destinations", submitted], queryFn: () => searchDestinations(submitted) });
  const selected = destinations.data?.find((item) => item.id === selectedId) ?? destinations.data?.[0];
  const detail = useQuery({
    queryKey: ["destination", selected?.id],
    queryFn: () => loadDestination(selected!.id),
    enabled: Boolean(selected?.id),
  });
  const pois = detail.data?.pois ?? [];
  const freshCount = pois.filter((poi) => poi.sourceMeta.freshnessStatus === "fresh").length;
  const unknownCount = pois.filter((poi) => poi.sourceMeta.freshnessStatus === "unknown").length;
  const staleCount = pois.filter((poi) => poi.sourceMeta.freshnessStatus === "stale").length;

  return (
    <div className="shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="行迹运营工作台首页">
          <span className="brand-mark">行</span>
          <span><strong>行迹</strong><small>TRAVELVERSE</small></span>
        </a>
        <div className="workspace-label">运营工作台</div>
        <nav aria-label="运营导航">
          <a className="nav-link active" href="#places"><span className="nav-glyph">地</span>目的地与地点</a>
        </nav>
        <div className="sidebar-note"><span className="status-dot" />P0 样本环境</div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="breadcrumb">运营 <span>/</span> 地点数据</div>
          <div className="environment-badge"><span className="status-dot" />本地样本</div>
        </header>

        <section className="page-heading" id="places">
          <div>
            <p className="eyebrow">DESTINATION DATA</p>
            <h1>目的地与地点</h1>
            <p className="lede">检查地点信息、来源记录和数据时效，为旅行决策提供可靠依据。</p>
          </div>
          <form className="search-form" onSubmit={(event) => {
            event.preventDefault();
            const term = query.trim();
            if (term === submitted) void destinations.refetch();
            else { setSelectedId(""); setSubmitted(term); }
          }}>
            <label className="sr-only" htmlFor="destination-search">搜索目的地</label>
            <input id="destination-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="留空查看全部目的地" />
            <button type="submit">搜索</button>
          </form>
        </section>

        <section className="notice" aria-label="样本数据提示">
          <div className="notice-mark">i</div>
          <div><strong>当前展示的是本地样本数据</strong><p>地图供应商、真实 POI 来源和生产数据尚未接入。未知时效不会被标记为已核验。</p></div>
        </section>

        <section className="summary-grid" aria-label="数据摘要">
          <article className="summary-card"><span className="summary-label">匹配目的地</span><strong>{destinations.data?.length ?? "—"}</strong><span className="summary-foot">当前搜索结果</span></article>
          <article className="summary-card"><span className="summary-label">地点样本</span><strong>{detail.isLoading ? "…" : pois.length}</strong><span className="summary-foot">已关联 POI</span></article>
          <article className="summary-card"><span className="summary-label">近期核验</span><strong>{detail.isLoading ? "…" : freshCount}</strong><span className="summary-foot">需要真实来源验证</span></article>
          <article className="summary-card summary-card-accent"><span className="summary-label">待核验地点</span><strong>{detail.isLoading ? "…" : unknownCount + staleCount}</strong><span className="summary-foot">{unknownCount} 个时效未知 · {staleCount} 个需要复核</span></article>
        </section>

        <section className="data-section">
          <div className="section-heading">
            <div><h2>地点清单</h2><p>{selected ? `${selected.name} · ${selected.countryName}` : "搜索并选择目的地"}</p></div>
            {selected && <label className="destination-picker">匹配目的地
              <select value={selected.id} onChange={(event) => setSelectedId(event.target.value)}>
                {destinations.data?.map((destination) => <option key={destination.id} value={destination.id}>{destination.name} · {destination.countryName}</option>)}
              </select>
            </label>}
          </div>

          {destinations.isLoading || detail.isLoading ? <div className="state-panel">正在读取地点数据…</div> : null}
          {destinations.isError && <div role="alert" className="state-panel error-state">{destinations.error.message}<button onClick={() => void destinations.refetch()}>重试搜索</button></div>}
          {detail.isError && <div role="alert" className="state-panel error-state">{detail.error.message}<button onClick={() => void detail.refetch()}>重试读取地点</button></div>}
          {detail.isSuccess && !pois.length && <div role="status" className="state-panel">该目的地暂无关联地点。</div>}
          {!destinations.isLoading && !destinations.isError && destinations.data?.length === 0 ? <div className="state-panel">没有找到匹配目的地，请调整搜索词。</div> : null}

          {!detail.isLoading && pois.length > 0 ? <div className="table-wrap">
            <table>
              <thead><tr><th>地点</th><th>类别</th><th>数据来源</th><th>时效状态</th><th>最后采集</th></tr></thead>
              <tbody>{pois.map((poi) => {
                const source = poi.sourceMeta;
                const link = sourceLink(source.sourceUrl);
                return <tr key={poi.id}>
                <td><div className="place-cell"><span className="place-avatar">{poi.name.slice(0, 1)}</span><span><strong>{poi.name}</strong><small>{poi.id}</small></span></div></td>
                <td>{poi.category}</td>
                <td>{link ? <a className="source-tag" href={link} target="_blank" rel="noreferrer">{sourceLabel(source)}</a> : <span className="source-tag">{sourceLabel(source)}</span>}</td>
                <td><span className={`freshness freshness-${source.freshnessStatus}`}>{freshnessLabel(source.freshnessStatus)}</span></td>
                <td>{capturedDate(source.capturedAt) ?? "未知"}</td>
              </tr>;
              })}</tbody>
            </table>
          </div> : null}
        </section>
        <footer className="footer-note">行迹 TRAVELVERSE · P0 运营基础</footer>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<QueryClientProvider client={queryClient}><OperationsHome /></QueryClientProvider>);
