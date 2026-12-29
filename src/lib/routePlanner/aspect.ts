import { cellAt } from "./mercator";
import type { Grid, LatLonPair } from "./types";

/** Terrain aspect: the direction a slope faces, degrees clockwise from north. */

/** Rise over run below this counts as flat. */
const FLAT_GRADIENT = 1e-4;

const SECTORS = [
  { label: "N", color: "#4a6fa5" },
  { label: "NE", color: "#6b8cae" },
  { label: "E", color: "#c4a35a" },
  { label: "SE", color: "#d4893b" },
  { label: "S", color: "#c44300" },
  { label: "SW", color: "#a85a6a" },
  { label: "W", color: "#7a6a9a" },
  { label: "NW", color: "#5a6f8a" },
] as const;

export const ASPECT_SECTORS: ReadonlyArray<{ label: string; color: string }> = SECTORS;

export function aspectSector(deg: number): { label: string; color: string } | null {
  if (!Number.isFinite(deg)) return null;
  const normalized = ((deg % 360) + 360) % 360;
  return SECTORS[Math.round(normalized / 45) % 8]!;
}

/** NaN on flat, invalid and border cells. */
export function aspectAtCell(
  elevations: Float32Array,
  grid: Pick<Grid, "width" | "height" | "gs">,
  r: number,
  c: number,
): number {
  const { width, height, gs } = grid;
  if (r < 1 || c < 1 || r >= height - 1 || c >= width - 1) return NaN;
  const at = (rr: number, cc: number) => elevations[rr * width + cc]!;
  const north = (at(r - 1, c) - at(r + 1, c)) / (2 * gs);
  const east = (at(r, c + 1) - at(r, c - 1)) / (2 * gs);
  if (!(Math.hypot(north, east) > FLAT_GRADIENT)) return NaN;
  const deg = (Math.atan2(-east, -north) * 180) / Math.PI;
  return deg < 0 ? deg + 360 : deg;
}

export function aspectsAlongPath(
  path: readonly LatLonPair[],
  elevations: Float32Array,
  grid: Grid,
): number[] {
  return path.map(([lat, lon]) => {
    const cell = cellAt(lat, lon, grid);
    return cell ? aspectAtCell(elevations, grid, cell.r, cell.c) : NaN;
  });
}
