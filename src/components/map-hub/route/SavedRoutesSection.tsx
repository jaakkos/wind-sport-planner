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
import type { SavedRoute } from "@/lib/routePlanner/savedRoutes";

function describe(route: SavedRoute): string {
  const parts =
    route.distanceM !== null
      ? [`${(route.distanceM / 1000).toFixed(2)} km`, `${route.ascentM ?? 0} m up`]
      : [`${route.pts.length} points, not planned`];
  const saved = new Date(route.savedAt);
  if (Number.isFinite(saved.getTime())) {
    parts.push(saved.toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  }
  return parts.join(", ");
}

export function SavedRoutesSection({
  planner,
  open,
  onToggle,
}: {
  planner: RoutePlanner;
  open: boolean;
  onToggle: () => void;
}) {
  const { saved, canPlan } = planner;
  const [name, setName] = useState("");
  return (
    <CollapsibleSection
      title="Saved routes"
      summary={saved.length ? `${saved.length} in this browser` : "None yet"}
      open={open}
      onToggle={onToggle}
    >
      <form
        className="flex items-end gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (planner.save(name.trim())) setName("");
        }}
      >
        <label className="min-w-0 flex-1 text-[11px] font-medium text-app-fg">
          Save this route as
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            className={hubInput}
          />
        </label>
        <button
          type="submit"
          className={`${hubBtnSecondarySm} disabled:opacity-50`}
          disabled={!canPlan || !name.trim()}
        >
          Save
        </button>
      </form>
      <p className={hubMeta}>
        Saved routes stay in this browser. Copy a link to open one on another device.
      </p>
      {saved.length ? (
        <ul className="space-y-1">
          {saved.map((route) => (
            <li key={route.id} className={hubListRow}>
              <span className="min-w-0">
                <span className="block truncate text-[11px] font-medium text-app-fg">
                  {route.name}
                </span>
                <span className={hubMeta}>{describe(route)}</span>
              </span>
              <span className="flex shrink-0 gap-1">
                <button
                  type="button"
                  className={hubBtnSecondarySm}
                  aria-label={`Open ${route.name}`}
                  onClick={() => planner.openSaved(route)}
                >
                  Open
                </button>
                <button
                  type="button"
                  className={hubBtnSecondarySm}
                  aria-label={`Delete ${route.name}`}
                  onClick={() => {
                    if (window.confirm(`Delete “${route.name}”?`)) planner.removeSaved(route.id);
                  }}
                >
                  Delete
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </CollapsibleSection>
  );
}
