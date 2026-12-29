"use client";

import Link from "next/link";
import { useMemo } from "react";

import type { RoutePlanner } from "@/components/map-hub/hooks/useRoutePlanner";
import {
  hubBtnPrimary,
  hubBtnSecondary,
  hubBtnSecondarySm,
  hubMeta,
} from "@/components/map-hub/hubUi";
import { NumberSetting } from "@/components/map-hub/route/RouteSettingFields";
import type { PlanFix } from "@/lib/routePlanner/planErrors";
import { buildProfileSeries, routeColor, routeLabel } from "@/lib/routePlanner/profile";

/** Plan button, progress, errors and the result. Always visible in the Route tab. */
export function RoutePlanCard({
  planner,
  drawingArea,
  onFix,
}: {
  planner: RoutePlanner;
  /** An area or wind direction is being drawn, so map clicks go there. */
  drawingArea: boolean;
  onFix: (fix: PlanFix) => void;
}) {
  const { progress, notice, canPlan, result, planPoints, upload, outdated } = planner;
  const hasDraft = planPoints.length > 0 || upload !== null || result !== null;
  return (
    <section
      aria-label="Route plan"
      className="mb-2 space-y-2.5 rounded-2xl bg-app-surface-raised/85 p-3 ring-1 ring-app-border shadow-[var(--app-shadow-hub)]"
    >
      <p className={hubMeta}>
        Finds a gentle way up on skis from terrain data, in Norway only. It knows nothing about snow,
        weather or avalanche danger. Check every route against{" "}
        <a
          href="https://www.varsom.no/en/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-app-accent-hover underline"
        >
          Varsom
        </a>{" "}
        and the terrain itself.{" "}
        <Link href="/help#routes" className="font-medium text-app-accent-hover underline">
          How it works
        </Link>
      </p>
      {drawingArea ? (
        <p className="text-[11px] text-app-fg">
          Finish or cancel the drawing on the map before adding route points.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {progress !== null ? (
          <button type="button" className={hubBtnSecondary} onClick={planner.cancel}>
            Cancel
          </button>
        ) : (
          <button
            type="button"
            className={hubBtnPrimary}
            disabled={!canPlan}
            onClick={planner.plan}
          >
            {result ? "Plan again" : "Plan route"}
          </button>
        )}
        {hasDraft ? (
          <button type="button" className={hubBtnSecondary} onClick={planner.startNew}>
            Start over
          </button>
        ) : null}
        {canPlan ? (
          <button
            type="button"
            className={hubBtnSecondary}
            onClick={() => void planner.copyShareLink()}
          >
            Copy link
          </button>
        ) : null}
      </div>
      <div role="status" className="space-y-1 text-[11px] text-app-fg empty:hidden">
        {progress !== null ? <p>{progress}…</p> : null}
        {notice ? <p>{notice}</p> : null}
      </div>
      <PlanFailureNotice planner={planner} onFix={onFix} />
      {outdated && progress === null ? (
        <p className="rounded-xl bg-app-warning-bg p-2 text-[11px] text-app-warning-fg ring-1 ring-app-warning-border">
          You changed the points or settings since this route was planned. Plan again to update it.
        </p>
      ) : null}
      {result ? <RouteResultSummary planner={planner} /> : null}
    </section>
  );
}

function PlanFailureNotice({
  planner,
  onFix,
}: {
  planner: RoutePlanner;
  onFix: (fix: PlanFix) => void;
}) {
  const { failure } = planner;
  if (!failure) return null;
  return (
    <div
      role="alert"
      className="space-y-1.5 rounded-xl bg-app-warning-bg p-2.5 text-[11px] text-app-warning-fg ring-1 ring-app-warning-border"
    >
      <h3 className="font-semibold">{failure.title}</h3>
      <p>{failure.summary}</p>
      {failure.blockedPoints.length || failure.legReasons.length ? (
        <ul className="list-inside list-disc">
          {failure.blockedPoints.map((b) => (
            <li key={b.index}>
              {b.label}: {b.issues.join("; ")}
            </li>
          ))}
          {failure.legReasons.map((r) => (
            <li key={r.id}>
              {r.label}: {r.pct}% of the straight line
            </li>
          ))}
        </ul>
      ) : null}
      {failure.fixes.length ? (
        <div className="flex flex-wrap gap-1">
          {failure.fixes.map((fix) => (
            <button
              key={fix.label}
              type="button"
              className={hubBtnSecondarySm}
              onClick={() => onFix(fix)}
            >
              {fix.label}
            </button>
          ))}
        </div>
      ) : null}
      {failure.detail && failure.detail !== failure.summary && !failure.blockedPoints.length ? (
        <details>
          <summary className="cursor-pointer text-[10px]">Details</summary>
          <p className="mt-1 break-words text-[10px]">{failure.detail}</p>
        </details>
      ) : null}
    </div>
  );
}

function RouteResultSummary({ planner }: { planner: RoutePlanner }) {
  const { routes, selected, setSelected, result, cellM, settings } = planner;
  const series = useMemo(() => routes.map(buildProfileSeries), [routes]);
  if (!result) return null;
  return (
    <div className="space-y-2">
      <ul className="space-y-1" aria-label="Routes found">
        {series.map((s, i) => (
          <li key={i}>
            <button
              type="button"
              aria-pressed={i === selected}
              onClick={() => setSelected(i)}
              className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] text-app-fg ${
                i === selected
                  ? "border-app-accent bg-app-accent-muted"
                  : "border-app-border bg-app-surface"
              }`}
            >
              <span
                className="h-1 w-4 shrink-0 rounded"
                style={{ backgroundColor: routeColor(i) }}
                aria-hidden
              />
              <span className="font-medium">{routeLabel(i)}</span>
              <span className="ml-auto text-app-fg-muted tabular-nums">
                {(s.totalM / 1000).toFixed(2)} km, {Math.round(s.ascentM)} m up,{" "}
                {Math.round(s.descentM)} m down
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className={hubMeta}>
        {result.restored
          ? "This line was saved or shared, not planned just now."
          : `Unverified draft. Steepest step on route 1: ${result.max_sampled_uphill_deg.toFixed(0)}°.`}
        {cellM !== null && cellM > settings.resolution + 0.5
          ? ` Searched on ${cellM.toFixed(0)} m cells so the area fits.`
          : ""}
      </p>
      <NumberSetting
        planner={planner}
        field="smoothM"
        label="Simplify line (m)"
        help="Straightens small zigzags on the map and in the GPX. The simplified line is not checked against your limits. 0 keeps the searched line."
      />
      <button type="button" className={hubBtnSecondary} onClick={planner.exportGpx}>
        Download GPX
      </button>
    </div>
  );
}
