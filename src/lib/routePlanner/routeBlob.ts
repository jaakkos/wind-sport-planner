import { metresBetween } from "./profile";
import { sanitizeSettings, type RouteSettings } from "./settings";
import { smoothPath } from "./smooth";
import { ROUTE_DISCLAIMER, type LatLon, type LatLonPair, type RoutePath, type RouteResult } from "./types";

/**
 * Compact form of a plan, shared by share links and saved routes: points,
 * settings and, when there is one, the chosen line. Field names match Slakk's
 * share format (version 1).
 */
export type RouteBlob = {
  pts: LatLonPair[];
  set: Partial<RouteSettings>;
  route: {
    label: string;
    path: LatLonPair[];
    elev: (number | null)[];
    asp?: (number | null)[];
  } | null;
};

function round(value: unknown, factor: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * factor) / factor : null;
}

function sanitizePairs(raw: unknown): LatLonPair[] {
  if (!Array.isArray(raw)) return [];
  const out: LatLonPair[] = [];
  for (const p of raw) {
    if (!Array.isArray(p)) continue;
    const lat = round(p[0], 1e6);
    const lon = round(p[1], 1e6);
    if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    out.push([lat, lon]);
  }
  return out;
}

function sanitizeRoute(raw: unknown): RouteBlob["route"] {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { label?: unknown; path?: unknown; elev?: unknown; asp?: unknown };
  const path = sanitizePairs(r.path);
  if (path.length < 2) return null;
  const column = (values: unknown, factor: number) =>
    path.map((_, i) => round(Array.isArray(values) ? values[i] : null, factor));
  const asp = column(r.asp, 1);
  return {
    label: typeof r.label === "string" && r.label.trim() ? r.label.trim().slice(0, 40) : "Route 1",
    path,
    elev: column(r.elev, 10),
    ...(asp.some((a) => a !== null) ? { asp } : {}),
  };
}

/** Validate a blob from a link or storage. Null when it has fewer than two points. */
export function sanitizeBlob(raw: unknown): RouteBlob | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as { pts?: unknown; set?: unknown; route?: unknown };
  const pts = sanitizePairs(b.pts);
  if (pts.length < 2) return null;
  return { pts, set: sanitizeSettings(b.set), route: sanitizeRoute(b.route) };
}

export function buildBlob(
  points: readonly LatLon[],
  settings: RouteSettings,
  route: { label: string; path: RoutePath } | null,
  smoothM = settings.smoothM,
): RouteBlob {
  const line = route ? smoothPath(route.path, smoothM) : null;
  const blob = sanitizeBlob({
    pts: points.map((p) => [p.lat, p.lon]),
    set: settings,
    route: route &&
      line && {
        label: route.label,
        path: line.path_latlon,
        elev: line.elevations_m,
        asp: line.aspects_deg,
      },
  });
  if (!blob) throw new Error("Add a start and an end first.");
  return blob;
}

/** Rebuild a drawable result from stored geometry. */
export function resultFromBlob(blob: RouteBlob): RouteResult | null {
  if (!blob.route) return null;
  const { path, elev, asp } = blob.route;
  return {
    path_latlon: path,
    elevations_m: elev.map((z) => z ?? NaN),
    ...(asp ? { aspects_deg: asp.map((a) => a ?? NaN) } : {}),
    distance_m: path.reduce((sum, p, i) => (i ? sum + metresBetween(path[i - 1]!, p) : 0), 0),
    cost: 0,
    max_sampled_uphill_deg: 0,
    preserved_m: 0,
    waypoints: blob.pts.length - 2,
    alternatives: [],
    disclaimer: ROUTE_DISCLAIMER,
    restored: true,
  };
}
