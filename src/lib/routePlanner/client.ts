import type { PlanFailure } from "./planErrors";
import type { PlanOutcome, PlanRequest } from "./planPipeline";
import type { RouteBlob } from "./routeBlob";
import type { OwnRoute, PublicRouteSummary, SavedRoute } from "./savedRoutes";
import type { WorkerReply } from "./workerProtocol";

/** Main-thread side of the planner: route searches, place lookup and routes saved in the account. */

type PlanHandlers = {
  onProgress: (text: string) => void;
  onDone: (outcome: PlanOutcome) => void;
  onFailed: (failure: PlanFailure) => void;
};

/** Start a search in its own worker. Returns a function that cancels it. */
export function startPlan(request: PlanRequest, handlers: PlanHandlers): () => void {
  const worker = new Worker(new URL("./planner.worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onmessage = (ev: MessageEvent<WorkerReply>) => {
    const msg = ev.data;
    if (msg.type === "progress") {
      handlers.onProgress(msg.text);
      return;
    }
    worker.terminate();
    if (msg.type === "done") handlers.onDone(msg.outcome);
    else handlers.onFailed(msg.failure);
  };
  worker.onerror = (ev) => {
    worker.terminate();
    handlers.onFailed({
      title: "The route planner could not start",
      summary: "Reload the page and try again. A recent desktop browser works best.",
      detail: ev.message ?? "",
      fixes: [],
      blockedPoints: [],
      failedLeg: null,
      legReasons: [],
    });
  };
  worker.postMessage(request);
  return () => worker.terminate();
}

const PLACE_NAMES_URL = "https://ws.geonorge.no/stedsnavn/v1/sted";
const SETTLEMENT_TYPES = new Set(["By", "Tettsted", "BygdelagSomSted", "Grend", "Tettbebyggelse"]);

type PlaceNamesResponse = {
  navn?: {
    navneobjekttype?: string;
    representasjonspunkt?: { nord?: number; øst?: number };
    stedsnavn?: { skrivemåte?: string }[];
  }[];
};

/** Find a Norwegian place name (Kartverket). Settlements rank first. */
export async function findPlace(
  query: string,
): Promise<{ lat: number; lon: number; name: string }> {
  const params = new URLSearchParams({
    sok: query,
    treffPerSide: "10",
    side: "1",
    utkoordsys: "4326",
  });
  const res = await fetch(`${PLACE_NAMES_URL}?${params}`);
  if (!res.ok) throw new Error(`Place search failed (HTTP ${res.status}).`);
  const places = ((await res.json()) as PlaceNamesResponse).navn ?? [];
  const isSettlement = (p: (typeof places)[number]) =>
    SETTLEMENT_TYPES.has(p.navneobjekttype ?? "");
  const ranked = [...places.filter(isSettlement), ...places.filter((p) => !isSettlement(p))];
  for (const place of ranked) {
    const lat = place.representasjonspunkt?.nord;
    const lon = place.representasjonspunkt?.øst;
    if (typeof lat !== "number" || typeof lon !== "number") continue;
    return { lat, lon, name: place.stedsnavn?.[0]?.skrivemåte ?? query };
  }
  throw new Error(`No place in Norway found for “${query}”.`);
}

async function requestRoutes(
  path: string,
  action: string,
  init?: RequestInit,
  base = "/api/routes",
): Promise<Response> {
  const res = await fetch(`${base}${path}`, init);
  if (res.ok) return res;
  if (res.status === 401) throw new Error(`Could not ${action}: sign in again.`);
  const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
  const reason = typeof body?.error === "string" ? body.error : `HTTP ${res.status}`;
  throw new Error(`Could not ${action}: ${reason}`);
}

/** Routes saved in the signed-in account, newest first. */
export async function fetchAccountRoutes(): Promise<OwnRoute[]> {
  const res = await requestRoutes("", "load your saved routes");
  return ((await res.json()) as { routes: OwnRoute[] }).routes;
}

/** Save routes in the account. Sending one that is already there changes nothing. */
export async function addAccountRoutes(routes: readonly SavedRoute[]): Promise<void> {
  await requestRoutes("", "save to your account", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ routes }),
  });
}

/** Replace a saved route with a changed version. */
export async function updateAccountRoute(route: SavedRoute): Promise<void> {
  await requestRoutes(`/${encodeURIComponent(route.id)}`, "save your changes", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(route),
  });
}

/** Let everyone see a saved route, or only its owner again. */
export async function setAccountRoutePublic(id: string, isPublic: boolean): Promise<void> {
  await requestRoutes(
    `/${encodeURIComponent(id)}`,
    isPublic ? "make the route public" : "make the route private",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublic }),
    },
  );
}

const PUBLIC_ROUTES = "/api/public-routes";

/** Other people's public routes, newest first. Works without signing in. */
export async function fetchPublicRoutes(): Promise<PublicRouteSummary[]> {
  const res = await requestRoutes("", "load public routes", undefined, PUBLIC_ROUTES);
  return ((await res.json()) as { routes: PublicRouteSummary[] }).routes;
}

/** Points, settings and line of a public route. */
export async function fetchPublicRoute(publicId: string): Promise<RouteBlob> {
  const path = `/${encodeURIComponent(publicId)}`;
  const res = await requestRoutes(path, "open the route", undefined, PUBLIC_ROUTES);
  return ((await res.json()) as { route: RouteBlob }).route;
}

export async function deleteAccountRoute(id: string): Promise<void> {
  await requestRoutes(`/${encodeURIComponent(id)}`, "delete the route", { method: "DELETE" });
}
