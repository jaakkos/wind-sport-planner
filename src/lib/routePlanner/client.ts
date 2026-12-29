import type { PlanFailure } from "./planErrors";
import type { PlanOutcome, PlanRequest } from "./planPipeline";
import type { WorkerReply } from "./workerProtocol";

/** Main-thread side of the planner: route searches and place lookup. */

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
