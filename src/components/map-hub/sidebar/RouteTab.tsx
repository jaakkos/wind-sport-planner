"use client";

import type { ToolSectionKey } from "@/components/map-hub/constants";
import type { RoutePlanner } from "@/components/map-hub/hooks/useRoutePlanner";
import { RoutePlanCard } from "@/components/map-hub/route/RoutePlanCard";
import { RoutePointsSection } from "@/components/map-hub/route/RoutePointsSection";
import { PublicRoutesSection } from "@/components/map-hub/route/PublicRoutesSection";
import { RouteProfilePanel } from "@/components/map-hub/route/RouteProfilePanel";
import { settingFieldId } from "@/components/map-hub/route/RouteSettingFields";
import {
  RouteAreaSection,
  RouteHazardsSection,
  RouteSteepnessSection,
} from "@/components/map-hub/route/RouteSettingsSections";
import type { RouteLayerToggles } from "@/components/map-hub/route/routeLayerToggles";
import { SavedRoutesSection } from "@/components/map-hub/route/SavedRoutesSection";
import { hubBtnSecondarySm } from "@/components/map-hub/hubUi";
import type { PlanFix } from "@/lib/routePlanner/planErrors";

type Props = {
  planner: RoutePlanner;
  drawingArea: boolean;
  layers: RouteLayerToggles;
  onPatchLayers: (patch: Partial<RouteLayerToggles>) => void;
  toolSectionsOpen: Record<ToolSectionKey, boolean>;
  toggleToolSection: (key: ToolSectionKey) => void;
  openToolSection: (key: ToolSectionKey) => void;
};

/**
 * "Route" sidebar tab: plan a ski ascent between map points or along a GPX
 * track. State lives in `useRoutePlanner`; this only lays out the controls.
 */
export function RouteTab({
  planner,
  drawingArea,
  layers,
  onPatchLayers,
  toolSectionsOpen: open,
  toggleToolSection: toggle,
  openToolSection,
}: Props) {
  const showFix = ({ section, field }: PlanFix) => {
    openToolSection(section);
    if (!field) return;
    // Wait for the section to render before focusing its input.
    requestAnimationFrame(() => document.getElementById(settingFieldId(field))?.focus());
  };
  return (
    <>
      <RoutePlanCard planner={planner} drawingArea={drawingArea} onFix={showFix} />
      <RouteProfilePanel planner={planner} className="mb-2 sm:hidden" />
      <SavedRoutesSection
        planner={planner}
        open={open.routeSaved}
        onToggle={() => toggle("routeSaved")}
      />
      <PublicRoutesSection
        planner={planner}
        open={open.routePublic}
        onToggle={() => toggle("routePublic")}
      />
      <RoutePointsSection
        planner={planner}
        open={open.routePoints}
        onToggle={() => toggle("routePoints")}
      />
      <RouteAreaSection
        planner={planner}
        open={open.routeArea}
        onToggle={() => toggle("routeArea")}
      />
      <RouteSteepnessSection
        planner={planner}
        open={open.routeSteepness}
        onToggle={() => toggle("routeSteepness")}
      />
      <RouteHazardsSection
        planner={planner}
        open={open.routeHazards}
        onToggle={() => toggle("routeHazards")}
        layers={layers}
        onPatchLayers={onPatchLayers}
      />
      <button type="button" className={hubBtnSecondarySm} onClick={planner.resetSettings}>
        Reset route settings
      </button>
    </>
  );
}
