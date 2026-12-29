/** Lon/lat box around mainland Norway, where elevation and hazard maps exist. */
export const ROUTE_COVERAGE: [number, number, number, number] = [4, 57.8, 31.6, 71.4];

/** Rough check. Points in the box but outside Norway fail later for lack of elevation. */
export function isRoutable(lat: number, lon: number): boolean {
  const [west, south, east, north] = ROUTE_COVERAGE;
  return lon >= west && lon <= east && lat >= south && lat <= north;
}
