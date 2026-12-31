"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BASEMAP_STORAGE } from "@/components/map-hub/constants";
import {
  findNationalBasemap,
  NATIONAL_BASEMAPS,
  type NationalBasemap,
  type NationalBasemapId,
} from "@/lib/map/nationalBasemaps";
import {
  buildRasterBasemapStyle,
  maptilerOutdoorStyleUrl,
  type BasemapId,
} from "@/lib/map/styles";

const BASEMAP_LABELS: Record<Exclude<BasemapId, NationalBasemapId>, string> = {
  hybrid: "Hybrid",
  osm: "OSM",
  topo: "Topo",
  satellite: "Satellite",
  maptiler_outdoor: "MapTiler Outdoor",
};

function basemapLabel(id: string): string | undefined {
  return Object.hasOwn(BASEMAP_LABELS, id)
    ? BASEMAP_LABELS[id as keyof typeof BASEMAP_LABELS]
    : findNationalBasemap(id)?.label;
}

/**
 * Owns basemap selection and the relief overlay opacity, and exposes the
 * derived MapLibre style descriptor along with a short summary label and
 * whether a MapTiler key is configured (which gates the corresponding option).
 *
 * The MapTiler outdoor style URL is resolved lazily; if no key is configured
 * we fall back to the hybrid raster style.
 *
 * The chosen basemap is kept in localStorage; the first render uses the
 * SSR-safe default and the stored choice is applied in an effect.
 */
export function useBasemap(hasFinlandMaps: boolean): {
  basemap: BasemapId;
  setBasemap: (id: BasemapId) => void;
  reliefOpacity: number;
  setReliefOpacity: (value: number) => void;
  mapStyle: ReturnType<typeof buildRasterBasemapStyle> | string;
  summary: string;
  hasMaptilerKey: boolean;
  nationalBasemaps: NationalBasemap[];
} {
  const [basemap, setBasemap] = useState<BasemapId>("hybrid");
  const [reliefOpacity, setReliefOpacity] = useState(0.42);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(BASEMAP_STORAGE);
      const missingKey = raw && findNationalBasemap(raw)?.needsServerKey && !hasFinlandMaps;
      if (raw && basemapLabel(raw) && !missingKey) setBasemap(raw as BasemapId);
    } catch {
      /* ignore */
    }
  }, [hasFinlandMaps]);

  const chooseBasemap = useCallback((id: BasemapId) => {
    setBasemap(id);
    try {
      localStorage.setItem(BASEMAP_STORAGE, id);
    } catch {
      /* ignore */
    }
  }, []);

  const mapStyle = useMemo(() => {
    if (basemap === "maptiler_outdoor") {
      const url = maptilerOutdoorStyleUrl();
      if (url) return url;
      return buildRasterBasemapStyle("hybrid", reliefOpacity);
    }
    return buildRasterBasemapStyle(basemap, reliefOpacity);
  }, [basemap, reliefOpacity]);

  const summary = basemapLabel(basemap) ?? basemap;

  const nationalBasemaps = useMemo(
    () => NATIONAL_BASEMAPS.filter((b) => hasFinlandMaps || !b.needsServerKey),
    [hasFinlandMaps],
  );

  const hasMaptilerKey = Boolean(
    typeof process !== "undefined" && process.env.NEXT_PUBLIC_MAPTILER_API_KEY,
  );

  return {
    basemap,
    setBasemap: chooseBasemap,
    reliefOpacity,
    setReliefOpacity,
    mapStyle,
    summary,
    hasMaptilerKey,
    nationalBasemaps,
  };
}
