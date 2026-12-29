import {
  pointLabel,
  type BlockedPoint,
  type FailedLeg,
  type LegReason,
  type LegReasonId,
} from "./diagnose";
import type { NumericRouteSetting, RouteSettings } from "./settings";

/** Turns an engine or download failure into something the user can act on. */

/** Sidebar sections of the Route tab. */
export type RouteSectionId = "routePoints" | "routeArea" | "routeSteepness" | "routeHazards";

export type PlanFix = {
  label: string;
  section: RouteSectionId;
  /** Setting to focus. */
  field?: NumericRouteSetting;
};

export type PlanFailure = {
  title: string;
  summary: string;
  detail: string;
  fixes: PlanFix[];
  blockedPoints: BlockedPoint[];
  failedLeg: FailedLeg | null;
  legReasons: LegReason[];
};

type FailureContext = {
  settings: RouteSettings;
  pointCount: number;
  blockedPoints?: BlockedPoint[];
  failedLeg?: FailedLeg | null;
  closedLeg?: { blockedPct: number; reasons: LegReason[] } | null;
};

const FIX = {
  movePoints: { label: "Move or remove a point", section: "routePoints" },
  addVia: { label: "Add a via point around the closed ground", section: "routePoints" },
  shorten: { label: "Use points that are closer together", section: "routePoints" },
  corridorWider: { label: "Widen the corridor", section: "routeArea", field: "corridor" },
  corridorNarrower: { label: "Narrow the corridor", section: "routeArea", field: "corridor" },
  coarser: { label: "Use a larger cell size", section: "routeArea", field: "resolution" },
  finer: { label: "Use a smaller cell size", section: "routeArea", field: "resolution" },
  uphill: { label: "Raise the skin track limit", section: "routeSteepness", field: "maxUp" },
  terrain: { label: "Raise the ground slope limit", section: "routeSteepness", field: "maxTerrain" },
  pitch: { label: "Raise the kick-turn limit", section: "routeSteepness", field: "pitchDeg" },
  drop: { label: "Allow steeper drops", section: "routeSteepness", field: "maxDown" },
  hazards: { label: "Change zones set to Block", section: "routeHazards" },
  cushion: { label: "Reduce the cushion around blocks", section: "routeHazards", field: "hazardBuf" },
} satisfies Record<string, PlanFix>;

const FIX_FOR_REASON: Partial<Record<LegReasonId, PlanFix[]>> = {
  nve_steep: [FIX.hazards, FIX.cushion],
  runout: [FIX.hazards, FIX.cushion],
  ground_slope: [FIX.terrain],
  outside: [FIX.movePoints],
  nodata: [FIX.movePoints],
};

export function describePlanFailure(message: string, ctx: FailureContext): PlanFailure {
  const base = {
    detail: message,
    blockedPoints: ctx.blockedPoints ?? [],
    failedLeg: ctx.failedLeg ?? null,
    legReasons: ctx.closedLeg?.reasons ?? [],
  };

  if (base.blockedPoints.length) {
    const only = base.blockedPoints.length === 1 ? base.blockedPoints[0] : undefined;
    return {
      ...base,
      title: only ? `${only.label} is blocked` : "Some points are blocked",
      summary: "The search cannot use a point that sits inside a hard limit.",
      fixes: [FIX.movePoints, FIX.hazards, FIX.cushion, FIX.corridorWider],
    };
  }
  if (/no feasible path/i.test(message)) return describeClosedLeg(base, ctx);
  if (/masked by a hard constraint|violates a hard constraint/i.test(message)) {
    return {
      ...base,
      title: "A point is blocked",
      summary:
        "A point sits on ground that a limit closes, such as steep terrain or missing elevation data.",
      fixes: [FIX.movePoints, FIX.terrain, FIX.hazards, FIX.corridorWider],
    };
  }
  if (/dense validation|exceeding the slope/i.test(message)) {
    return {
      ...base,
      title: "The route failed the final slope check",
      summary: "A line was found, but part of it is steeper than you allow.",
      fixes: [FIX.uphill, FIX.pitch, FIX.finer],
    };
  }
  if (/spanning at most|too large/i.test(message)) {
    return {
      ...base,
      title: "The area is too large",
      summary: "One plan can span at most 25 km. Split a longer trip into stages.",
      fixes: [FIX.shorten, FIX.corridorNarrower, FIX.coarser],
    };
  }
  if (/^Terrain download/i.test(message)) {
    return {
      ...base,
      title: "Terrain could not be loaded",
      summary:
        "Kartverket or NVE did not answer as expected. This is usually temporary, so try planning again.",
      fixes: [FIX.corridorNarrower, FIX.coarser],
    };
  }
  return {
    ...base,
    title: "Planning failed",
    summary: message || "Unknown error.",
    fixes: [FIX.corridorWider, FIX.uphill, FIX.hazards],
  };
}

function describeClosedLeg(
  base: Omit<PlanFailure, "title" | "summary" | "fixes">,
  { settings, pointCount, closedLeg }: FailureContext,
): PlanFailure {
  const leg = base.failedLeg;
  const name = leg
    ? `${pointLabel(leg.from, pointCount)} to ${pointLabel(leg.to, pointCount)}`
    : "one leg";
  const top = closedLeg?.reasons[0];
  const summary = top
    ? `${closedLeg.blockedPct}% of the straight line is blocked, mainly by: ${top.label.toLowerCase()}.`
    : "The straight line is open, so the climb limits probably close it, or the way round lies outside the corridor.";

  const fixes: PlanFix[] = [...((top && FIX_FOR_REASON[top.id]) ?? [])];
  if (settings.pitchDeg <= 0) {
    fixes.push({ ...FIX.pitch, label: "Turn on kick-turns (try 30–35°)" });
  }
  if (settings.maxUp < 20) fixes.push(FIX.uphill);
  if (settings.maxTerrain < 50) fixes.push(FIX.terrain);
  fixes.push(FIX.pitch, FIX.corridorWider, FIX.addVia, FIX.drop);

  const seen = new Set<string>();
  return {
    ...base,
    title: `No route from ${name}`,
    summary,
    fixes: fixes.filter((f) => {
      const id = `${f.section}:${f.field ?? f.label}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    }),
  };
}
