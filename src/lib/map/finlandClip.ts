import sharp from "sharp";
import { FINLAND_BORDER } from "@/lib/map/finlandBorder";

const TILE_PX = 256;
/** Kept outside the border, so that an inexact line does not cut into Finland. */
const MARGIN_M = 150;
const EARTH_M = 40_075_017;
/** Finland is far north, where a metre covers more pixels than at the equator. */
const MARGIN_LAT = 65;

type Point = [number, number];

/** Border in Web Mercator, where the world is 1 × 1. */
const RING: Point[] = FINLAND_BORDER.map(([lng, lat]) => [
  (lng + 180) / 360,
  (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2,
]);

function marginPx(z: number): number {
  const metresPerPx = (EARTH_M * Math.cos((MARGIN_LAT * Math.PI) / 180)) / (2 ** z * TILE_PX);
  return Math.max(1, MARGIN_M / metresPerPx);
}

function borderInTile(z: number, x: number, y: number): Point[] {
  const n = 2 ** z;
  return RING.map(([u, v]) => [(u * n - x) * TILE_PX, (v * n - y) * TILE_PX]);
}

/** Whether a tile lies in Finland, outside it, or may hold a piece of the border. */
export function finlandTilePlace(z: number, x: number, y: number): "inside" | "outside" | "border" {
  const ring = borderInTile(z, x, y);
  const low = -marginPx(z);
  const high = TILE_PX - low;
  const mid = TILE_PX / 2;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j]!;
    const [bx, by] = ring[i]!;
    const near =
      Math.max(ax, bx) >= low &&
      Math.min(ax, bx) <= high &&
      Math.max(ay, by) >= low &&
      Math.min(ay, by) <= high;
    if (near) return "border";
    if (ay > mid !== by > mid && mid < ((bx - ax) * (mid - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? "inside" : "outside";
}

/** Makes everything outside Finland see-through; the map service paints it white or grey. */
export async function clipToFinland(
  png: ArrayBuffer,
  z: number,
  x: number,
  y: number,
): Promise<Buffer> {
  const points = borderInTile(z, x, y)
    .map((p) => p.map((n) => n.toFixed(1)).join(","))
    .join(" ");
  const mask = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_PX}" height="${TILE_PX}"><polygon points="${points}" stroke="#000" stroke-width="${(2 * marginPx(z)).toFixed(1)}" stroke-linejoin="round"/></svg>`;
  return sharp(png)
    .ensureAlpha()
    .composite([{ input: Buffer.from(mask), blend: "dest-in" }])
    .png()
    .toBuffer();
}

let emptyTile: Promise<Buffer> | null = null;

export function transparentTile(): Promise<Buffer> {
  emptyTile ??= sharp({
    create: {
      width: TILE_PX,
      height: TILE_PX,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .png()
    .toBuffer();
  return emptyTile;
}
