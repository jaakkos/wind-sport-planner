"use client";

import { useMemo } from "react";

import { ROUTE_HIT_LAYER_ID } from "@/components/map-hub/hooks/useRoutePlanner";

/** Map layers whose features a click should report, for the current mode. */
export function useInteractiveLayerIds({
  mapMode,
  routeActive,
  forecastSampleDots,
}: {
  mapMode: "browse" | "draw" | "pickWind";
  routeActive: boolean;
  forecastSampleDots: boolean;
}): string[] {
  return useMemo(() => {
    if (mapMode !== "browse") return [];
    if (routeActive) return [ROUTE_HIT_LAYER_ID];
    const ids = ["areas-fill"];
    if (forecastSampleDots) ids.push("yr-forecast-point", "yr-forecast-point-halo");
    return ids;
  }, [mapMode, routeActive, forecastSampleDots]);
}
