import type { LatLon, RoutePath } from "./types";
import { ROUTE_DISCLAIMER } from "./types";

export type TrackPoint = LatLon & { ele: number };

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function buildGpx(
  route: Pick<RoutePath, "path_latlon" | "elevations_m">,
  { name, note }: { name: string; note?: string },
): string {
  const desc = note ? `${ROUTE_DISCLAIMER} ${note}` : ROUTE_DISCLAIMER;
  const points = route.path_latlon.map(([lat, lon], i) => {
    const z = route.elevations_m[i];
    const ele = Number.isFinite(z) ? `<ele>${z!.toFixed(1)}</ele>` : "";
    return `      <trkpt lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}">${ele}</trkpt>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Fjell Lift" xmlns="http://www.topografix.com/GPX/1/1">',
    "  <metadata>",
    `    <name>${escapeXml(name)}</name>`,
    `    <desc>${escapeXml(desc)}</desc>`,
    "  </metadata>",
    "  <trk>",
    `    <name>${escapeXml(name)}</name>`,
    "    <type>hiking</type>",
    "    <trkseg>",
    ...points,
    "    </trkseg>",
    "  </trk>",
    "</gpx>",
  ].join("\n");
}

export function downloadGpx(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/gpx+xml" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Read a track, else a route, else waypoints. Browser only (DOMParser). */
export function parseGpx(text: string): TrackPoint[] {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("This file is not valid GPX.");
  if (doc.querySelectorAll("trkseg").length > 1) {
    throw new Error("This GPX has several track segments. Export one continuous ascent.");
  }
  for (const selector of ["trkpt", "rtept", "wpt"]) {
    const nodes = [...doc.querySelectorAll(selector)];
    if (nodes.length >= 2) return nodes.map(readPoint);
  }
  throw new Error("This GPX needs a track, a route or at least two waypoints.");
}

function readPoint(el: Element): TrackPoint {
  const lat = Number(el.getAttribute("lat") ?? NaN);
  const lon = Number(el.getAttribute("lon") ?? NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error("A GPX point has no position.");
  }
  const ele = el.querySelector("ele")?.textContent;
  return { lat, lon, ele: ele ? Number(ele) : NaN };
}

/** Cut the track at its highest point, or keep it all for "last". */
export function truncateToGoal(track: TrackPoint[], goal: "highest" | "last"): TrackPoint[] {
  if (goal === "last") return track;
  let best = -1;
  track.forEach((p, i) => {
    if (Number.isFinite(p.ele) && (best < 0 || p.ele > track[best]!.ele)) best = i;
  });
  if (best < 0) {
    throw new Error("This GPX has no elevations, so set “GPX end” to last point.");
  }
  if (best === 0) {
    throw new Error("The highest point is the start, so set “GPX end” to last point.");
  }
  return track.slice(0, best + 1);
}
