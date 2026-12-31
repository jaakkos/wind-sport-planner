import { isBasemapId } from "@/lib/map/basemapChoice";
import type { BasemapId } from "@/lib/map/styles";

/** The basemap saved in the signed-in account, or null when there is none this version knows. */
export async function fetchAccountBasemap(): Promise<BasemapId | null> {
  const res = await fetch("/api/user/basemap");
  if (!res.ok) throw new Error(`Could not load your map choice (HTTP ${res.status}).`);
  const { basemap } = (await res.json()) as { basemap: string | null };
  return isBasemapId(basemap) ? basemap : null;
}

export async function saveAccountBasemap(basemap: BasemapId): Promise<void> {
  const res = await fetch("/api/user/basemap", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ basemap }),
    // Finishes also when the page is closed right after the choice.
    keepalive: true,
  });
  if (!res.ok) throw new Error(`Could not save your map choice (HTTP ${res.status}).`);
}
