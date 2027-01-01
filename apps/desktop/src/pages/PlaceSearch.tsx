import { ArrowSquareOut, MagnifyingGlass, MapPin } from "@phosphor-icons/react";
import { hasMapCoordinates, isPlaceQuery, placeMapUrl, type PlaceSearchResult, type PoiSummary } from "@travelverse/contracts";
import { useState, type FormEvent } from "react";
import { RequestError, searchPlaces } from "../api/client";

export function PlaceSearch({ onLocate }: { onLocate?: (place: PoiSummary) => void }) {
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<PlaceSearchResult>();
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !isPlaceQuery(draft)) return;
    setPending(true);
    setError("");
    setResult(undefined);
    try {
      setResult(await searchPlaces(draft));
    } catch (cause) {
      setError(cause instanceof RequestError ? cause.message : "无法连接地点检索服务，请重试");
    } finally {
      setPending(false);
    }
  }

  return <section className="tv-panel tv-place-search" aria-label="地名与地址搜索">
    <form role="search" onSubmit={submit}>
      <label htmlFor="map-place-query">搜索地名或地址</label>
      <div className="tv-place-search-input">
        <input id="map-place-query" type="search" value={draft} readOnly={pending} placeholder="例如 京都清水寺" onChange={event => {
          setDraft(event.target.value);
          setResult(undefined);
          setError("");
        }} />
        <button className="tv-primary" disabled={pending || !isPlaceQuery(draft)}><MagnifyingGlass size={18} />搜索</button>
      </div>
    </form>
    {error ? <p role="alert">{error}。你仍可浏览精选景点。</p> : <p role="status">{pending ? "正在搜索地点…" : result ? result.items.length ? `找到 ${result.items.length} 个地点` : "没有匹配地点，试试加上城市名称。" : "输入至少 2 个字符开始搜索。"}</p>}
    {!!result?.items.length && <>
      <ul>
        {result.items.map(place => <li key={place.id}>
          <MapPin size={18} aria-hidden="true" />
          <div><strong>{place.name}</strong>{place.address && place.address !== place.name && <small>{place.address}</small>}</div>
          {hasMapCoordinates(place.coordinates) && <div className="tv-result-actions">
            {onLocate && <button className="tv-outline" aria-label={`定位${place.name}`} onClick={() => onLocate(place)}>定位</button>}
            <a href={placeMapUrl(place.coordinates)} target="_blank" rel="noopener noreferrer" title="在外部地图打开" aria-label={`在地图打开${place.name}`}>{onLocate ? <ArrowSquareOut size={20} /> : "在地图打开"}</a>
          </div>}
        </li>)}
      </ul>
      <small>{result.attribution}</small>
    </>}
  </section>;
}
