import { sanitizeBlob, type RouteBlob } from "./routeBlob";

/** Named routes kept in this browser. */

export type SavedRoute = RouteBlob & {
  id: string;
  name: string;
  savedAt: string;
  distanceM: number | null;
  ascentM: number | null;
};

type RouteStorage = Pick<Storage, "getItem" | "setItem">;

const STORAGE_KEY = "fjelllift.route.saved";
export const MAX_SAVED_ROUTES = 25;

function normalize(raw: unknown): SavedRoute | null {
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

/** Newest first. */
export function listSavedRoutes(storage: RouteStorage = localStorage): SavedRoute[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalize)
      .filter((r) => r !== null)
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
}

/** Throws when the list is full or the browser refuses the write. */
export function saveRoute(
  entry: Omit<SavedRoute, "id" | "savedAt">,
  storage: RouteStorage = localStorage,
): SavedRoute[] {
  const list = listSavedRoutes(storage);
  if (list.length >= MAX_SAVED_ROUTES) {
    throw new Error(`You can keep ${MAX_SAVED_ROUTES} routes. Delete one first.`);
  }
  const saved = { ...entry, id: crypto.randomUUID(), savedAt: new Date().toISOString() };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify([saved, ...list]));
  } catch {
    throw new Error("This browser has no room left for saved routes. Delete one first.");
  }
  return listSavedRoutes(storage);
}

export function deleteSavedRoute(
  id: string,
  storage: RouteStorage = localStorage,
): SavedRoute[] {
  const list = listSavedRoutes(storage).filter((r) => r.id !== id);
  storage.setItem(STORAGE_KEY, JSON.stringify(list));
  return list;
}
