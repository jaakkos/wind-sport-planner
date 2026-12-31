"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { BASEMAP_STORAGE, BASEMAP_UNSAVED_STORAGE } from "@/components/map-hub/constants";
import { basemapLabel, isBasemapId } from "@/lib/map/basemapChoice";
import { fetchAccountBasemap, saveAccountBasemap } from "@/lib/map/client";
import {
  findNationalBasemap,
  NATIONAL_BASEMAPS,
  type NationalBasemap,
} from "@/lib/map/nationalBasemaps";
import {
  buildRasterBasemapStyle,
  maptilerOutdoorStyleUrl,
  type BasemapId,
} from "@/lib/map/styles";

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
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
 * SSR-safe default and the stored choice is applied in an effect. When signed
 * in it is also kept in the account, whose choice wins over the browser's.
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

  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;
  /** Choice made since the page loaded; the account's must not replace it. */
  const pickedRef = useRef<BasemapId | null>(null);
  const savesRef = useRef<Promise<void>>(Promise.resolve());

  const show = useCallback(
    (id: BasemapId) => {
      if (hasFinlandMaps || !findNationalBasemap(id)?.needsServerKey) setBasemap(id);
    },
    [hasFinlandMaps],
  );

  /** Saves in the order of the choices. One that fails is sent again on the next visit. */
  const saveToAccount = useCallback((user: string, id: BasemapId) => {
    writeStorage(BASEMAP_UNSAVED_STORAGE, user);
    savesRef.current = savesRef.current.then(async () => {
      try {
        await saveAccountBasemap(id);
      } catch {
        return;
      }
      if (readStorage(BASEMAP_STORAGE) === id) writeStorage(BASEMAP_UNSAVED_STORAGE, null);
    });
  }, []);

  useEffect(() => {
    const stored = readStorage(BASEMAP_STORAGE);
    if (isBasemapId(stored)) show(stored);
  }, [show]);

  useEffect(() => {
    if (!userId) return;
    const stored = readStorage(BASEMAP_STORAGE);
    const unsaved = readStorage(BASEMAP_UNSAVED_STORAGE) === userId && isBasemapId(stored);
    const newer = pickedRef.current ?? (unsaved ? stored : null);
    if (newer) {
      saveToAccount(userId, newer);
      return;
    }
    let stale = false;
    const load = async () => {
      let saved: BasemapId | null;
      try {
        saved = await fetchAccountBasemap();
      } catch {
        return; // The browser's choice stays.
      }
      if (stale || pickedRef.current) return;
      if (saved) {
        show(saved);
        writeStorage(BASEMAP_STORAGE, saved);
      } else if (isBasemapId(stored)) {
        saveToAccount(userId, stored);
      }
    };
    void load();
    return () => {
      stale = true;
    };
  }, [userId, show, saveToAccount]);

  const chooseBasemap = useCallback(
    (id: BasemapId) => {
      pickedRef.current = id;
      setBasemap(id);
      writeStorage(BASEMAP_STORAGE, id);
      if (userId) saveToAccount(userId, id);
    },
    [userId, saveToAccount],
  );

  const mapStyle = useMemo(() => {
    if (basemap === "maptiler_outdoor") {
      const url = maptilerOutdoorStyleUrl();
      if (url) return url;
      return buildRasterBasemapStyle("hybrid", reliefOpacity);
    }
    return buildRasterBasemapStyle(basemap, reliefOpacity);
  }, [basemap, reliefOpacity]);

  const summary = basemapLabel(basemap);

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
