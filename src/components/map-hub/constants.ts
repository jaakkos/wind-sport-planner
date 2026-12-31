import type { RouteSectionId } from "@/lib/routePlanner/planErrors";

export type ToolSectionKey =
  | "sport"
  | "draw"
  | "windRank"
  | "basemap"
  | "overlays"
  | "experiences"
  | "forecast"
  | "account"
  | "routeSaved"
  | "routePublic"
  | RouteSectionId;

export const ALL_TOOL_SECTIONS_OPEN: Record<ToolSectionKey, boolean> = {
  sport: true,
  draw: true,
  windRank: true,
  basemap: true,
  overlays: true,
  experiences: true,
  forecast: true,
  account: true,
  routePoints: true,
  routeArea: true,
  routeSteepness: true,
  routeHazards: true,
  routeSaved: true,
  routePublic: true,
};

/** First visit: show sport + forecast (core planning path). */
export const DEFAULT_TOOL_SECTIONS: Record<ToolSectionKey, boolean> = {
  sport: true,
  draw: false,
  windRank: false,
  basemap: false,
  overlays: false,
  experiences: false,
  forecast: true,
  account: false,
  routePoints: true,
  routeArea: false,
  routeSteepness: false,
  routeHazards: false,
  routeSaved: true,
  routePublic: true,
};

export type SidebarTab = "plan" | "route" | "map" | "you";

export const SIDEBAR_TAB_STORAGE = "fjelllift-sidebar-tab";
export const BASEMAP_STORAGE = "fjelllift-basemap";
/** Id of the user whose account does not have the stored basemap yet. */
export const BASEMAP_UNSAVED_STORAGE = "fjelllift-basemap-unsaved";

export function toolKeysForTab(tab: SidebarTab): ToolSectionKey[] {
  switch (tab) {
    case "plan":
      return ["sport", "forecast", "windRank"];
    case "route":
      return ["routeSaved", "routePublic", "routePoints", "routeArea", "routeSteepness", "routeHazards"];
    case "map":
      return ["basemap", "overlays"];
    case "you":
      return ["draw", "experiences", "account"];
    default:
      return [];
  }
}

export const FORECAST_SLIDER_MAX_H = 120;
