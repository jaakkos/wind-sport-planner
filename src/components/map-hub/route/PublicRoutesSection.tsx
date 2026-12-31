"use client";

import { useEffect, useState } from "react";

import { CollapsibleSection } from "@/components/map-hub/CollapsibleSection";
import type { RoutePlanner } from "@/components/map-hub/hooks/useRoutePlanner";
import { hubBtnSecondarySm, hubListRow, hubMeta } from "@/components/map-hub/hubUi";
import { confirmDiscard, describeRoute } from "@/components/map-hub/route/routeRow";
import { fetchPublicRoutes } from "@/lib/routePlanner/client";
import type { PublicRouteSummary } from "@/lib/routePlanner/savedRoutes";

/** Routes that other people made public. Read-only: opening one starts a new draft from it. */
export function PublicRoutesSection({
  planner,
  open,
  onToggle,
}: {
  planner: RoutePlanner;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <CollapsibleSection
      title="Public routes"
      summary="Shared by other people"
      open={open}
      onToggle={onToggle}
    >
      <PublicRouteList planner={planner} />
    </CollapsibleSection>
  );
}

function PublicRouteList({ planner }: { planner: RoutePlanner }) {
  const [routes, setRoutes] = useState<PublicRouteSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { current, openPublic } = planner.openRoute;
  // The server leaves out the reader's own routes, so ask again after signing in or out.
  const { inAccount } = planner.savedRoutes;

  useEffect(() => {
    let stale = false;
    fetchPublicRoutes()
      .then((next) => {
        if (stale) return;
        setRoutes(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!stale) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      stale = true;
    };
  }, [inAccount]);

  if (error) {
    return (
      <p role="alert" className="text-[11px] text-app-danger">
        {error}
      </p>
    );
  }
  if (!routes) return <p className={hubMeta}>Loading public routes…</p>;
  if (!routes.length) return <p className={hubMeta}>Nobody else has made a route public yet.</p>;
  return (
    <ul className="max-h-60 space-y-1 overflow-y-auto" aria-label="Public routes">
      {routes.map((route) => (
        <li key={route.publicId} className={hubListRow}>
          <span className="min-w-0">
            <span className="block truncate text-[11px] font-medium text-app-fg">{route.name}</span>
            <span className={hubMeta}>{describeRoute(route, "Not planned")}</span>
          </span>
          <button
            type="button"
            className={`${hubBtnSecondarySm} shrink-0`}
            aria-label={`Open public route ${route.name}`}
            onClick={() => {
              if (confirmDiscard(current)) void openPublic(route);
            }}
          >
            Open
          </button>
        </li>
      ))}
    </ul>
  );
}
