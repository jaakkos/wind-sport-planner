import { describe, expect, it } from "vitest";
import { NATIONAL_BASEMAPS } from "@/lib/map/nationalBasemaps";
import { buildRasterBasemapStyle } from "@/lib/map/styles";

describe("national basemaps", () => {
  it.each(NATIONAL_BASEMAPS.map((b) => b.id))("draws %s over a worldwide map", (id) => {
    const style = buildRasterBasemapStyle(id, 0.4);
    const sources = style.layers.map((l) => ("source" in l ? l.source : null));

    expect(style.name).toBe(id);
    expect(sources[0]).toBe("opentopo");
    expect(sources.length).toBeGreaterThan(1);
    expect(sources).toEqual(Object.keys(style.sources));

    for (const [name, source] of Object.entries(style.sources)) {
      if (name === "opentopo" || source.type !== "raster") continue;
      expect(source.attribution).toBeTruthy();
      expect(source.bounds).toHaveLength(4);
      for (const part of ["{z}", "{x}", "{y}"]) expect(source.tiles?.[0]).toContain(part);
    }
  });

  it("covers Svalbard in the Norway topo map", () => {
    expect(Object.keys(buildRasterBasemapStyle("kartverket", 0).sources)).toContain("svalbard");
  });
});
