"use client";

import { useCallback, useState, type RefObject } from "react";
import type { MapRef } from "react-map-gl/maplibre";

import type { SidebarTab, ToolSectionKey } from "@/components/map-hub/constants";
import { useRoutePlanner } from "@/components/map-hub/hooks/useRoutePlanner";
import {
  DEFAULT_ROUTE_LAYER_TOGGLES,
  type RouteLayerToggles,
} from "@/components/map-hub/route/routeLayerToggles";
import type { RankedPracticeArea } from "@/lib/heuristics/rankAreaTypes";

type Args = {
  mapRef: RefObject<MapRef | null>;
  mapEpoch: number;
  setSidebarTab: (tab: SidebarTab) => void;
  openToolSection: (key: ToolSectionKey) => void;
  setSelectedPracticeAreaId: (id: string | null) => void;
  clearTerrain: () => void;
  focusRankedAreaOnMap: (area: RankedPracticeArea) => void;
};

/** Connects the route planner to the rest of the hub: tab changes, ranked areas and share links. */
export function useRouteTab({
  mapRef,
  mapEpoch,
  setSidebarTab,
  openToolSection,
  setSelectedPracticeAreaId,
  clearTerrain,
  focusRankedAreaOnMap,
}: Args) {
  const [layers, setLayers] = useState(DEFAULT_ROUTE_LAYER_TOGGLES);
  const [openedLink, setOpenedLink] = useState(false);

  /** The Route tab needs the map to itself, so it closes area editing and popovers. */
  const changeSidebarTab = useCallback(
    (tab: SidebarTab) => {
      if (tab === "route") {
        setSelectedPracticeAreaId(null);
        clearTerrain();
      }
      setSidebarTab(tab);
    },
    [setSidebarTab, setSelectedPracticeAreaId, clearTerrain],
  );

  const onLinkOpened = useCallback(() => {
    setOpenedLink(true);
    changeSidebarTab("route");
  }, [changeSidebarTab]);

  const planner = useRoutePlanner({ mapRef, mapEpoch, onLinkOpened });
  const { setDestination } = planner;

  const routeToArea = useCallback(
    (area: RankedPracticeArea) => {
      focusRankedAreaOnMap(area);
      const { lat, lng } = area.centroid;
      setDestination({ lat, lon: lng }, area.name.trim() || "the chosen area");
      openToolSection("routePoints");
      changeSidebarTab("route");
    },
    [focusRankedAreaOnMap, setDestination, openToolSection, changeSidebarTab],
  );

  const patchLayers = useCallback(
    (patch: Partial<RouteLayerToggles>) => setLayers((prev) => ({ ...prev, ...patch })),
    [],
  );

  return { planner, layers, patchLayers, openedLink, changeSidebarTab, routeToArea };
}
