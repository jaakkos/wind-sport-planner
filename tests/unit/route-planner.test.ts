import { describe, expect, it } from "vitest";

import { aspectAtCell, aspectSector } from "@/lib/routePlanner/aspect";
import {
  explainClosedLeg,
  findBlockedPoints,
  parseFailedLeg,
  type SearchRasters,
} from "@/lib/routePlanner/diagnose";
import { buildGpx, truncateToGoal } from "@/lib/routePlanner/gpx";
import { runoutStrategy, splitClasses } from "@/lib/routePlanner/hazardZones";
import { cellAt, lonLatToMercator, mercatorToLonLat } from "@/lib/routePlanner/mercator";
import { describePlanFailure } from "@/lib/routePlanner/planErrors";
import { buildProfileSeries, gradeAt, indexAtDistance } from "@/lib/routePlanner/profile";
import { dilateMax, slopeDegrees } from "@/lib/routePlanner/rasterPrep";
import { buildBlob, resultFromBlob } from "@/lib/routePlanner/routeBlob";
import {
  deleteSavedRoutes,
  listSavedRoutes,
  MAX_SAVED_ROUTES,
  saveRoute,
  updateSavedRoute,
  withIdentity,
} from "@/lib/routePlanner/savedRoutes";
import { addRoutesSchema } from "@/lib/routePlanner/savedRouteSchema";
import { DEFAULT_ROUTE_SETTINGS, sanitizeSettings } from "@/lib/routePlanner/settings";
import { decodeShare, encodeShare, sharePayloadFromHash } from "@/lib/routePlanner/share";
import { smoothPath } from "@/lib/routePlanner/smooth";
import { planTiles } from "@/lib/routePlanner/terrain";
import type { LatLonPair, RoutePath } from "@/lib/routePlanner/types";

const START = { lat: 69.6, lon: 18.9 };
const END = { lat: 69.61, lon: 18.92 };

function rastersAround(overrides: Partial<SearchRasters> = {}): SearchRasters {
  const [x0, y0] = lonLatToMercator(18.88, 69.595);
  const [x1, y1] = lonLatToMercator(18.94, 69.615);
  const size = 40;
  const n = size * size;
  return {
    grid: { width: size, height: size, gs: 50, bbox: [x0, y0, x1, y1] },
    elevations: new Float32Array(n).fill(300),
    slope: new Float32Array(n).fill(10),
    steep: new Uint8Array(n),
    steepModes: ["ignore", "ignore", "ignore", "ignore", "avoid"],
    runout: new Uint8Array(n),
    runoutModes: ["penalize", "penalize", "avoid"],
    ...overrides,
  };
}

const PATH: RoutePath = {
  path_latlon: [
    [69.6, 18.9],
    [69.605, 18.91],
    [69.61, 18.92],
  ],
  elevations_m: [100, 150, 140],
  aspects_deg: [180, NaN, 190],
  distance_m: 1300,
  cost: 5,
};

describe("route settings", () => {
  it("clamps numbers, rejects unknown keys and bad values", () => {
    expect(
      sanitizeSettings({ maxUp: 0, hazardBuf: "999", steep27: "nope", mystery: 1, corridor: "" }),
    ).toEqual({ maxUp: 1, hazardBuf: 200 });
    expect(sanitizeSettings(null)).toEqual({});
    expect(sanitizeSettings({ constructor: 1, toString: 2 })).toEqual({});
  });
});

describe("hazard zones", () => {
  it("splits classes by mode", () => {
    const split = splitClasses(new Uint8Array([0, 1, 2, 3, 2]), ["avoid", "penalize", "ignore"]);
    expect([...split.avoid]).toEqual([0, 1, 0, 0, 0]);
    expect([...split.cost]).toEqual([0, 0, 2, 0, 2]);
    expect([...split.active]).toEqual([0, 1, 2, 0, 2]);
  });

  it("sends blocked runout through the steep raster only when modes are mixed", () => {
    const zones = (a: "avoid" | "penalize" | "ignore", b: typeof a) => ({
      runoutShort: a,
      runoutMedium: b,
      runoutLong: "ignore" as const,
    });
    expect(runoutStrategy(zones("avoid", "ignore"))).toEqual({
      runout: "avoid",
      mergeAvoidIntoSteep: false,
    });
    expect(runoutStrategy(zones("avoid", "penalize"))).toEqual({
      runout: "penalize",
      mergeAvoidIntoSteep: true,
    });
    expect(runoutStrategy(zones("ignore", "ignore"))).toEqual({
      runout: "penalize",
      mergeAvoidIntoSteep: false,
    });
  });
});

describe("raster preparation", () => {
  it("measures the slope of a plane, edges included", () => {
    // Rises 10 m per 10 m cell eastwards: 45°.
    const z = Float32Array.from({ length: 16 }, (_, i) => (i % 4) * 10);
    for (const v of slopeDegrees(z, 4, 4, 10)) expect(v).toBeCloseTo(45);
  });

  it("spreads the highest class to a square neighbourhood", () => {
    const values = new Uint8Array(25);
    values[12] = 3;
    expect([...dilateMax(values, 5, 5, 1)]).toEqual([
      0, 0, 0, 0, 0,
      0, 3, 3, 3, 0,
      0, 3, 3, 3, 0,
      0, 3, 3, 3, 0,
      0, 0, 0, 0, 0,
    ]);
    // Cells at a row end must not leak into the next row.
    const corner = new Uint8Array(9);
    corner[2] = 1;
    expect([...dilateMax(corner, 3, 3, 1)]).toEqual([0, 1, 1, 0, 1, 1, 0, 0, 0]);
    expect([...dilateMax(values, 5, 5, 0)]).toEqual([...values]);
  });

  it("covers the grid with tiles that meet exactly", () => {
    const grid = { width: 600, height: 300, bbox: [0, 0, 1200, 600] as [number, number, number, number] };
    const tiles = planTiles(grid);
    expect(tiles).toHaveLength(6);
    expect(tiles.reduce((sum, t) => sum + t.width * t.height, 0)).toBe(600 * 300);
    // Row 0 is the northern edge.
    expect(tiles[0]!.bbox).toEqual([0, 88, 512, 600]);
    expect(tiles[5]).toMatchObject({ c0: 512, r0: 256, width: 88, height: 44 });
    expect(tiles[5]!.bbox).toEqual([1024, 0, 1200, 88]);
  });
});

describe("mercator and aspect", () => {
  it("round-trips and finds cells", () => {
    const [lon, lat] = mercatorToLonLat(...lonLatToMercator(18.9, 69.6));
    expect(lon).toBeCloseTo(18.9, 9);
    expect(lat).toBeCloseTo(69.6, 9);
    const { grid } = rastersAround();
    expect(cellAt(69.6139, 18.8816, grid)).toEqual({ r: 2, c: 1, i: 81 });
    expect(cellAt(70, 18.9, grid)).toBeNull();
  });

  it("reports the downhill direction", () => {
    const grid = { width: 3, height: 3, gs: 10 };
    // Higher in the north, so the slope faces south.
    const south = Float32Array.from([20, 20, 20, 10, 10, 10, 0, 0, 0]);
    expect(aspectAtCell(south, grid, 1, 1)).toBeCloseTo(180);
    expect(aspectSector(180)?.label).toBe("S");
    expect(aspectAtCell(new Float32Array(9), grid, 1, 1)).toBeNaN();
    expect(aspectSector(NaN)).toBeNull();
    expect(aspectSector(350)?.label).toBe("N");
  });
});

describe("blocked points and legs", () => {
  it("names each blocked point and why", () => {
    const rasters = rastersAround();
    expect(findBlockedPoints([START, END], [START, END], 600, rasters)).toEqual([]);

    rasters.runout[cellAt(END.lat, END.lon, rasters.grid)!.i] = 3;
    rasters.elevations[cellAt(START.lat, START.lon, rasters.grid)!.i] = NaN;
    const blocked = findBlockedPoints([START, END], [START, END], 600, rasters);
    expect(blocked.map((b) => b.label)).toEqual(["Start", "End"]);
    expect(blocked[0]!.issues[0]).toMatch(/no elevation data/);
    expect(blocked[1]!.issues[0]).toMatch(/long avalanche runout/);
  });

  it("measures the corridor in ground metres", () => {
    // 0.004° of latitude is about 445 m, but about 1280 Mercator metres here.
    const aside = { lat: START.lat + 0.004, lon: START.lon };
    const line = [
      { lat: START.lat, lon: 18.89 },
      { lat: START.lat, lon: 18.93 },
    ];
    expect(findBlockedPoints([aside], line, 600, rastersAround())).toEqual([]);
    expect(findBlockedPoints([aside], line, 400, rastersAround())).toHaveLength(1);
  });

  it("reads the failed leg from the engine message", () => {
    expect(parseFailedLeg("No feasible path to the goal in this grid", 4)).toEqual({
      from: 2,
      to: 3,
    });
    expect(parseFailedLeg("No feasible path to waypoint 1 in this grid", 4)).toEqual({
      from: 0,
      to: 1,
    });
    expect(parseFailedLeg("something else", 4)).toBeNull();
  });

  it("explains a leg closed by steep ground", () => {
    const rasters = rastersAround();
    rasters.slope.fill(50);
    const leg = explainClosedLeg(START, END, 35, rasters);
    expect(leg).toMatchObject({ blockedPct: 100, reasons: [{ id: "ground_slope", pct: 100 }] });

    const failure = describePlanFailure(
      "No feasible path to the goal in this grid/corridor after 12 nodes.",
      {
        settings: DEFAULT_ROUTE_SETTINGS,
        pointCount: 2,
        failedLeg: { from: 0, to: 1 },
        closedLeg: leg,
      },
    );
    expect(failure.title).toBe("No route from Start to End");
    expect(failure.fixes[0]).toMatchObject({ section: "routeSteepness", field: "maxTerrain" });
    const targets = failure.fixes.map((f) => f.field ?? f.label);
    expect(new Set(targets).size).toBe(targets.length);
  });

  it.each([
    ["Terrain download failed: HTTP 500 from hoydedata.no", /could not be loaded/],
    ["Use a local route spanning at most 25 km; split longer routes first.", /too large/],
    ["the destination is masked by a hard constraint", /blocked/],
    ["boom", /Planning failed/],
  ])("describes %s", (message, title) => {
    const failure = describePlanFailure(message, {
      settings: DEFAULT_ROUTE_SETTINGS,
      pointCount: 2,
    });
    expect(failure.title).toMatch(title);
    expect(failure.fixes.length).toBeGreaterThan(0);
  });
});

describe("profile and smoothing", () => {
  it("adds up distance, ascent and descent", () => {
    const s = buildProfileSeries(PATH);
    expect(s.ascentM).toBe(50);
    expect(s.descentM).toBe(10);
    expect(s.totalM).toBeCloseTo(s.dist[2]!);
    expect(s.totalM).toBeGreaterThan(1300);
    expect(s.totalM).toBeLessThan(1400);
    expect(gradeAt(s, 1)).toBeGreaterThan(0);
    expect(gradeAt(s, 2)).toBeLessThan(0);
    expect(indexAtDistance(s, 0)).toBe(0);
    expect(indexAtDistance(s, s.totalM)).toBe(2);
    expect(indexAtDistance(buildProfileSeries({ path_latlon: [], elevations_m: [] }), 5)).toBe(-1);
  });

  it("survives missing elevations", () => {
    const s = buildProfileSeries({ path_latlon: PATH.path_latlon, elevations_m: [100, NaN, 120] });
    expect([s.ascentM, s.descentM, s.zMin, s.zMax]).toEqual([0, 0, 100, 120]);
  });

  it("drops points near the line and keeps the columns aligned", () => {
    const zigzag: LatLonPair[] = [
      [69.6, 18.9],
      [69.6025, 18.90501],
      [69.605, 18.91],
      [69.61, 18.9],
    ];
    const out = smoothPath(
      { path_latlon: zigzag, elevations_m: [1, 2, 3, 4], aspects_deg: [10, 20, 30, 40] },
      8,
    );
    expect(out.path_latlon).toEqual([zigzag[0], zigzag[2], zigzag[3]]);
    expect(out.elevations_m).toEqual([1, 3, 4]);
    expect(out.aspects_deg).toEqual([10, 30, 40]);
    expect(smoothPath(PATH, 0)).toBe(PATH);
  });
});

describe("GPX", () => {
  it("writes elevations and escapes names", () => {
    const gpx = buildGpx(PATH, { name: "A & <B>" });
    expect(gpx).toContain("<name>A &amp; &lt;B&gt;</name>");
    expect(gpx).toContain('<trkpt lat="69.6000000" lon="18.9000000"><ele>100.0</ele></trkpt>');
    expect(gpx).toContain("UNVERIFIED");
  });

  it("cuts a track at the highest point", () => {
    const track = [10, 30, 20].map((ele, i) => ({ lat: 69 + i, lon: 18, ele }));
    expect(truncateToGoal(track, "highest")).toHaveLength(2);
    expect(truncateToGoal(track, "last")).toHaveLength(3);
    expect(() => truncateToGoal([...track].slice(1), "highest")).toThrow(/start/);
    expect(() => truncateToGoal(track.map((p) => ({ ...p, ele: NaN })), "highest")).toThrow(
      /no elevations/,
    );
  });
});

describe("share links", () => {
  const blob = buildBlob([START, END], { ...DEFAULT_ROUTE_SETTINGS, maxUp: 18, smoothM: 0 }, {
    label: "Route 1",
    path: PATH,
  });

  it("round-trips points, settings and the line", async () => {
    const payload = await encodeShare(blob);
    expect(sharePayloadFromHash(`#s=${payload}`)).toBe(payload);
    const back = await decodeShare(payload);
    expect(back).toEqual(blob);
    expect(back.set.maxUp).toBe(18);
    const result = resultFromBlob(back)!;
    expect(result.path_latlon).toEqual(PATH.path_latlon);
    expect(result.restored).toBe(true);
    expect(result.aspects_deg![1]).toBeNaN();
  });

  it("opens an uncompressed Slakk link with extra keys and no route", async () => {
    const json = JSON.stringify({
      v: 1,
      pts: [
        [69.6, 18.9],
        [69.61, 18.92],
      ],
      set: { place: "Bardufoss", corridor: 900 },
      fail: { title: "No route" },
    });
    const back = await decodeShare(`u${Buffer.from(json).toString("base64url")}`);
    expect(back).toEqual({
      pts: [
        [69.6, 18.9],
        [69.61, 18.92],
      ],
      set: { corridor: 900 },
      route: null,
    });
    expect(resultFromBlob(back)).toBeNull();
  });

  it("rejects damaged links", async () => {
    await expect(decodeShare("gAAAA")).rejects.toThrow(/damaged/);
    await expect(
      decodeShare(`u${Buffer.from('{"pts":[[999,0],[1,1]]}').toString("base64url")}`),
    ).rejects.toThrow(/no route/);
    expect(sharePayloadFromHash("#routes")).toBeNull();
  });
});

describe("saved routes", () => {
  function memoryStorage() {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    };
  }
  const entry = {
    ...buildBlob([START, END], DEFAULT_ROUTE_SETTINGS, null),
    name: "Ridge",
    distanceM: null,
    ascentM: null,
  };

  it("saves, lists and deletes", () => {
    const storage = memoryStorage();
    const [saved] = saveRoute(withIdentity(entry), storage);
    expect(saved).toMatchObject({ name: "Ridge", route: null });
    expect(listSavedRoutes(storage)).toHaveLength(1);
    expect(deleteSavedRoutes([saved!.id], storage)).toEqual([]);
  });

  it("replaces a route and refuses one that is gone", () => {
    const storage = memoryStorage();
    const [first] = saveRoute(withIdentity(entry), storage);
    saveRoute({ ...withIdentity(entry), name: "Other" }, storage);
    const later = { ...first!, name: "Renamed", savedAt: "2999-01-01T00:00:00.000Z" };
    expect(updateSavedRoute(later, storage).map((r) => r.name)).toEqual(["Renamed", "Other"]);
    expect(() => updateSavedRoute({ ...later, id: "gone" }, storage)).toThrow(/deleted/);
  });

  it("refuses a new route when full instead of dropping an old one", () => {
    const storage = memoryStorage();
    for (let i = 0; i < MAX_SAVED_ROUTES; i++) saveRoute(withIdentity(entry), storage);
    expect(() => saveRoute(withIdentity(entry), storage)).toThrow(/Delete one first/);
    expect(listSavedRoutes(storage)).toHaveLength(MAX_SAVED_ROUTES);
  });

  it("validates routes sent to the account", () => {
    const valid = { ...entry, id: "a", savedAt: "2026-01-02T03:04:05.000Z", distanceM: 12.6 };
    const parse = (patch: object) => addRoutesSchema.safeParse({ routes: [{ ...valid, ...patch }] });
    expect(parse({ userId: "other" }).data?.routes[0]).toEqual({ ...valid, distanceM: 13 });
    expect(parse({ savedAt: "soon" }).data?.routes[0]?.savedAt).toMatch(/^\d{4}-/);
    for (const bad of [{ id: "" }, { id: "x".repeat(65) }, { name: " " }, { pts: [[69, 18]] }]) {
      expect(parse(bad).success).toBe(false);
    }
    const long = Array.from({ length: 20_001 }, () => [69, 18]);
    expect(parse({ route: { label: "x", path: long, elev: [] } }).success).toBe(false);
  });

  it("ignores corrupt storage", () => {
    const storage = memoryStorage();
    storage.setItem("fjelllift.route.saved", "{nope");
    expect(listSavedRoutes(storage)).toEqual([]);
  });
});
