import type { Grid } from "./types";

const R = 6378137;

export function lonLatToMercator(lon: number, lat: number): [number, number] {
  return [
    (R * lon * Math.PI) / 180,
    R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
  ];
}

export function mercatorToLonLat(x: number, y: number): [number, number] {
  return [
    ((x / R) * 180) / Math.PI,
    ((2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180) / Math.PI,
  ];
}

/** Grid cell containing a point, or null when it lies outside the grid. */
export function cellAt(
  lat: number,
  lon: number,
  grid: Pick<Grid, "bbox" | "width" | "height">,
): { r: number; c: number; i: number } | null {
  const [xmin, ymin, xmax, ymax] = grid.bbox;
  const [x, y] = lonLatToMercator(lon, lat);
  const c = Math.round(((x - xmin) / (xmax - xmin)) * grid.width - 0.5);
  const r = Math.round(((ymax - y) / (ymax - ymin)) * grid.height - 0.5);
  if (!(r >= 0 && c >= 0 && r < grid.height && c < grid.width)) return null;
  return { r, c, i: r * grid.width + c };
}
