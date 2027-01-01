import { useEffect, useRef, useState } from "react";
import {
  AirplaneTilt, Bell, CalendarDots, CaretDown, CaretRight, ChatsCircle, Check,
  DiceFive, Heart, House, ImagesSquare, MagnifyingGlass, MapPin, MapTrifold,
  Notebook, Path, Plus, User, X,
} from "@phosphor-icons/react";
import { Artwork } from "./Artwork";

export const titles = {
  welcome: "去旅行吧", home: "首页", detail: "目的地攻略", map: "地图发现", planner: "行程规划",
  community: "旅行广场", random: "随机旅行", gallery: "旅行图鉴", profile: "我的", messages: "消息",
  favorites: "我的收藏", trips: "我的行程", trip: "行程详情", create: "创建行程", workspace: "行程工作台",
};
export type Screen = keyof typeof titles;
type NavigationProps = { screen: Screen; navigate: (page: Screen) => void };

const explore = [
  { page: "home", icon: House }, { page: "map", icon: MapTrifold },
  { page: "planner", icon: Path }, { page: "community", icon: ChatsCircle },
  { page: "random", icon: DiceFive },
] as const;
const personal = [
  { page: "trips", icon: CalendarDots }, { page: "favorites", icon: Heart },
  { page: "gallery", icon: ImagesSquare }, { page: "workspace", icon: Notebook },
] as const;
const cities = ["北京", "上海", "广州", "深圳", "杭州", "成都", "重庆", "西安"];

export function Sidebar({ screen, navigate }: NavigationProps) {
  const current = screen === "detail" ? "home" : screen === "trip" ? "trips" : screen === "create" ? "planner" : screen;
  const link = ({ page, icon: Icon }: typeof explore[number] | typeof personal[number]) =>
    <button key={page} className="tv-nav-item" aria-current={current === page ? "page" : undefined} onClick={() => navigate(page)}>
      <Icon size={22} weight={current === page ? "fill" : "regular"} />{titles[page]}
    </button>;
  return <aside className="tv-sidebar">
    <button className="tv-brand" onClick={() => navigate("welcome")} aria-label="行迹 TRAVELVERSE 欢迎页">
      <span className="tv-brand-mark"><AirplaneTilt size={28} weight="fill" /></span>
      <span><strong>行迹</strong><small>TRAVELVERSE</small></span>
    </button>
    <nav aria-label="探索导航" className="tv-side-nav">
      <span className="tv-nav-label">旅行探索</span>{explore.map(link)}
      <span className="tv-nav-label tv-personal-label">我的旅行</span>{personal.map(link)}
    </nav>
    <button className="tv-user" aria-current={screen === "profile" ? "page" : undefined} onClick={() => navigate("profile")}>
      <span className="tv-avatar"><Artwork name="avatarCat" /></span>
      <span>旅行的猫咪<small>个人主页</small></span><CaretRight size={16} />
    </button>
  </aside>;
}

type ToolbarProps = NavigationProps & {
  city: string;
  onCity: (value: string) => void;
  query: string;
  onQuery: (value: string) => void;
  onSearch: (term: string) => void;
};

export function Toolbar({ screen, navigate, city, onCity, query, onQuery, onSearch }: ToolbarProps) {
  const [open, setOpen] = useState(false);
  const cityPicker = useRef<HTMLDivElement>(null);
  const cityButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { setOpen(false); }, [screen]);
  useEffect(() => {
    function outside(event: Event) {
      if (!cityPicker.current?.contains(event.target as Node)) setOpen(false);
    }
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape" && open) {
        setOpen(false);
        cityButton.current?.focus();
      }
      if (event.key !== "/" || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      if ((event.target as Element).closest("input,textarea,select,[contenteditable],dialog") || !input.current?.offsetWidth) return;
      event.preventDefault();
      input.current.focus();
      input.current.select();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", keydown);
    };
  }, [open]);
  return <header className="tv-header">
    <div className="tv-city" ref={cityPicker}>
      <button className="tv-city-button" ref={cityButton} aria-label={`切换出发地，当前${city}`} onClick={() => setOpen(!open)} aria-expanded={open}>
        <MapPin size={22} weight="fill" />{city}<CaretDown size={14} />
      </button>
      {open && <div className="tv-city-list" role="group" aria-label="选择出发城市">
        <strong>选择出发地</strong>
        {cities.map(item => <button key={item} aria-pressed={city === item} onClick={() => {
          onCity(item); setOpen(false); cityButton.current?.focus();
        }}>{item}{item === city && <Check size={16} />}</button>)}
      </div>}
    </div>
    <form className="tv-search" role="search" onSubmit={event => { event.preventDefault(); onSearch(query); }}>
      <button type="submit" aria-label="搜索"><MagnifyingGlass size={20} /></button>
      <input type="search" ref={input} value={query} onChange={event => onQuery(event.target.value)}
        placeholder="搜索目的地或景点" aria-label="搜索目的地或景点" aria-keyshortcuts="/" enterKeyHint="search" />
      {!query && <kbd aria-hidden="true">/</kbd>}
    </form>
    <button className="tv-icon-button tv-notifications" aria-current={screen === "messages" ? "page" : undefined} onClick={() => navigate("messages")} aria-label="消息"><Bell size={23} /></button>
    {screen === "planner" ?
      <button className="tv-outline tv-plan-button" onClick={() => navigate("trips")}><CalendarDots size={18} />我的行程</button> :
      <button className="tv-primary tv-plan-button" onClick={() => navigate("planner")}><Plus weight="bold" size={18} />规划行程</button>}
  </header>;
}

export function MobileNav({ screen, navigate }: NavigationProps) {
  const menu = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 951px)");
    const close = () => { if (wide.matches) menu.current?.close(); };
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);
  return <nav className="tv-mobile-nav" aria-label="移动端导航">
    <button aria-current={screen === "home" ? "page" : undefined} onClick={() => navigate("home")}><House size={22} />首页</button>
    <button aria-current={screen === "map" ? "page" : undefined} onClick={() => navigate("map")}><MapTrifold size={22} />地图</button>
    <button className="tv-quick-button" aria-label="旅行快捷操作" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}><Plus size={24} /></button>
    <button aria-current={screen === "community" ? "page" : undefined} onClick={() => navigate("community")}><ChatsCircle size={22} />广场</button>
    <button aria-current={["profile", "favorites", "trips", "trip"].includes(screen) ? "page" : undefined} onClick={() => navigate("profile")}><User size={22} />我的</button>
    <dialog className="tv-quick-menu" aria-labelledby="quick-title" ref={menu}>
      <header><h2 id="quick-title">旅行快捷操作</h2><button className="tv-icon-button" aria-label="关闭快捷操作" onClick={() => menu.current?.close()}><X size={24} /></button></header>
      {[explore[2], ...personal, explore[4], { page: "messages", icon: Bell } as const].map(({ page, icon: Icon }) =>
        <button key={page} aria-current={screen === page ? "page" : undefined} onClick={() => { menu.current?.close(); navigate(page); }}>
          <Icon size={24} weight="duotone" />{titles[page]}<CaretRight size={18} />
        </button>
      )}
    </dialog>
  </nav>;
}
