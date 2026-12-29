"use client";

import Link from "next/link";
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
  const { savedRoutes, canPlan } = planner;
  const { routes, inAccount, loading, error } = savedRoutes;
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <CollapsibleSection
      title="Saved routes"
      summary={
        loading
          ? "Loading"
          : routes.length
            ? `${routes.length} in ${inAccount ? "your account" : "this browser"}`
            : "None yet"
      }
      open={open}
      onToggle={onToggle}
    >
      <form
        className="flex items-end gap-1.5"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          if (await planner.save(name.trim())) setName("");
          setSaving(false);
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
          disabled={!canPlan || !name.trim() || loading || saving}
        >
          Save
        </button>
      </form>
      <p className={hubMeta}>
        {inAccount ? (
          "Saved in your account, so they are on every device you sign in on. Only you can see them."
        ) : (
          <>
            Saved routes stay in this browser.{" "}
            <Link href="/login" className="font-medium text-app-accent-hover underline">
              Sign in
            </Link>{" "}
            to keep them in your account.
          </>
        )}
      </p>
      {error ? (
        <p role="alert" className="text-[11px] text-app-danger">
          {error}
        </p>
      ) : null}
      {routes.length ? (
        <ul className="space-y-1">
          {routes.map((route) => (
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
                    if (window.confirm(`Delete “${route.name}”?`)) void savedRoutes.remove(route.id);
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
