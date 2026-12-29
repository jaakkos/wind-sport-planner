/** Overlays shown while the Route tab is open. */
export type RouteLayerToggles = { steep: boolean; runout: boolean; landforms: boolean };

export const DEFAULT_ROUTE_LAYER_TOGGLES: RouteLayerToggles = {
  steep: true,
  runout: true,
  landforms: false,
};
