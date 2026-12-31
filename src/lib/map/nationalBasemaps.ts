import type { StyleSpecification } from "maplibre-gl";
import {
  FINLAND_BOUNDS,
  FINLAND_MAX_ZOOM,
  finlandTilePath,
  type FinlandLayer,
} from "@/lib/map/finlandTiles";

type RasterSource = Extract<StyleSpecification["sources"][string], { type: "raster" }>;

/** [west, south, east, north]. Tiles outside are never requested. */
type Bounds = [number, number, number, number];

const NORWAY: Bounds = [3.77, 57.64, 31.99, 71.57];
const NORWEGIAN_WATERS: Bounds = [-14.66, 53.75, 44.25, 81.78];
const SVALBARD: Bounds = [7.4, 73.7, 36.1, 81.2];
const SWITZERLAND: Bounds = [5.14, 45.39, 11.48, 48.24];

/** Kartverket's open tile cache. Tiles are transparent outside Norway. */
function kartverketSource(layer: string, bounds: Bounds): RasterSource {
  return {
    type: "raster",
    tiles: [
      `https://cache.kartverket.no/v1/wmts/1.0.0/${layer}/default/webmercator/{z}/{y}/{x}.png`,
    ],
    tileSize: 256,
    maxzoom: 18,
    bounds,
    attribution: '© <a href="https://www.kartverket.no/">Kartverket</a>',
  };
}

function swisstopoSource(layer: string): RasterSource {
  return {
    type: "raster",
    tiles: [
      `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.${layer}/default/current/3857/{z}/{x}/{y}.jpeg`,
    ],
    tileSize: 256,
    minzoom: 7,
    maxzoom: 18,
    bounds: SWITZERLAND,
    attribution: '© <a href="https://www.swisstopo.admin.ch/">swisstopo</a>',
  };
}

function finlandSource(layer: FinlandLayer): RasterSource {
  return {
    type: "raster",
    tiles: [finlandTilePath(layer)],
    tileSize: 256,
    maxzoom: FINLAND_MAX_ZOOM,
    bounds: FINLAND_BOUNDS,
    attribution: '© <a href="https://www.maanmittauslaitos.fi/">Maanmittauslaitos</a>',
  };
}

/** Kartverket's land maps stop at the mainland, so Svalbard comes from the Polar Institute. */
const SVALBARD_SOURCE: RasterSource = {
  type: "raster",
  tiles: [
    "https://geodata.npolar.no/arcgis/rest/services/Basisdata/NP_Basiskart_Svalbard_WMTS_3857/MapServer/tile/{z}/{y}/{x}",
  ],
  tileSize: 256,
  maxzoom: 15,
  bounds: SVALBARD,
  attribution: '© <a href="https://www.npolar.no/">Norsk Polarinstitutt</a>',
};

export type NationalBasemapId =
  | "kartverket"
  | "kartverket_raster"
  | "kartverket_sea"
  | "finland_topo"
  | "finland_light"
  | "swisstopo"
  | "swisstopo_winter";

export type NationalBasemap = {
  id: NationalBasemapId;
  country: string;
  /** Short name for the collapsed section. */
  label: string;
  /** Text in the picker, below the country heading. */
  optionLabel: string;
  sources: Record<string, RasterSource>;
  /** Offered only when the server has a key for the service. */
  needsServerKey?: boolean;
};

/** Official maps from national mapping agencies. */
export const NATIONAL_BASEMAPS: readonly NationalBasemap[] = [
  {
    id: "kartverket",
    country: "Norway",
    label: "Norway topo",
    optionLabel: "Topo — detailed terrain, with Svalbard (Kartverket)",
    sources: { svalbard: SVALBARD_SOURCE, kartverket: kartverketSource("topo", NORWAY) },
  },
  {
    id: "kartverket_raster",
    country: "Norway",
    label: "Norway hiking map",
    optionLabel: "Hiking map — classic printed style (Kartverket)",
    sources: { kartverket: kartverketSource("toporaster", NORWAY) },
  },
  {
    id: "kartverket_sea",
    country: "Norway",
    label: "Norway sea chart",
    optionLabel: "Sea chart — depths & shallows (Kartverket)",
    sources: { kartverket: kartverketSource("sjokartraster", NORWEGIAN_WATERS) },
  },
  {
    id: "finland_topo",
    country: "Finland",
    label: "Finland topo",
    optionLabel: "Topo — detailed terrain (Maanmittauslaitos)",
    sources: { finland: finlandSource("topo") },
    needsServerKey: true,
  },
  {
    id: "finland_light",
    country: "Finland",
    label: "Finland light map",
    optionLabel: "Light map — fewer details (Maanmittauslaitos)",
    sources: { finland: finlandSource("light") },
    needsServerKey: true,
  },
  {
    id: "swisstopo",
    country: "Switzerland",
    label: "Swiss topo",
    optionLabel: "Topo — national map (swisstopo)",
    sources: { swisstopo: swisstopoSource("pixelkarte-farbe") },
  },
  {
    id: "swisstopo_winter",
    country: "Switzerland",
    label: "Swiss winter map",
    optionLabel: "Winter map — snow colours (swisstopo)",
    sources: { swisstopo: swisstopoSource("pixelkarte-farbe-winter") },
  },
];

export function findNationalBasemap(id: string): NationalBasemap | undefined {
  return NATIONAL_BASEMAPS.find((b) => b.id === id);
}
