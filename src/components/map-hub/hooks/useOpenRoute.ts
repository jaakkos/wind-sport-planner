"use client";

import { useCallback, useState } from "react";

import type { useSavedRoutes } from "@/components/map-hub/hooks/useSavedRoutes";
import { fetchPublicRoute } from "@/lib/routePlanner/client";
import { buildProfileSeries } from "@/lib/routePlanner/profile";
import { buildBlob, type RouteBlob } from "@/lib/routePlanner/routeBlob";
import type { PublicRouteSummary, SavedRoute } from "@/lib/routePlanner/savedRoutes";
import type { RouteSettings } from "@/lib/routePlanner/settings";
import type { LatLon, RoutePath, RouteResult } from "@/lib/routePlanner/types";

/** What is on the map now, as far as saving is concerned. */
export type RouteDraft = {
  points: LatLon[];
  settings: RouteSettings;
  result: RouteResult | null;
  selected: number;
};

type OpenRoute = { id: string; name: string; savedAs: RouteDraft };

type Args = {
  draft: RouteDraft;
  /** The line to store. Null when there is none, or it does not fit the draft any more. */
  line: { label: string; path: RoutePath } | null;
  storage: ReturnType<typeof useSavedRoutes>;
  /** Shows a stored route and returns it as a draft. */
  showBlob: (blob: RouteBlob) => RouteDraft;
  setNotice: (text: string) => void;
};

function sameDraft(a: RouteDraft, b: RouteDraft): boolean {
  return (
    a.result === b.result &&
    a.selected === b.selected &&
    JSON.stringify([a.points, a.settings]) === JSON.stringify([b.points, b.settings])
  );
}

/** Tracks which saved route is being edited, and saves over it or as a new one. */
export function useOpenRoute({ draft, line, storage, showBlob, setNotice }: Args) {
  const [open, setOpen] = useState<OpenRoute | null>(null);
  const { add, update } = storage;
  const id = open?.id ?? null;

  const save = useCallback(
    async (name: string, target: "same" | "new"): Promise<void> => {
      try {
        const series = line ? buildProfileSeries(line.path) : null;
        const entry = {
          // The full line, so its length and climb stay the same when it is opened again.
          ...buildBlob(draft.points, draft.settings, line, 0),
          name,
          distanceM: series ? Math.round(series.totalM) : null,
          ascentM: series ? Math.round(series.ascentM) : null,
        };
        const saved =
          target === "same" && id !== null ? await update(id, entry) : await add(entry);
        setOpen({ id: saved.route.id, name, savedAs: draft });
        setNotice(
          `Saved “${name}” in ${saved.place}.${
            line ? "" : " It has no line yet: plan the route and save again to add one."
          }`,
        );
      } catch (err) {
        setNotice(err instanceof Error ? err.message : String(err));
      }
    },
    [draft, line, id, add, update, setNotice],
  );

  const openSaved = useCallback(
    (route: SavedRoute) => {
      setOpen({ id: route.id, name: route.name, savedAs: showBlob(route) });
      setNotice(`Opened “${route.name}”. Plan again to check it against current map data.`);
    },
    [showBlob, setNotice],
  );

  const close = useCallback(() => setOpen(null), []);

  /** Shows someone else's route. Saving it makes a private copy. */
  const openPublic = useCallback(
    async ({ publicId, name }: PublicRouteSummary) => {
      try {
        const blob = await fetchPublicRoute(publicId);
        setOpen(null);
        showBlob(blob);
        setNotice(`Opened the public route “${name}”. Save it to keep your own copy.`);
      } catch (err) {
        setNotice(err instanceof Error ? err.message : String(err));
      }
    },
    [showBlob, setNotice],
  );

  return {
    current: open && { id: open.id, name: open.name, changed: !sameDraft(open.savedAs, draft) },
    save,
    openSaved,
    openPublic,
    close,
  };
}
