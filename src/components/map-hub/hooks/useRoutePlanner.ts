"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { MapLayerMouseEvent, MapRef } from "react-map-gl/maplibre";

import { useOpenRoute, type RouteDraft } from "@/components/map-hub/hooks/useOpenRoute";
import { useSavedRoutes } from "@/components/map-hub/hooks/useSavedRoutes";
import { findPlace, startPlan } from "@/lib/routePlanner/client";
import { isRoutable } from "@/lib/routePlanner/coverage";
import { pointLabel } from "@/lib/routePlanner/diagnose";
import {
  buildGpx,
  downloadGpx,
  parseGpx,
  truncateToGoal,
  type TrackPoint,
} from "@/lib/routePlanner/gpx";
import type { PlanFailure } from "@/lib/routePlanner/planErrors";
import type { Landforms } from "@/lib/routePlanner/planPipeline";
import { routeLabel } from "@/lib/routePlanner/profile";
import { buildBlob, resultFromBlob, type RouteBlob } from "@/lib/routePlanner/routeBlob";
import {
  DEFAULT_ROUTE_SETTINGS,
  readStoredSettings,
  writeStoredSettings,
  type RouteSettings,
} from "@/lib/routePlanner/settings";
import {
  decodeShare,
  encodeShare,
  SHARE_MAX_CHARS,
  sharePayloadFromHash,
} from "@/lib/routePlanner/share";
import { smoothPath } from "@/lib/routePlanner/smooth";
import type { LatLon, RoutePath, RouteResult } from "@/lib/routePlanner/types";

export const ROUTE_HIT_LAYER_ID = "route-line-hit";

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Identifies a search: a drawn line is outdated once this changes. */
function planKeyOf(points: LatLon[], uploadName: string | null, settings: RouteSettings): string {
  const { smoothM: _smoothM, gpxGoal: _gpxGoal, ...searchSettings } = settings;
  return JSON.stringify([points, uploadName, searchSettings]);
}

type Args = {
  mapRef: RefObject<MapRef | null>;
  /** Bumps when the map instance becomes available. */
  mapEpoch: number;
  /** Called when a share link in the address bar opened a route. */
  onLinkOpened: () => void;
};

/**
 * Owns the Route tab: points, settings, the running search, its result, and
 * saved or shared routes. The search runs in a worker; this hook only starts
 * and cancels it.
 */
export function useRoutePlanner({ mapRef, mapEpoch, onLinkOpened }: Args) {
  const [points, setPoints] = useState<LatLon[]>([]);
  /** The last point is a chosen destination, so new points go before it. */
  const [endPinned, setEndPinned] = useState(false);
  const [upload, setUpload] = useState<{ name: string; points: TrackPoint[] } | null>(null);
  const [settings, setSettings] = useState<RouteSettings>(readStoredSettings);
  const [result, setResult] = useState<RouteResult | null>(null);
  const [resultInfo, setResultInfo] = useState<{ key: string; cellM: number | null } | null>(null);
  const [landforms, setLandforms] = useState<Landforms | null>(null);
  const [selected, setSelected] = useState(0);
  const [failure, setFailure] = useState<PlanFailure | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const savedRoutes = useSavedRoutes();
  const [hover, setHover] = useState<LatLon | null>(null);
  const [fitTarget, setFitTarget] = useState<readonly LatLon[] | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cancelRef.current?.(), []);

  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map || !fitTarget?.length) return;
    const lats = fitTarget.map((p) => p.lat);
    const lons = fitTarget.map((p) => p.lon);
    const wide = window.innerWidth >= 640;
    map.fitBounds(
      [
        [Math.min(...lons), Math.min(...lats)],
        [Math.max(...lons), Math.max(...lats)],
      ],
      {
        // Clear of the sidebar (left, or on top on phones) and the elevation profile.
        padding: wide
          ? { top: 64, right: 64, left: 420, bottom: 310 }
          : { top: window.innerHeight * 0.55 + 32, right: 32, left: 32, bottom: 110 },
        maxZoom: 14,
        duration: 600,
      },
    );
    setFitTarget(null);
  }, [mapRef, mapEpoch, fitTarget]);

  const { track, trackError } = useMemo(() => {
    if (!upload) return { track: null, trackError: null };
    try {
      return { track: truncateToGoal(upload.points, settings.gpxGoal), trackError: null };
    } catch (err) {
      return { track: null, trackError: messageOf(err) };
    }
  }, [upload, settings.gpxGoal]);

  const planPoints = useMemo<LatLon[]>(
    () => (track ? [track[0]!, track[track.length - 1]!] : points),
    [track, points],
  );
  const planKey = useMemo(
    () => planKeyOf(planPoints, upload?.name ?? null, settings),
    [planPoints, upload, settings],
  );
  const outdated = resultInfo !== null && resultInfo.key !== planKey;

  /** Every line of the result, best first, at full detail. */
  const routes = useMemo<RoutePath[]>(
    () => (result ? [result, ...result.alternatives] : []),
    [result],
  );
  /** The same lines as drawn and exported. */
  const displayRoutes = useMemo(
    () => routes.map((r) => smoothPath(r, settings.smoothM)),
    [routes, settings.smoothM],
  );

  const patchSettings = useCallback((patch: Partial<RouteSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeStoredSettings(next);
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => patchSettings(DEFAULT_ROUTE_SETTINGS), [patchSettings]);

  const cancel = useCallback(() => {
    cancelRef.current?.();
    cancelRef.current = null;
    setProgress(null);
  }, []);

  const clearResult = useCallback(() => {
    cancel();
    setResult(null);
    setResultInfo(null);
    setLandforms(null);
    setSelected(0);
    setFailure(null);
    setHover(null);
  }, [cancel]);

  const startNew = useCallback(() => {
    clearResult();
    setPoints([]);
    setEndPinned(false);
    setUpload(null);
    setNotice(null);
  }, [clearResult]);

  /** Editing points keeps the drawn route (marked outdated) but drops an old error. */
  const editPoints = useCallback((edit: (prev: LatLon[]) => LatLon[]) => {
    setPoints(edit);
    setFailure(null);
    setNotice(null);
  }, []);

  const addPoint = useCallback(
    (p: LatLon) => {
      if (upload) {
        setNotice("Remove the GPX track before adding points on the map.");
        return;
      }
      if (!isRoutable(p.lat, p.lon)) {
        setNotice("Route planning needs Norwegian map data, so it only works in Norway.");
        return;
      }
      editPoints((prev) =>
        endPinned && prev.length ? [...prev.slice(0, -1), p, prev[prev.length - 1]!] : [...prev, p],
      );
    },
    [upload, endPinned, editPoints],
  );

  const movePoint = useCallback(
    (index: number, p: LatLon) => editPoints((prev) => prev.map((q, i) => (i === index ? p : q))),
    [editPoints],
  );

  const removePoint = useCallback(
    (index: number) => {
      if (index === points.length - 1) setEndPinned(false);
      editPoints((prev) => prev.filter((_, i) => i !== index));
    },
    [points.length, editPoints],
  );

  const goToPlace = useCallback(
    async (query: string) => {
      try {
        const place = await findPlace(query);
        mapRef.current?.flyTo({ center: [place.lon, place.lat], zoom: 12, duration: 1000 });
        setNotice(`Showing ${place.name}.`);
      } catch (err) {
        setNotice(messageOf(err));
      }
    },
    [mapRef],
  );

  const plan = useCallback(() => {
    clearResult();
    setNotice(null);
    setProgress("Starting");
    cancelRef.current = startPlan(
      { points: planPoints, track, settings },
      {
        onProgress: setProgress,
        onDone: (outcome) => {
          cancelRef.current = null;
          setProgress(null);
          setResult(outcome.result);
          setResultInfo({ key: planKey, cellM: outcome.cellM });
          setLandforms(outcome.landforms);
          setFitTarget(outcome.result.path_latlon.map(([lat, lon]) => ({ lat, lon })));
        },
        onFailed: (next) => {
          cancelRef.current = null;
          setProgress(null);
          setFailure(next);
        },
      },
    );
  }, [clearResult, planPoints, track, settings, planKey]);

  const showBlob = useCallback(
    (blob: RouteBlob): RouteDraft => {
      startNew();
      const nextSettings = { ...DEFAULT_ROUTE_SETTINGS, ...blob.set };
      const nextPoints = blob.pts.map(([lat, lon]) => ({ lat, lon }));
      patchSettings(nextSettings);
      setPoints(nextPoints);
      const nextResult = resultFromBlob(blob);
      setResult(nextResult);
      if (nextResult) {
        setResultInfo({ key: planKeyOf(nextPoints, null, nextSettings), cellM: null });
      }
      setFitTarget([
        ...nextPoints,
        ...(blob.route?.path ?? []).map(([lat, lon]) => ({ lat, lon })),
      ]);
      return { points: nextPoints, settings: nextSettings, result: nextResult, selected: 0 };
    },
    [startNew, patchSettings],
  );

  const chosen = useMemo(() => {
    const path = routes[selected];
    return path ? { label: routeLabel(selected), path } : null;
  }, [routes, selected]);

  const draft = useMemo<RouteDraft>(
    () => ({ points: planPoints, settings, result, selected }),
    [planPoints, settings, result, selected],
  );
  const openRoute = useOpenRoute({
    draft,
    line: outdated ? null : chosen,
    storage: savedRoutes,
    showBlob,
    setNotice,
  });
  const { close: closeSaved } = openRoute;

  /** Everything below starts another route, so saving must not replace the open one. */
  const startOver = useCallback(() => {
    startNew();
    closeSaved();
  }, [startNew, closeSaved]);

  /** End the route at a chosen place, keeping any start and vias. */
  const setDestination = useCallback(
    (p: LatLon, name: string) => {
      setUpload(null);
      closeSaved();
      editPoints((prev) => [...(prev.length >= 2 || endPinned ? prev.slice(0, -1) : prev), p]);
      setEndPinned(true);
      setNotice(`Destination: ${name}. Click the map where you start.`);
    },
    [endPinned, editPoints, closeSaved],
  );

  const loadGpx = useCallback(
    async (file: File) => {
      try {
        const parsed = parseGpx(await file.text());
        startOver();
        setUpload({ name: file.name, points: parsed });
        setFitTarget(parsed);
      } catch (err) {
        setNotice(messageOf(err));
      }
    },
    [startOver],
  );

  useEffect(() => {
    const openFromHash = () => {
      const payload = sharePayloadFromHash(window.location.hash);
      if (!payload) return;
      history.replaceState(null, "", window.location.pathname + window.location.search);
      decodeShare(payload)
        .then((blob) => {
          closeSaved();
          showBlob(blob);
          setNotice("Opened a shared route. Plan again to check it against current map data.");
        })
        .catch((err: unknown) => setNotice(messageOf(err)))
        // Last, so the stored sidebar tab does not replace the Route tab.
        .finally(onLinkOpened);
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [showBlob, closeSaved, onLinkOpened]);

  const exportGpx = useCallback(() => {
    const line = displayRoutes[selected];
    if (!line) return;
    const slug = routeLabel(selected).toLowerCase().replace(/\s+/g, "");
    downloadGpx(
      `fjelllift-${slug}-DRAFT.gpx`,
      buildGpx(line, {
        name: `fjelllift-${slug}-DRAFT`,
        note:
          settings.smoothM > 0
            ? `Simplified by ${settings.smoothM} m; the simplified line was not checked against the slope limits.`
            : undefined,
      }),
    );
  }, [displayRoutes, selected, settings.smoothM]);

  const copyShareLink = useCallback(async () => {
    try {
      let payload = await encodeShare(buildBlob(planPoints, settings, chosen));
      if (payload.length > SHARE_MAX_CHARS) {
        payload = await encodeShare(buildBlob(planPoints, settings, chosen, 25));
      }
      if (payload.length > SHARE_MAX_CHARS) {
        throw new Error("This route is too long for a link. Download the GPX instead.");
      }
      const { origin, pathname } = window.location;
      await navigator.clipboard.writeText(`${origin}${pathname}#s=${payload}`);
      setNotice("Link copied. It holds the points, settings and route.");
    } catch (err) {
      setNotice(`Could not copy the link: ${messageOf(err)}`);
    }
  }, [planPoints, settings, chosen]);

  const onMapClick = useCallback(
    (e: MapLayerMouseEvent) => {
      const hit = e.features?.find((f) => f.layer.id === ROUTE_HIT_LAYER_ID);
      if (hit && routes.length > 1) {
        setSelected(Number(hit.properties.index));
        return;
      }
      addPoint({ lat: e.lngLat.lat, lon: e.lngLat.lng });
    },
    [routes.length, addPoint],
  );

  const onMapContextMenu = useCallback(
    (e: MapLayerMouseEvent) => {
      e.preventDefault();
      // Undo the last added point, which sits before a pinned destination.
      const index = points.length - (endPinned && points.length > 1 ? 2 : 1);
      if (!upload && index >= 0) removePoint(index);
    },
    [points.length, endPinned, upload, removePoint],
  );

  return {
    planPoints,
    pointLabels: planPoints.map((_, i) =>
      planPoints.length === 1 && endPinned ? "End" : pointLabel(i, planPoints.length),
    ),
    movePoint,
    removePoint,
    setDestination,
    upload,
    track,
    trackError,
    loadGpx,
    startNew: startOver,
    settings,
    patchSettings,
    resetSettings,
    goToPlace,
    canPlan: planPoints.length >= 2 && !trackError,
    plan,
    cancel,
    progress,
    failure,
    notice,
    result,
    cellM: resultInfo?.cellM ?? null,
    outdated,
    routes,
    displayRoutes,
    selected,
    setSelected,
    landforms,
    hover,
    setHover,
    exportGpx,
    copyShareLink,
    savedRoutes,
    openRoute,
    onMapClick,
    onMapContextMenu,
  };
}

export type RoutePlanner = ReturnType<typeof useRoutePlanner>;
