import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { mercatorToLonLat } from "@/lib/routePlanner/mercator";
import { RoutePlanError, runPlan } from "@/lib/routePlanner/planPipeline";
import { DEFAULT_ROUTE_SETTINGS } from "@/lib/routePlanner/settings";
import type { Grid, LatLon, RouteResult } from "@/lib/routePlanner/types";
import { initSync } from "@/lib/routePlanner/wasm/slakk_core";

/** Runs the committed WebAssembly build on made-up terrain. */

const START = { lat: 69.6, lon: 18.9 };
const VIA = { lat: 69.6035, lon: 18.909 };
const END = { lat: 69.601, lon: 18.918 };

let heightAt: (lat: number, lon: number) => number;

vi.mock("@/lib/routePlanner/terrain", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchTerrain: async ({ width, height, bbox }: Grid) => {
    const [xmin, ymin, xmax, ymax] = bbox;
    const elevations = new Float32Array(width * height);
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const [lon, lat] = mercatorToLonLat(
          xmin + ((c + 0.5) / width) * (xmax - xmin),
          ymax - ((r + 0.5) / height) * (ymax - ymin),
        );
        elevations[r * width + c] = heightAt(lat, lon);
      }
    }
    return { elevations, rgba: new Uint8Array(width * height * 4) };
  },
}));

function nearestM(route: RouteResult, p: LatLon): number {
  return Math.min(
    ...route.path_latlon.map(([lat, lon]) =>
      Math.hypot((lat - p.lat) * 111_320, (lon - p.lon) * 111_320 * Math.cos((p.lat * Math.PI) / 180)),
    ),
  );
}

const settings = { ...DEFAULT_ROUTE_SETTINGS, resolution: 8 };
const gentle = (_lat: number, lon: number) => 200 + (lon - 18.9) * 3000;
/** A cliff between start and end that runs north to south through the whole area. */
const cliff = (lat: number, lon: number) => gentle(lat, lon) + (lon > 18.91 ? 400 : 0);

describe("route search", () => {
  beforeAll(() => {
    initSync({
      module: readFileSync(
        path.resolve(import.meta.dirname, "../../src/lib/routePlanner/wasm/slakk_core_bg.wasm"),
      ),
    });
  });

  it("passes through every point in both passes", async () => {
    heightAt = gentle;
    const progress: string[] = [];
    const { result, landforms, cellM } = await runPlan(
      { points: [START, VIA, END], track: null, settings },
      (text) => progress.push(text),
    );
    for (const p of [START, VIA, END]) expect(nearestM(result, p)).toBeLessThan(15);
    expect(result.elevations_m).toHaveLength(result.path_latlon.length);
    expect(result.aspects_deg).toHaveLength(result.path_latlon.length);
    expect(cellM).toBeCloseTo(8, 0);
    expect(landforms?.classes.length).toBeGreaterThan(0);
    expect(progress.some((t) => t.startsWith("Pass 1"))).toBe(true);
    expect(progress.some((t) => t.startsWith("Pass 2"))).toBe(true);
  });

  it("reports the closed leg instead of crossing a cliff", async () => {
    heightAt = cliff;
    const err = await runPlan({ points: [START, END], track: null, settings }, () => {}).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(RoutePlanError);
    const { failure } = err as RoutePlanError;
    expect(failure.failedLeg).toEqual({ from: 0, to: 1 });
    expect(failure.fixes.length).toBeGreaterThan(0);
  });
});
