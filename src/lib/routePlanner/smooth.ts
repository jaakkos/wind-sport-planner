import type { LatLonPair } from "./types";

/** Display and export smoothing. Never changes the search. */

const M_PER_DEG_LAT = 111320;

/** Ramer–Douglas–Peucker: indices of the vertices to keep. */
function keptIndices(pts: readonly LatLonPair[], toleranceM: number): number[] {
  const n = pts.length;
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  for (let seg = stack.pop(); seg; seg = stack.pop()) {
    const [i0, i1] = seg;
    let maxD2 = -1;
    let maxI = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const d2 = squaredDistanceToSegment(pts[i]!, pts[i0]!, pts[i1]!);
      if (d2 > maxD2) {
        maxD2 = d2;
        maxI = i;
      }
    }
    if (maxI >= 0 && maxD2 > toleranceM * toleranceM) {
      keep[maxI] = 1;
      stack.push([i0, maxI], [maxI, i1]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(i);
  return out;
}

function squaredDistanceToSegment(p: LatLonPair, a: LatLonPair, b: LatLonPair): number {
  const mx = M_PER_DEG_LAT * Math.cos((((a[0] + b[0]) / 2) * Math.PI) / 180);
  const abx = (b[1] - a[1]) * mx;
  const aby = (b[0] - a[0]) * M_PER_DEG_LAT;
  const apx = (p[1] - a[1]) * mx;
  const apy = (p[0] - a[0]) * M_PER_DEG_LAT;
  const ab2 = abx * abx + aby * aby;
  if (ab2 < 1e-12) return apx * apx + apy * apy;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / ab2));
  return (apx - t * abx) ** 2 + (apy - t * aby) ** 2;
}

type PathArrays = {
  path_latlon: LatLonPair[];
  elevations_m: number[];
  aspects_deg?: number[];
};

/** Drop vertices closer than `toleranceM` to the simplified line. 0 = unchanged. */
export function smoothPath<T extends PathArrays>(path: T, toleranceM: number): T {
  if (path.path_latlon.length < 3 || !(toleranceM > 0)) return path;
  const idx = keptIndices(path.path_latlon, toleranceM);
  const pick = <V,>(values: V[]) => (values.length ? idx.map((i) => values[i]!) : []);
  return {
    ...path,
    path_latlon: pick(path.path_latlon),
    elevations_m: pick(path.elevations_m),
    ...(path.aspects_deg ? { aspects_deg: pick(path.aspects_deg) } : {}),
  };
}
