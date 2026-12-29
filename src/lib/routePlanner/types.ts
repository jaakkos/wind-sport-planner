/** Shapes shared by the route planner's worker, UI and storage code. */

export type LatLon = { lat: number; lon: number };

/** [lat, lon], the order the engine, share links and saved routes use. */
export type LatLonPair = [number, number];

export type RoutePath = {
  path_latlon: LatLonPair[];
  elevations_m: number[];
  /** Terrain aspect per vertex, degrees clockwise from north. NaN where flat or unknown. */
  aspects_deg?: number[];
  distance_m: number;
  cost: number;
};

/** What the engine returns for one search. */
export type RouteResult = RoutePath & {
  disclaimer: string;
  waypoints: number;
  max_sampled_uphill_deg: number;
  preserved_m: number;
  alternatives: RoutePath[];
  /** Geometry came from a share link or a saved route, not from a search. */
  restored?: boolean;
};

/** Terrain raster in Web Mercator. Row 0 is the northern edge. */
export type Grid = {
  width: number;
  height: number;
  /** Ground metres per cell. */
  gs: number;
  /** [xmin, ymin, xmax, ymax] in EPSG:3857 metres. */
  bbox: [number, number, number, number];
};

export const ROUTE_DISCLAIMER =
  "UNVERIFIED WINTER PLANNING DRAFT. Bare-ground model only; no snow or forecast assessment.";
