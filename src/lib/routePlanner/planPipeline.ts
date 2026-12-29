import { aspectsAlongPath } from "./aspect";
import {
  explainClosedLeg,
  findBlockedPoints,
  parseFailedLeg,
  type SearchRasters,
} from "./diagnose";
import {
  runoutModesList,
  runoutStrategy,
  splitClasses,
  STEEP_FORCE_HARD,
  steepModesList,
} from "./hazardZones";
import { describePlanFailure, type PlanFailure } from "./planErrors";
import { dilateMax, slopeDegrees } from "./rasterPrep";
import type { RouteSettings } from "./settings";
import { fetchTerrain, MAX_GRID_CELLS, MAX_GRID_SIDE } from "./terrain";
import type { TerrainRasters } from "./terrainCache";
import type { Grid, LatLon, RoutePath, RouteResult } from "./types";
import { decode_hazards, grid_meta, landform_classes, plan } from "./wasm/slakk_core";

/** The search itself: size a grid, load terrain, apply the limits, run A*. */

export type PlanRequest = {
  /** Start, vias and end. */
  points: LatLon[];
  /** Uploaded track to stay near. Null = straight lines between the points. */
  track: LatLon[] | null;
  settings: RouteSettings;
};

export type Landforms = {
  /** Per cell: -1 unknown, 0 other, 1 ridge, 2 gully. */
  classes: Int8Array;
  grid: Grid;
};

export type PlanOutcome = {
  result: RouteResult;
  landforms: Landforms | null;
  /** Cell size of the final search. Larger than asked for on long routes. */
  cellM: number;
};

export class RoutePlanError extends Error {
  constructor(readonly failure: PlanFailure) {
    super(failure.summary);
    this.name = "RoutePlanError";
  }
}

/** The scout pass of a two-pass search. */
const COARSE_CELL_M = 10;
const REFINE_CORRIDOR_M = 400;

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

function flatten(points: readonly LatLon[]): Float64Array {
  return Float64Array.from(points.flatMap((p) => [p.lat, p.lon]));
}

/** Grid around the reference line, with larger cells when the asked-for size will not fit. */
function sizeGrid(
  line: readonly LatLon[],
  cellM: number,
  corridorM: number,
): { grid: Grid; mercatorCell: number } {
  const flat = flatten(line);
  for (let cell = cellM; ; cell = Math.ceil(cell * 1.2)) {
    try {
      const meta = grid_meta(flat, cell, corridorM);
      const { width, height, groundResolution: gs, resolution: mercatorCell } = meta;
      const bbox = Array.from(meta.bbox) as Grid["bbox"];
      meta.free();
      const fits =
        Math.max(width, height) <= MAX_GRID_SIDE && width * height <= MAX_GRID_CELLS;
      if (fits) return { grid: { width, height, gs, bbox }, mercatorCell };
    } catch (err) {
      // Only an oversized grid is worth retrying with larger cells.
      if (!/grid is too large/i.test(messageOf(err))) throw new Error(messageOf(err));
    }
  }
}

function prepareRasters(terrain: TerrainRasters, grid: Grid, s: RouteSettings) {
  const { width, height, gs } = grid;
  const n = width * height;
  const classes = decode_hazards(terrain.rgba, width, height) as Uint8Array;
  const cushion = Math.ceil(s.hazardBuf / gs);
  const grow = (values: Uint8Array) => dilateMax(values, width, height, cushion);

  const steepModes = steepModesList(s);
  const runoutModes = runoutModesList(s);
  const steep = grow(splitClasses(classes.subarray(0, n), steepModes).active);
  const runoutSplit = splitClasses(classes.subarray(n), runoutModes);
  const runout = grow(runoutSplit.active);

  const strategy = runoutStrategy(s);
  const steepForEngine = steep.slice();
  if (strategy.mergeAvoidIntoSteep) {
    grow(runoutSplit.avoid).forEach((on, i) => {
      if (on) steepForEngine[i] = STEEP_FORCE_HARD;
    });
  }
  const rasters: SearchRasters = {
    grid,
    elevations: terrain.elevations,
    slope: slopeDegrees(terrain.elevations, width, height, gs),
    steep,
    steepModes,
    runout,
    runoutModes,
  };
  return {
    rasters,
    steepForEngine,
    runoutForEngine: strategy.runout === "avoid" ? runout : grow(runoutSplit.cost),
    runoutMode: strategy.runout,
  };
}

/** Option names and fixed weights are the engine's; see crates/slakk-core/src/plan.rs. */
function engineOptions(s: RouteSettings, corridorM: number, runout: "avoid" | "penalize") {
  return {
    corridor_m: corridorM,
    runout,
    steep_modes: steepModesList(s),
    steep_costs: [4, 8, 12, 16, 24],
    // Cushions are already in the rasters.
    pre_dilated: true,
    steep_buffer_m: 0,
    runout_buffer_m: 0,
    max_uphill_deg: s.maxUp,
    max_downhill_deg: s.maxDown,
    max_terrain_deg: s.maxTerrain,
    runout_cost_short: 4,
    runout_cost: 12,
    runout_cost_long: 24,
    turn_cost_m: 0,
    descent_cost: s.descentCost,
    angle_window_m: 50,
    pitch_deg: s.pitchDeg,
    pitch_window_m: 15,
    pitch_cost: 4,
    pitch_terrain_deg: Math.max(45, s.maxTerrain),
    landforms: s.landforms,
    gully_cost: 3,
    ridge_cost: 0.5,
    roughness_cost: s.roughnessCost,
    roughness_radius_m: 15,
    roughness_threshold_m: 0.45,
    alternatives: s.alternatives,
    keep_first_m: s.keepFirst,
  };
}

type Pass = {
  points: LatLon[];
  /** Line the corridor follows. */
  line: LatLon[];
  corridorM: number;
  cellM: number;
  settings: RouteSettings;
  label: string;
};

async function runPass(pass: Pass, onProgress: (text: string) => void): Promise<PlanOutcome> {
  const { points, line, corridorM, settings, label } = pass;
  const { grid, mercatorCell } = sizeGrid(line, pass.cellM, corridorM);
  const { width, height, gs, bbox } = grid;
  const terrain = await fetchTerrain(grid, (text) => onProgress(`${label}: ${text}`));

  onProgress(`${label}: applying limits`);
  const prep = prepareRasters(terrain, grid, settings);
  const blockedPoints = findBlockedPoints(points, line, corridorM, prep.rasters);
  if (blockedPoints.length) {
    const message = blockedPoints.map((b) => `${b.label}: ${b.issues.join("; ")}`).join(". ");
    throw new RoutePlanError(
      describePlanFailure(message, { settings, pointCount: points.length, blockedPoints }),
    );
  }

  onProgress(`${label}: searching`);
  let result: RouteResult;
  try {
    result = plan(
      width,
      height,
      mercatorCell,
      gs,
      ...bbox,
      terrain.elevations,
      prep.steepForEngine,
      prep.runoutForEngine,
      prep.rasters.slope,
      flatten(points),
      flatten(line),
      JSON.stringify(engineOptions(settings, corridorM, prep.runoutMode)),
    ) as RouteResult;
  } catch (err) {
    const message = messageOf(err);
    const failedLeg = parseFailedLeg(message, points.length);
    const closedLeg =
      failedLeg &&
      explainClosedLeg(
        points[failedLeg.from]!,
        points[failedLeg.to]!,
        settings.maxTerrain,
        prep.rasters,
      );
    throw new RoutePlanError(
      describePlanFailure(message, {
        settings,
        pointCount: points.length,
        failedLeg,
        closedLeg,
      }),
    );
  }

  const withAspects = <T extends RoutePath>(path: T): T => ({
    ...path,
    aspects_deg: aspectsAlongPath(path.path_latlon, terrain.elevations, grid),
  });
  return {
    result: { ...withAspects(result), alternatives: result.alternatives.map(withAspects) },
    landforms:
      settings.landforms === "on"
        ? {
            classes: landform_classes(width, height, gs, terrain.elevations) as Int8Array,
            grid,
          }
        : null,
    cellM: gs,
  };
}

export async function runPlan(
  { points, track, settings }: PlanRequest,
  onProgress: (text: string) => void,
): Promise<PlanOutcome> {
  const line = track ?? points;
  const base = { points, line, corridorM: settings.corridor, settings };
  try {
    if (settings.hierarchical === "off" || settings.resolution >= COARSE_CELL_M) {
      const pass = { ...base, cellM: settings.resolution, label: "Search" };
      return await runPass(pass, onProgress);
    }
    // 10 m cells need some kick-turn allowance even when the final pass has none.
    const pitchDeg =
      settings.pitchDeg > 0
        ? settings.pitchDeg
        : Math.min(40, Math.max(30, settings.maxUp + 10));
    const coarse = await runPass(
      {
        ...base,
        cellM: COARSE_CELL_M,
        settings: { ...settings, pitchDeg, alternatives: 1 },
        label: "Pass 1 of 2",
      },
      onProgress,
    );
    return await runPass(
      {
        ...base,
        line: coarse.result.path_latlon.map(([lat, lon]) => ({ lat, lon })),
        corridorM: Math.min(settings.corridor, REFINE_CORRIDOR_M),
        cellM: settings.resolution,
        label: "Pass 2 of 2",
      },
      onProgress,
    );
  } catch (err) {
    if (err instanceof RoutePlanError) throw err;
    throw new RoutePlanError(
      describePlanFailure(messageOf(err), { settings, pointCount: points.length }),
    );
  }
}
