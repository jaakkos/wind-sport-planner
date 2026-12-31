import { z } from "zod";

import { normalizeSavedRoute, type SavedRoute } from "./savedRoutes";

/** Validation and storage form of routes saved in the account. */

export const MAX_ACCOUNT_ROUTES = 100;
/** Bounds what one route can store. A 25 km search at full detail stays below this. */
const MAX_LINE_POINTS = 20_000;
const MAX_PLAN_POINTS = 500;

export const savedRouteSchema = z.unknown().transform((raw, ctx): SavedRoute => {
  const route = normalizeSavedRoute(raw);
  if (
    !route ||
    !route.id ||
    route.id.length > 64 ||
    !route.name.trim() ||
    route.pts.length > MAX_PLAN_POINTS ||
    (route.route?.path.length ?? 0) > MAX_LINE_POINTS
  ) {
    ctx.addIssue({ code: "custom", message: "Invalid route" });
    return z.NEVER;
  }
  const savedAt = new Date(route.savedAt);
  const valid = Number.isFinite(savedAt.getTime()) && savedAt.getTime() <= Date.now();
  const whole = (n: number | null) =>
    n === null || !Number.isFinite(n) ? null : Math.min(1e6, Math.max(0, Math.round(n)));
  return {
    ...route,
    savedAt: (valid ? savedAt : new Date()).toISOString(),
    distanceM: whole(route.distanceM),
    ascentM: whole(route.ascentM),
  };
});

export const addRoutesSchema = z.object({
  routes: z.array(savedRouteSchema).min(1).max(MAX_ACCOUNT_ROUTES),
});

export const routeVisibilitySchema = z.object({ isPublic: z.boolean() });

/** Database columns for a route. Never `publicId`: saving does not change who can see a route. */
export function savedRouteColumns({ id: _id, savedAt, name, distanceM, ascentM, ...plan }: SavedRoute) {
  return { name, plan, distanceM, ascentM, savedAt: new Date(savedAt) };
}
