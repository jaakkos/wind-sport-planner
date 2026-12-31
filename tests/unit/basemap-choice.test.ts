import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { basemapChoiceSchema, basemapLabel, isBasemapId } from "@/lib/map/basemapChoice";
import { fetchAccountBasemap, saveAccountBasemap } from "@/lib/map/client";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("basemap choice", () => {
  it("knows worldwide and national maps only", () => {
    expect(basemapLabel("hybrid")).toBe("Hybrid");
    expect(basemapLabel("kartverket_raster")).toBe("Norway hiking map");
    for (const id of ["nope", "toString", "", null, 3]) {
      expect(isBasemapId(id)).toBe(false);
      expect(basemapChoiceSchema.safeParse({ basemap: id }).success).toBe(false);
    }
  });

  it("loads the account's map, ignoring one this version does not know", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ basemap: "topo" }));
    expect(await fetchAccountBasemap()).toBe("topo");
    fetchMock.mockResolvedValueOnce(Response.json({ basemap: "removed_map" }));
    expect(await fetchAccountBasemap()).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    await expect(fetchAccountBasemap()).rejects.toThrow("HTTP 500");
  });

  it("saves the choice and reports failures", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({}));
    await saveAccountBasemap("osm");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/user/basemap",
      expect.objectContaining({ method: "PUT", body: '{"basemap":"osm"}' }),
    );
    fetchMock.mockResolvedValueOnce(new Response("", { status: 401 }));
    await expect(saveAccountBasemap("osm")).rejects.toThrow("HTTP 401");
  });
});
