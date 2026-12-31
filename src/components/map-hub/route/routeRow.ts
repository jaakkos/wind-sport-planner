import type { SavedRoute } from "@/lib/routePlanner/savedRoutes";

/** One line about a listed route: length, climb and the day it was saved. */
export function describeRoute(
  route: Pick<SavedRoute, "distanceM" | "ascentM" | "savedAt">,
  notPlanned: string,
): string {
  const parts =
    route.distanceM !== null
      ? [`${(route.distanceM / 1000).toFixed(2)} km`, `${route.ascentM ?? 0} m up`]
      : [notPlanned];
  const saved = new Date(route.savedAt);
  if (Number.isFinite(saved.getTime())) {
    parts.push(saved.toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  }
  return parts.join(", ");
}

/** Ask before another route replaces unsaved changes to the open one. */
export function confirmDiscard(open: { name: string; changed: boolean } | null): boolean {
  return !open?.changed || window.confirm(`Discard your changes to “${open.name}”?`);
}
