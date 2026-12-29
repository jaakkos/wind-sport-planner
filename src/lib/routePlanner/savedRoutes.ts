import { sanitizeBlob, type RouteBlob } from "./routeBlob";

/** Named routes: their shape, and the ones kept in this browser while signed out. */

export type SavedRoute = RouteBlob & {
  id: string;
  name: string;
  savedAt: string;
  distanceM: number | null;
  ascentM: number | null;
};

type RouteStorage = Pick<Storage, "getItem" | "setItem">;

export type NewSavedRoute = Omit<SavedRoute, "id" | "savedAt">;

const STORAGE_KEY = "fjelllift.route.saved";
export const MAX_SAVED_ROUTES = 25;

/** Validate a route from storage or a request. */
export function normalizeSavedRoute(raw: unknown): SavedRoute | null {
  const blob = sanitizeBlob(raw);
  if (!blob) return null;
  const r = raw as Partial<Record<keyof SavedRoute, unknown>>;
  if (typeof r.id !== "string" || typeof r.name !== "string") return null;
  return {
    ...blob,
    id: r.id,
    name: r.name.slice(0, 60),
    savedAt: typeof r.savedAt === "string" ? r.savedAt : "",
    distanceM: typeof r.distanceM === "number" ? r.distanceM : null,
    ascentM: typeof r.ascentM === "number" ? r.ascentM : null,
  };
}

export function newestFirst(a: SavedRoute, b: SavedRoute): number {
  return b.savedAt.localeCompare(a.savedAt);
}

export function withIdentity(entry: NewSavedRoute): SavedRoute {
  return { ...entry, id: crypto.randomUUID(), savedAt: new Date().toISOString() };
}

/** Newest first. */
export function listSavedRoutes(storage: RouteStorage = localStorage): SavedRoute[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeSavedRoute)
      .filter((r) => r !== null)
      .sort(newestFirst);
  } catch {
    return [];
  }
}

/** Throws when the list is full or the browser refuses the write. */
export function saveRoute(
  entry: NewSavedRoute,
  storage: RouteStorage = localStorage,
): SavedRoute[] {
  const list = listSavedRoutes(storage);
  if (list.length >= MAX_SAVED_ROUTES) {
    throw new Error(`You can keep ${MAX_SAVED_ROUTES} routes in this browser. Delete one first.`);
  }
  const saved = withIdentity(entry);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify([saved, ...list]));
  } catch {
    throw new Error("This browser has no room left for saved routes. Delete one first.");
  }
  return listSavedRoutes(storage);
}

export function deleteSavedRoutes(
  ids: readonly string[],
  storage: RouteStorage = localStorage,
): SavedRoute[] {
  const list = listSavedRoutes(storage).filter((r) => !ids.includes(r.id));
  storage.setItem(STORAGE_KEY, JSON.stringify(list));
  return list;
}
