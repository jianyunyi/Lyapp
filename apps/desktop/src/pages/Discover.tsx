import { useEffect, useRef } from "react";
import {
  ArrowLeft, ArrowRight, CaretRight, DiceFive, Heart, ImagesSquare, MapPin,
  MapTrifold, Path, ShieldCheck, Star,
} from "@phosphor-icons/react";
import { Artwork } from "../Artwork";
import { places, type Place } from "../places";
import { MapScreen } from "./Explore";
import { features, nextFeature } from "../../../mobile/src/travelverse/discovery";
import { freshnessLabel, sourceLabel } from "@travelverse/contracts";

const collections = {
  精选: ["kyoto", "santorini", "dali", "paris"],
  日本: ["fuji", "kyoto", "tokyo", "hokkaido"],
  欧洲: ["rome", "barcelona", "paris", "santorini"],
};
export type Collection = keyof typeof collections;
const byId = (id: string) => places.find(item => item.id === (id === "kyoto" ? "dest_kyoto" : id))!;

type PlaceActions = {
  favorites: string[];
  onFavorite: (id: string) => void;
  onOpen: (place: Place, tab?: string) => void;
};

export function PlaceGrid({ items, favorites, onFavorite, onOpen, showSource }: PlaceActions & { items: Place[]; showSource?: boolean }) {
  return <div className="tv-place-grid">
    {items.map(place => {
      const favorite = favorites.includes(place.id);
      return <article className="tv-place-card" key={place.id}>
        <button className="tv-place-link" onClick={() => onOpen(place)} aria-label={`查看${place.name}攻略`} aria-describedby={`place-${place.id}`}>
          <span className="tv-place-image">
            {place.photo ? <Artwork name={place.photo} alt={`${place.name}风光`} /> : <MapTrifold size={48} weight="duotone" />}
          </span>
        </button>
        <div className="tv-place-info" id={`place-${place.id}`}>
          <span className="tv-place-label">
            <strong>{place.name}</strong>
            <span className="tv-country">{place.countryName}</span>
            {place.rating && <span className="tv-rating"><Star size={16} weight="fill" />{place.rating}</span>}
          </span>
          <small>{showSource ? place.recommendationReason || place.caption : place.caption}</small>
          {showSource && <small className="tv-result-source">{sourceLabel(place.sourceMeta)} · {freshnessLabel(place.sourceMeta.freshnessStatus)}</small>}
        </div>
        <button className="tv-favorite" aria-pressed={favorite} aria-label={`${favorite ? "取消收藏" : "收藏"}${place.name}`} onClick={() => onFavorite(place.id)}>
          <Heart size={20} weight={favorite ? "fill" : "regular"} />
        </button>
      </article>;
    })}
  </div>;
}

type DiscoverProps = PlaceActions & {
  onNavigate: (screen: "map" | "gallery" | "random") => void;
  onBrowse: () => void;
  feature: number;
  onFeature: (index: number) => void;
  collection: Collection;
  onCollection: (name: Collection) => void;
};

export function Discover({ onNavigate, onBrowse, feature, onFeature, collection, onCollection, ...actions }: DiscoverProps) {
  const current = features[feature];
  const place = byId(current.id);
  const move = (step: -1 | 1) => onFeature(nextFeature(feature, step));
  const popular = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = popular.current;
    if (!section || section.getBoundingClientRect().top < window.innerHeight || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      section.classList.add("tv-reveal");
      observer.disconnect();
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return <>
    <div className="tv-home-grid">
      <div className="tv-home-main">
        <section className="tv-hero" aria-label="精选目的地" aria-roledescription="轮播">
          <span key={current.photo} className="tv-hero-art"><Artwork name={current.photo} alt={`${place.name}风光`} /></span>
          <div className="tv-hero-copy" aria-live="polite" aria-atomic="true">
            <p><MapPin weight="fill" size={18} />{place.countryName} · {current.region}</p>
            <h1>{place.name}<span lang="en">{current.title}</span></h1>
            <p className="tv-hero-description">{current.line}</p>
          </div>
          <div className="tv-hero-actions">
            <button className="tv-white" onClick={() => actions.onOpen(place)}>查看攻略 <ArrowRight size={18} /></button>
            <div className="tv-slide-controls">
              <span aria-hidden="true">0{feature + 1} <small>/ 0{features.length}</small></span>
              <button aria-label="上一个目的地" onClick={() => move(-1)}><ArrowLeft size={20} /></button>
              <button aria-label="下一个目的地" onClick={() => move(1)}><ArrowRight size={20} /></button>
            </div>
          </div>
        </section>
        <nav className="tv-shortcuts" aria-label="旅行快捷入口">
          <button onClick={() => actions.onOpen(place, "行程")}><Path weight="duotone" />推荐路线</button>
          <button onClick={() => actions.onOpen(place, "避雷")}><ShieldCheck weight="duotone" />避雷指南</button>
          <button onClick={() => onNavigate("random")}><DiceFive weight="duotone" />随机旅行</button>
          <button onClick={() => onNavigate("gallery")}><ImagesSquare weight="duotone" />旅行图鉴</button>
        </nav>
      </div>
      <MapScreen compact onOpen={actions.onOpen} onExpand={() => onNavigate("map")} />
    </div>
    <section className="tv-hot" ref={popular} aria-labelledby="popular-title">
      <header className="tv-collection-heading">
        <h2 id="popular-title">热门目的地</h2>
        <div className="tv-filters" role="group" aria-label="目的地分类">
          {(Object.keys(collections) as Collection[]).map(name =>
            <button key={name} aria-pressed={collection === name} onClick={() => onCollection(name)}>{name}</button>
          )}
        </div>
        <button className="tv-text-button" onClick={onBrowse}>查看全部 <CaretRight size={16} /></button>
      </header>
      <PlaceGrid {...actions} items={collections[collection].map(byId)} />
    </section>
  </>;
}
