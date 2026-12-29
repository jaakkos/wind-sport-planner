import type { LatLonPair, RoutePath } from "./types";

/** Elevation profile maths; the SVG lives in RouteProfilePanel. */

const ROUTE_COLORS = ["#c44300", "#7b3fa0", "#2b59c3", "#2e7d32", "#8d6e00"] as const;

const M_PER_DEG_LAT = 111320;

export function routeLabel(index: number): string {
  return index === 0 ? "Route 1" : `Alt ${index + 1}`;
}

export function routeColor(index: number): string {
  return ROUTE_COLORS[index % ROUTE_COLORS.length]!;
}

export function metresBetween(a: LatLonPair, b: LatLonPair): number {
  const mx = M_PER_DEG_LAT * Math.cos((((a[0] + b[0]) / 2) * Math.PI) / 180);
  return Math.hypot((b[0] - a[0]) * M_PER_DEG_LAT, (b[1] - a[1]) * mx);
}

export type ProfileSeries = {
  /** Cumulative metres per vertex. */
  dist: number[];
  z: number[];
  aspect: number[];
  path: LatLonPair[];
  totalM: number;
  ascentM: number;
  descentM: number;
  zMin: number;
  zMax: number;
};

export function buildProfileSeries(
  route: Pick<RoutePath, "path_latlon" | "elevations_m" | "aspects_deg">,
): ProfileSeries {
  const path = route.path_latlon;
  const dist: number[] = [];
  let totalM = 0;
  path.forEach((p, i) => {
    if (i > 0) totalM += metresBetween(path[i - 1]!, p);
    dist.push(totalM);
  });
  const z = path.map((_, i) => route.elevations_m[i] ?? NaN);
  let ascentM = 0;
  let descentM = 0;
  let zMin = Infinity;
  let zMax = -Infinity;
  z.forEach((v, i) => {
    if (!Number.isFinite(v)) return;
    zMin = Math.min(zMin, v);
    zMax = Math.max(zMax, v);
    const d = i > 0 ? v - z[i - 1]! : NaN;
    if (d > 0) ascentM += d;
    else if (d < 0) descentM -= d;
  });
  return {
    dist,
    z,
    aspect: path.map((_, i) => route.aspects_deg?.[i] ?? NaN),
    path,
    totalM,
    ascentM,
    descentM,
    zMin: Number.isFinite(zMin) ? zMin : 0,
    zMax: Number.isFinite(zMax) ? zMax : 0,
  };
}

/** Grade in degrees of the segment ending at vertex `i`. */
export function gradeAt(series: ProfileSeries, i: number): number {
  if (i < 1) return 0;
  const dd = series.dist[i]! - series.dist[i - 1]!;
  const dz = series.z[i]! - series.z[i - 1]!;
  if (!(dd > 1e-6) || !Number.isFinite(dz)) return 0;
  return (Math.atan2(dz, dd) * 180) / Math.PI;
}

export function gradeColor(grade: number, maxUphillDeg: number): string {
  if (grade > maxUphillDeg) return "#c44300";
  if (grade > maxUphillDeg * 0.75) return "#c47a00";
  if (grade < -1) return "#2b59c3";
  return "#2e7d32";
}

/** Index of the vertex nearest to `d` metres along the route, or -1 when empty. */
export function indexAtDistance(series: ProfileSeries, d: number): number {
  const { dist } = series;
  let lo = 0;
  let hi = dist.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (dist[mid]! <= d) lo = mid;
    else hi = mid;
  }
  if (hi < 0) return -1;
  return d - dist[lo]! < dist[hi]! - d ? lo : hi;
}
