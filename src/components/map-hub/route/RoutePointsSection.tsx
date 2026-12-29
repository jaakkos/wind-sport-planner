"use client";

import { useState } from "react";

import { CollapsibleSection } from "@/components/map-hub/CollapsibleSection";
import type { RoutePlanner } from "@/components/map-hub/hooks/useRoutePlanner";
import {
  hubBtnSecondarySm,
  hubInput,
  hubListRow,
  hubMeta,
} from "@/components/map-hub/hubUi";
import { NumberSetting, SelectSetting } from "@/components/map-hub/route/RouteSettingFields";

const GPX_END_OPTIONS = [
  { value: "highest", label: "Highest point" },
  { value: "last", label: "Last point" },
] as const;

export function RoutePointsSection({
  planner,
  open,
  onToggle,
}: {
  planner: RoutePlanner;
  open: boolean;
  onToggle: () => void;
}) {
  const { planPoints, pointLabels, upload, trackError, settings } = planner;
  const [place, setPlace] = useState("");
  const summary = upload
    ? upload.name
    : planPoints.length
      ? `${planPoints.length} ${planPoints.length === 1 ? "point" : "points"}`
      : "Click the map to add points";

  return (
    <CollapsibleSection title="Start & end" summary={summary} open={open} onToggle={onToggle}>
      <form
        className="flex items-end gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (place.trim()) void planner.goToPlace(place.trim());
        }}
      >
        <label className="min-w-0 flex-1 text-[11px] font-medium text-app-fg">
          Find a place in Norway
          <input
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            placeholder="Bardufoss"
            className={hubInput}
          />
        </label>
        <button type="submit" className={hubBtnSecondarySm}>
          Go
        </button>
      </form>

      {upload ? (
        <div className={hubListRow}>
          <span className="min-w-0 truncate text-[11px] text-app-fg">{upload.name}</span>
          <button type="button" className={hubBtnSecondarySm} onClick={planner.startNew}>
            Remove
          </button>
        </div>
      ) : planPoints.length ? (
        <ol className="space-y-1" aria-label="Route points">
          {planPoints.map((p, i) => (
            <li key={i} className={hubListRow}>
              <span className="text-[11px] text-app-fg">
                <strong>{pointLabels[i]}</strong>{" "}
                <span className="font-mono text-[10px] text-app-fg-muted">
                  {p.lat.toFixed(5)}, {p.lon.toFixed(5)}
                </span>
              </span>
              <button
                type="button"
                className={hubBtnSecondarySm}
                aria-label={`Remove ${pointLabels[i]}`}
                onClick={() => planner.removePoint(i)}
              >
                Remove
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      {trackError ? <p className="text-[11px] text-app-danger">{trackError}</p> : null}
      <p className={hubMeta}>
        Click the map for the start, any points to pass through, and the end. Drag a point to move
        it. Right-click removes the last one.
      </p>

      <label className="block text-[11px] font-medium text-app-fg">
        Or follow a recorded GPX track
        <input
          type="file"
          accept=".gpx,application/gpx+xml"
          className="mt-1 block w-full text-[10px] text-app-fg-muted"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void planner.loadGpx(file);
            // Lets the same file be chosen again.
            e.target.value = "";
          }}
        />
      </label>
      {upload ? (
        <>
          <SelectSetting
            label="GPX end"
            value={settings.gpxGoal}
            options={GPX_END_OPTIONS}
            onChange={(gpxGoal) => planner.patchSettings({ gpxGoal })}
          />
          <NumberSetting
            planner={planner}
            field="keepFirst"
            label="Keep the first (m)"
            help="Follow the recorded track exactly for this distance, then search."
          />
        </>
      ) : null}
    </CollapsibleSection>
  );
}
