import { useEffect, useRef } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { geoapifyMapCredits, type PoiSummary } from "@travelverse/contracts";
import type { parisPins } from "../../../mobile/assets/travelverse/paris";

type Pin = typeof parisPins[number];
type LiveMapProps = {
  tileUrl: string;
  pins: readonly Pin[];
  route: boolean;
  selected?: Pin;
  place?: PoiSummary;
  onSelect: (pin: Pin) => void;
  onFailure: () => void;
};

function position(pin: Pin): L.LatLngTuple {
  const [lng, lat] = pin.point;
  return [lat, lng];
}

function marker(point: L.LatLngTuple, title: string, tint: string, active: boolean) {
  const dot = document.createElement("span");
  dot.style.backgroundColor = tint;
  const icon = L.divIcon({ className: "tv-live-marker", html: dot, iconSize: [36, 40], iconAnchor: [18, 35] });
  const label = document.createElement("strong");
  label.textContent = title;
  return L.marker(point, { icon, title, zIndexOffset: active ? 1000 : 0 })
    .bindTooltip(label, { permanent: active, direction: "top", offset: [0, -32] });
}

export default function LiveMap({ tileUrl, pins, route, selected, place, onSelect, onFailure }: LiveMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);

  useEffect(() => {
    const element = container.current!;
    const view = L.map(element, { maxZoom: 20, scrollWheelZoom: false, zoomControl: false });
    map.current = view;
    view.attributionControl.setPrefix(false);
    L.control.zoom({ zoomInTitle: "放大", zoomOutTitle: "缩小" }).addTo(view);
    const tiles = L.tileLayer(tileUrl, { maxZoom: 20, attribution: geoapifyMapCredits });
    let loaded = false;
    tiles.on("loading", () => { loaded = false; });
    tiles.on("tileload", () => { loaded = true; });
    tiles.on("load", () => { if (!loaded) onFailure(); });
    tiles.addTo(view);
    const observer = new ResizeObserver(() => view.invalidateSize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      tiles.off();
      view.remove();
      map.current = null;
    };
  }, [tileUrl, onFailure]);

  useEffect(() => {
    const view = map.current!;
    const features = L.layerGroup().addTo(view);
    if (place) {
      const { lat, lng } = place.coordinates;
      view.setView([lat, lng], 15, { animate: false });
      marker([lat, lng], place.name, "#e34a57", true).addTo(features);
    } else {
      const points = pins.map(position);
      if (selected) view.setView(position(selected), Math.max(view.getZoom() || 0, 14), { animate: false });
      else view.fitBounds(points, { padding: [55, 65], maxZoom: 15, animate: false });
      if (route) L.polyline(points, { color: "#1268cd", dashArray: "7 8", weight: 4 }).addTo(features);
      for (const pin of pins) {
        marker(position(pin), pin.title, pin.tint, pin === selected).on("click", () => onSelect(pin)).addTo(features);
      }
    }
    return () => { features.remove(); };
  }, [tileUrl, pins, route, selected, place, onSelect, onFailure]);

  return <div className="tv-live-map" role="region" aria-label="在线旅行地图" ref={container} />;
}
