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
import { confirmDiscard, describeRoute } from "@/components/map-hub/route/routeRow";
import type { OwnRoute } from "@/lib/routePlanner/savedRoutes";

export function SavedRoutesSection({
  planner,
  open,
  onToggle,
}: {
  planner: RoutePlanner;
  open: boolean;
  onToggle: () => void;
}) {
  const { routes, inAccount, loading, error } = planner.savedRoutes;
  const { current } = planner.openRoute;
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
      {error ? (
        <p role="alert" className="text-[11px] text-app-danger">
          {error}
        </p>
      ) : null}
      {loading ? <p className={hubMeta}>Loading your routes…</p> : null}
      {routes.length ? (
        <ul className="max-h-60 space-y-1 overflow-y-auto" aria-label="Saved routes">
          {routes.map((route) => (
            <SavedRouteRow key={route.id} planner={planner} route={route} />
          ))}
        </ul>
      ) : null}
      {planner.canPlan || current ? (
        <SaveRouteForm key={current?.id ?? "new"} planner={planner} />
      ) : (
        <p className={hubMeta}>Add a start and an end on the map to save a route.</p>
      )}
      <p className={hubMeta}>
        {inAccount ? (
          "Saved in your account, so they are on every device you sign in on. Only you can see them, unless you make one public."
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
    </CollapsibleSection>
  );
}

function SavedRouteRow({ planner, route }: { planner: RoutePlanner; route: OwnRoute }) {
  const { current, openSaved, close } = planner.openRoute;
  const isOpen = current?.id === route.id;
  return (
    <li
      aria-current={isOpen || undefined}
      className={`${hubListRow} flex-wrap ${isOpen ? "ring-1 ring-inset ring-app-accent" : ""}`}
    >
      <span className="w-full min-w-0">
        <span className="block truncate text-[11px] font-medium text-app-fg">{route.name}</span>
        <span className={hubMeta}>
          {route.isPublic ? <strong>Public, </strong> : null}
          {describeRoute(route, `${route.pts.length} points, not planned`)}
        </span>
      </span>
      <span className="flex shrink-0 gap-1">
        <button
          type="button"
          className={hubBtnSecondarySm}
          aria-label={`Open ${route.name}`}
          onClick={() => {
            if (confirmDiscard(current)) openSaved(route);
          }}
        >
          Open
        </button>
        {route.isPublic === undefined ? null : (
          <button
            type="button"
            className={hubBtnSecondarySm}
            aria-label={`Make ${route.name} ${route.isPublic ? "private" : "public"}`}
            onClick={() => {
              const publish = `Make “${route.name}” public? Anyone can see and copy it, also without an account. Your name is not shown.`;
              if (route.isPublic || window.confirm(publish)) {
                void planner.savedRoutes.setPublic(route.id, !route.isPublic);
              }
            }}
          >
            {route.isPublic ? "Make private" : "Make public"}
          </button>
        )}
        <button
          type="button"
          className={hubBtnSecondarySm}
          aria-label={`Delete ${route.name}`}
          onClick={() => {
            if (!window.confirm(`Delete “${route.name}”?`)) return;
            if (isOpen) close();
            void planner.savedRoutes.remove(route.id);
          }}
        >
          Delete
        </button>
      </span>
    </li>
  );
}

/** Saves the draft, over the open route or as a new one. Remounts when the open route changes. */
function SaveRouteForm({ planner }: { planner: RoutePlanner }) {
  const { canPlan, progress } = planner;
  const { current, save } = planner.openRoute;
  const [name, setName] = useState(current?.name ?? "");
  const [saving, setSaving] = useState(false);
  const trimmed = name.trim();
  const ready =
    canPlan && Boolean(trimmed) && !saving && progress === null && !planner.savedRoutes.loading;
  const changed = !current || current.changed || trimmed !== current.name;

  const store = async (target: "same" | "new") => {
    setSaving(true);
    await save(trimmed, target);
    setSaving(false);
  };

  return (
    <form
      className="space-y-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && changed) void store(current ? "same" : "new");
      }}
    >
      <label className="block text-[11px] font-medium text-app-fg">
        {current ? "Name" : "Save this route as"}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          className={hubInput}
        />
      </label>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="submit"
          className={`${hubBtnSecondarySm} disabled:opacity-50`}
          disabled={!ready || !changed}
        >
          {current ? "Save changes" : "Save"}
        </button>
        {current ? (
          <button
            type="button"
            className={`${hubBtnSecondarySm} disabled:opacity-50`}
            disabled={!ready}
            onClick={() => void store("new")}
          >
            Save as new
          </button>
        ) : null}
        {current ? (
          <span className={hubMeta}>{changed ? "Unsaved changes" : "All changes saved"}</span>
        ) : null}
      </div>
    </form>
  );
}
