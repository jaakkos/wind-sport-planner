import { z } from "zod";

import { NATIONAL_BASEMAPS } from "@/lib/map/nationalBasemaps";
import type { BasemapId } from "@/lib/map/styles";

/** Short names for the collapsed sidebar section. */
const LABELS = {
  hybrid: "Hybrid",
  osm: "OSM",
  topo: "Topo",
  satellite: "Satellite",
  maptiler_outdoor: "MapTiler Outdoor",
  ...Object.fromEntries(NATIONAL_BASEMAPS.map((b) => [b.id, b.label])),
} as Record<BasemapId, string>;

export function basemapLabel(id: BasemapId): string {
  return LABELS[id];
}

export function isBasemapId(id: unknown): id is BasemapId {
  return typeof id === "string" && Object.hasOwn(LABELS, id);
}

export const basemapChoiceSchema = z.object({ basemap: z.custom<BasemapId>(isBasemapId) });
