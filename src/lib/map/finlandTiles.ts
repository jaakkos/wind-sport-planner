/**
 * Maanmittauslaitos (National Land Survey of Finland) map tiles. Its terms ask us to
 * protect the API key, so browsers get the tiles through our own route, never the key.
 */

const UPSTREAM = "https://avoin-karttakuva.maanmittauslaitos.fi/avoin/wmts/1.0.0";

/** Our layer names → theirs. */
const LAYERS = { topo: "maastokartta", light: "taustakartta" } as const;
export type FinlandLayer = keyof typeof LAYERS;

/** Deepest Web Mercator level of the open service. */
export const FINLAND_MAX_ZOOM = 16;

/** [west, south, east, north] */
export const FINLAND_BOUNDS: [number, number, number, number] = [19, 59.4, 31.7, 70.2];

/** Path template for the map source; our server answers it. */
export function finlandTilePath(layer: FinlandLayer): string {
  return `/api/map/tiles/finland/${layer}/{z}/{x}/{y}`;
}

export function finlandApiKey(): string | null {
  return process.env.MML_API_KEY?.trim() || null;
}

function tileColumn(lng: number, z: number): number {
  return Math.floor(((lng + 180) / 360) * 2 ** z);
}

function tileRow(lat: number, z: number): number {
  const mercator = Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI;
  return Math.floor(((1 - mercator) / 2) * 2 ** z);
}

/** Upstream address of a tile, or null for an unknown layer or a tile outside Finland. */
export function finlandTileUrl(p: {
  layer: string;
  z: string;
  x: string;
  y: string;
}): string | null {
  if (!Object.hasOwn(LAYERS, p.layer)) return null;
  if (![p.z, p.x, p.y].every((n) => /^\d{1,6}$/.test(n))) return null;
  const [z, x, y] = [Number(p.z), Number(p.x), Number(p.y)];
  if (z > FINLAND_MAX_ZOOM) return null;
  const [west, south, east, north] = FINLAND_BOUNDS;
  if (x < tileColumn(west, z) || x > tileColumn(east, z)) return null;
  if (y < tileRow(north, z) || y > tileRow(south, z)) return null;
  return `${UPSTREAM}/${LAYERS[p.layer as FinlandLayer]}/default/WGS84_Pseudo-Mercator/${z}/${y}/${x}.png`;
}
