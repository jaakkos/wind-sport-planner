/**
 * NVE "Bratthet med utløp" classes and how the planner treats each one.
 *
 * Steep: 1 = 27–30°, 2 = 30–35°, 3 = 35–40°, 4 = 40–45°, 5 = 45° and up.
 * Runout: 1 = short, 2 = medium, 3 = long.
 */

/** avoid = never crossed, penalize = costs extra, ignore = no effect. */
export type ZoneMode = "avoid" | "penalize" | "ignore";

export type SteepModes = Record<
  "steep27" | "steep30" | "steep35" | "steep40" | "steep45",
  ZoneMode
>;
export type RunoutModes = Record<"runoutShort" | "runoutMedium" | "runoutLong", ZoneMode>;

export const STEEP_BANDS = [
  { key: "steep27", label: "27–30°", color: "#ffff00" },
  { key: "steep30", label: "30–35°", color: "#ffaa00" },
  { key: "steep35", label: "35–40°", color: "#ff5500" },
  { key: "steep40", label: "40–45°", color: "#ff0000" },
  { key: "steep45", label: "45°+", color: "#730000" },
] as const;

export const RUNOUT_ZONES = [
  { key: "runoutShort", label: "Short", color: "#004d98" },
  { key: "runoutMedium", label: "Medium", color: "#4c9bff" },
  { key: "runoutLong", label: "Long", color: "#9ab1e6" },
] as const;

/** Class the engine always blocks, used to merge blocked runout into the steep raster. */
export const STEEP_FORCE_HARD = 6;

export function steepModesList(modes: SteepModes): ZoneMode[] {
  return STEEP_BANDS.map((b) => modes[b.key]);
}

export function runoutModesList(modes: RunoutModes): ZoneMode[] {
  return RUNOUT_ZONES.map((z) => modes[z.key]);
}

/**
 * Split raw classes by mode. `modes[0]` is the mode for class 1.
 * `active` holds blocked and penalized classes; `cost` only penalized ones.
 */
export function splitClasses(classes: Uint8Array, modes: readonly ZoneMode[]) {
  const avoid = new Uint8Array(classes.length);
  const cost = new Uint8Array(classes.length);
  const active = new Uint8Array(classes.length);
  for (let i = 0; i < classes.length; i++) {
    const c = classes[i]!;
    const mode = c > 0 ? modes[c - 1] : undefined;
    if (mode === "avoid") {
      avoid[i] = 1;
      active[i] = c;
    } else if (mode === "penalize") {
      cost[i] = c;
      active[i] = c;
    }
  }
  return { avoid, cost, active };
}

/**
 * The engine takes one runout mode for all classes. When some zones are blocked
 * and others penalized, blocked cells travel in the steep raster instead.
 */
export function runoutStrategy(modes: RunoutModes): {
  runout: "avoid" | "penalize";
  mergeAvoidIntoSteep: boolean;
} {
  const list = runoutModesList(modes);
  const hasAvoid = list.includes("avoid");
  const hasPenalize = list.includes("penalize");
  if (hasAvoid && !hasPenalize) return { runout: "avoid", mergeAvoidIntoSteep: false };
  return { runout: "penalize", mergeAvoidIntoSteep: hasAvoid };
}
