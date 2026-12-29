"use client";

import { MapHubLegend } from "@/components/map-hub/MapHubLegend";
import type { SidebarTab } from "@/components/map-hub/constants";
import type { RoutePlanner } from "@/components/map-hub/hooks/useRoutePlanner";
import { hubOverlayZ } from "@/components/map-hub/mapHubOverlayZ";
import { RouteProfilePanel } from "@/components/map-hub/route/RouteProfilePanel";

/** Bottom of the map: the elevation profile in the Route tab, the map key elsewhere. */
export function MapBottomPanel({
  sidebarTab,
  setSidebarTab,
  planner,
  editPanelOpen,
}: {
  sidebarTab: SidebarTab;
  setSidebarTab: (tab: SidebarTab) => void;
  planner: RoutePlanner;
  editPanelOpen: boolean;
}) {
  if (sidebarTab === "route") {
    return (
      <RouteProfilePanel
        planner={planner}
        className={`absolute bottom-2 left-[25rem] right-14 max-w-3xl max-sm:hidden ${hubOverlayZ.mapPopover}`}
      />
    );
  }
  return (
    <MapHubLegend
      onBeforeOpenHelp={() => setSidebarTab("plan")}
      avoidEditPanelOverlap={editPanelOpen}
    />
  );
}
