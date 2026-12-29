import { RUNOUT_ZONES, STEEP_BANDS, type ZoneMode } from "./hazardZones";
import { cellAt, lonLatToMercator } from "./mercator";
import type { Grid, LatLon } from "./types";

/** Explains which hard limits block a point or the space between two points. */

/** The rasters one search ran on. */
export type SearchRasters = {
  grid: Grid;
  elevations: Float32Array;
  slope: Float32Array;
  /** Steep classes after the cushion, ignored bands removed. */
  steep: Uint8Array;
  steepModes: readonly ZoneMode[];
  /** Runout classes after the cushion, ignored zones removed. */
  runout: Uint8Array;
  runoutModes: readonly ZoneMode[];
};

export type BlockedPoint = { index: number; label: string; issues: string[] };

export function pointLabel(index: number, count: number): string {
  if (index === 0) return "Start";
  if (index === count - 1) return "End";
  return `Via ${index}`;
}

function validElevation(z: number): boolean {
  return Number.isFinite(z) && z >= -100 && z <= 3000;
}

function blockedClass(classes: Uint8Array, modes: readonly ZoneMode[], i: number): number {
  const c = classes[i]!;
  return c > 0 && modes[c - 1] === "avoid" ? c : 0;
}

function distanceToLineM(p: LatLon, line: readonly LatLon[]): number {
  const [x, y] = lonLatToMercator(p.lon, p.lat);
  // Mercator stretches distances by 1/cos(latitude).
  const scale = Math.cos((p.lat * Math.PI) / 180);
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = lonLatToMercator(line[i - 1]!.lon, line[i - 1]!.lat);
    const [bx, by] = lonLatToMercator(line[i]!.lon, line[i]!.lat);
    const ab2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t =
      ab2 < 1e-12
        ? 0
        : Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ab2));
    best = Math.min(best, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return best * scale;
}

/** Points the search cannot start from, pass or reach. */
export function findBlockedPoints(
  points: readonly LatLon[],
  corridorLine: readonly LatLon[],
  corridorM: number,
  rasters: SearchRasters,
): BlockedPoint[] {
  const blocked: BlockedPoint[] = [];
  points.forEach((p, index) => {
    const issues: string[] = [];
    const cell = cellAt(p.lat, p.lon, rasters.grid);
    if (!cell) {
      issues.push("outside the terrain grid");
    } else {
      if (!validElevation(rasters.elevations[cell.i]!)) {
        issues.push("no elevation data here (Norway only)");
      }
      const steep = blockedClass(rasters.steep, rasters.steepModes, cell.i);
      if (steep) issues.push(`on NVE steep ${STEEP_BANDS[steep - 1]!.label}, which is set to Block`);
      const runout = blockedClass(rasters.runout, rasters.runoutModes, cell.i);
      if (runout) {
        const name = RUNOUT_ZONES[runout - 1]!.label.toLowerCase();
        issues.push(`in ${name} avalanche runout, which is set to Block`);
      }
      const d = distanceToLineM(p, corridorLine);
      if (d > corridorM) {
        issues.push(`${Math.round(d)} m from the reference line, outside the ${corridorM} m corridor`);
      }
    }
    if (issues.length) blocked.push({ index, label: pointLabel(index, points.length), issues });
  });
  return blocked;
}

export type FailedLeg = { from: number; to: number };

/** Read "No feasible path to waypoint N / the goal" from the engine. */
export function parseFailedLeg(message: string, pointCount: number): FailedLeg | null {
  if (/to the goal/i.test(message)) return { from: pointCount - 2, to: pointCount - 1 };
  const via = /to waypoint\s+(\d+)/i.exec(message);
  if (!via) return null;
  const to = Number(via[1]);
  return to >= 1 && to < pointCount ? { from: to - 1, to } : null;
}

export type LegReasonId = "nve_steep" | "ground_slope" | "runout" | "nodata" | "outside";
export type LegReason = { id: LegReasonId; label: string; pct: number };

const LEG_SAMPLES = 80;

/** Sample the straight line of a failed leg and tally what blocks it, largest first. */
export function explainClosedLeg(
  from: LatLon,
  to: LatLon,
  maxTerrainDeg: number,
  rasters: SearchRasters,
): { blockedPct: number; reasons: LegReason[] } {
  const counts: Record<LegReasonId, number> = {
    nve_steep: 0,
    ground_slope: 0,
    runout: 0,
    nodata: 0,
    outside: 0,
  };
  const total = LEG_SAMPLES + 1;
  let blocked = 0;
  for (let i = 0; i < total; i++) {
    const t = i / LEG_SAMPLES;
    const hits: LegReasonId[] = [];
    const cell = cellAt(
      from.lat + (to.lat - from.lat) * t,
      from.lon + (to.lon - from.lon) * t,
      rasters.grid,
    );
    if (!cell) hits.push("outside");
    else if (!validElevation(rasters.elevations[cell.i]!)) hits.push("nodata");
    else {
      if (blockedClass(rasters.steep, rasters.steepModes, cell.i)) hits.push("nve_steep");
      if (rasters.slope[cell.i]! > maxTerrainDeg) hits.push("ground_slope");
      if (blockedClass(rasters.runout, rasters.runoutModes, cell.i)) hits.push("runout");
    }
    for (const id of hits) counts[id] += 1;
    if (hits.length) blocked += 1;
  }
  const labels: Record<LegReasonId, string> = {
    nve_steep: "NVE steep bands set to Block",
    ground_slope: `Ground steeper than ${maxTerrainDeg}°`,
    runout: "Avalanche runout set to Block",
    nodata: "No elevation data",
    outside: "Outside the terrain grid",
  };
  const pct = (n: number) => Math.round((100 * n) / total);
  return {
    blockedPct: pct(blocked),
    reasons: (Object.keys(counts) as LegReasonId[])
      .filter((id) => counts[id] > 0)
      .sort((a, b) => counts[b] - counts[a])
      .map((id) => ({ id, label: labels[id], pct: pct(counts[id]) })),
  };
}
