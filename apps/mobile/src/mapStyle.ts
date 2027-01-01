import type { MapProps } from "@maplibre/maplibre-react-native";
import { geoapifyMapCredits, type MapConfigWire } from "@travelverse/contracts";

export function mapStyleFor(config: MapConfigWire, apiOrigin: string): MapProps["mapStyle"] {
  if (config.provider === "openfreemap") return config.style_url;
  return {
    version: 8,
    sources: {
      geoapify: {
        type: "raster",
        tiles: [apiOrigin + config.tile_url],
        tileSize: 256,
        maxzoom: 20,
        attribution: geoapifyMapCredits,
      },
    },
    layers: [{ id: "basemap", type: "raster", source: "geoapify" }],
  };
}
