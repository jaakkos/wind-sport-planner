import type { SteepModes, RunoutModes, ZoneMode } from "./hazardZones";

/**
 * Route planner settings. Keys match Slakk's, so its share links restore here
 * unchanged.
 */
export type RouteSettings = SteepModes &
  RunoutModes & {
    gpxGoal: "highest" | "last";
    /** Metres of an uploaded track to keep exactly. */
    keepFirst: number;
    corridor: number;
    resolution: number;
    hierarchical: OnOff;
    alternatives: number;
    maxUp: number;
    maxTerrain: number;
    maxDown: number;
    pitchDeg: number;
    descentCost: number;
    hazardBuf: number;
    landforms: OnOff;
    roughnessCost: number;
    /** Display and GPX only; never affects the search. */
    smoothM: number;
  };

type OnOff = "on" | "off";

type NumberSpec = { type: "number"; min: number; max: number };
type EnumSpec = { type: "enum"; values: readonly string[] };

export type NumericRouteSetting = {
  [K in keyof RouteSettings]: RouteSettings[K] extends number ? K : never;
}[keyof RouteSettings];

const ZONE_MODES: readonly ZoneMode[] = ["avoid", "penalize", "ignore"];
const zone: EnumSpec = { type: "enum", values: ZONE_MODES };
const onOff: EnumSpec = { type: "enum", values: ["on", "off"] };
const num = (min: number, max: number): NumberSpec => ({ type: "number", min, max });

const SETTING_SPECS = {
  gpxGoal: { type: "enum", values: ["highest", "last"] },
  keepFirst: num(0, 5000),
  corridor: num(20, 3000),
  resolution: num(1, 30),
  hierarchical: onOff,
  alternatives: num(1, 5),
  maxUp: num(1, 44),
  maxTerrain: num(10, 60),
  maxDown: num(1, 44),
  pitchDeg: num(0, 44),
  descentCost: num(0, 50),
  steep27: zone,
  steep30: zone,
  steep35: zone,
  steep40: zone,
  steep45: zone,
  runoutShort: zone,
  runoutMedium: zone,
  runoutLong: zone,
  hazardBuf: num(0, 200),
  landforms: onOff,
  roughnessCost: num(0, 20),
  smoothM: num(0, 50),
} satisfies Record<keyof RouteSettings, NumberSpec | EnumSpec>;

export const DEFAULT_ROUTE_SETTINGS: RouteSettings = {
  gpxGoal: "highest",
  keepFirst: 0,
  corridor: 600,
  resolution: 4,
  hierarchical: "on",
  alternatives: 1,
  maxUp: 15,
  maxTerrain: 35,
  maxDown: 10,
  pitchDeg: 25,
  descentCost: 10,
  steep27: "ignore",
  steep30: "ignore",
  steep35: "ignore",
  steep40: "ignore",
  steep45: "ignore",
  runoutShort: "penalize",
  runoutMedium: "penalize",
  runoutLong: "penalize",
  hazardBuf: 10,
  landforms: "on",
  roughnessCost: 2,
  smoothM: 8,
};

const STORAGE_KEY = "fjelllift.route.settings";

export function clampSetting(key: NumericRouteSetting, value: number): number {
  const { min, max } = SETTING_SPECS[key];
  return Math.min(max, Math.max(min, value));
}

export function settingRange(key: NumericRouteSetting): { min: number; max: number } {
  const { min, max } = SETTING_SPECS[key];
  return { min, max };
}

/** Keep known keys with valid values, clamping numbers into range. */
export function sanitizeSettings(raw: unknown): Partial<RouteSettings> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!Object.hasOwn(SETTING_SPECS, key)) continue;
    const spec: NumberSpec | EnumSpec = SETTING_SPECS[key as keyof RouteSettings];
    if (spec.type === "enum") {
      if (spec.values.includes(String(value))) out[key] = String(value);
      continue;
    }
    if (value === null || value === "") continue;
    const n = Number(value);
    if (Number.isFinite(n)) out[key] = clampSetting(key as NumericRouteSetting, n);
  }
  return out as Partial<RouteSettings>;
}

export function readStoredSettings(): RouteSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return { ...DEFAULT_ROUTE_SETTINGS, ...sanitizeSettings(raw ? JSON.parse(raw) : null) };
  } catch {
    return DEFAULT_ROUTE_SETTINGS;
  }
}

export function writeStoredSettings(settings: RouteSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}
