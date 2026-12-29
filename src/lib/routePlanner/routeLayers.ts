import type { Feature, FeatureCollection, LineString } from "geojson";
import { mercatorToLonLat } from "./mercator";
import type { Landforms } from "./planPipeline";
import { routeColor } from "./profile";
import type { LatLon, LatLonPair } from "./types";

/** Builds the GeoJSON and image overlays that show a plan on the map. */

type Line = readonly LatLonPair[];

function lineFeature(line: Line, properties: Record<string, unknown>): Feature<LineString> {
  return {
    type: "Feature",
    properties,
    geometry: { type: "LineString", coordinates: line.map(([lat, lon]) => [lon, lat]) },
  };
}

const pair = (p: LatLon): LatLonPair => [p.lat, p.lon];

export function buildRouteFeatures({
  routes,
  selected,
  track,
  points,
  failedLeg,
}: {
  routes: readonly Line[];
  selected: number;
  track: readonly LatLon[] | null;
  points: readonly LatLon[];
  failedLeg: { from: number; to: number } | null;
}): FeatureCollection<LineString> {
  const features: Feature<LineString>[] = [];
  if (track) features.push(lineFeature(track.map(pair), { kind: "reference" }));
  else if (!routes.length && points.length >= 2) {
    features.push(lineFeature(points.map(pair), { kind: "reference" }));
  }
  const from = failedLeg && points[failedLeg.from];
  const to = failedLeg && points[failedLeg.to];
  if (from && to) features.push(lineFeature([pair(from), pair(to)], { kind: "failed" }));
  // The selected line comes last, so it draws on top.
  routes
    .map((line, index) => ({ line, index }))
    .sort((a, b) => Number(a.index === selected) - Number(b.index === selected))
    .forEach(({ line, index }) => {
      features.push(
        lineFeature(line, {
          kind: "route",
          index,
          color: routeColor(index),
          selected: index === selected,
        }),
      );
    });
  return { type: "FeatureCollection", features };
}

export type LandformImage = {
  url: string;
  /** Corners clockwise from the north-west, as MapLibre image sources expect. */
  coordinates: [[number, number], [number, number], [number, number], [number, number]];
};

const LANDFORM_RGB: Record<number, [number, number, number]> = {
  1: [230, 150, 0],
  2: [130, 40, 190],
};

/** Draw ridges (orange) and gullies (purple) as a PNG. Browser only. */
export function buildLandformImage({ classes, grid }: Landforms): LandformImage | null {
  const canvas = document.createElement("canvas");
  canvas.width = grid.width;
  canvas.height = grid.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const image = ctx.createImageData(grid.width, grid.height);
  classes.forEach((c, i) => {
    const rgb = LANDFORM_RGB[c];
    if (rgb) image.data.set([...rgb, 120], i * 4);
  });
  ctx.putImageData(image, 0, 0);
  const [xmin, ymin, xmax, ymax] = grid.bbox;
  return {
    url: canvas.toDataURL("image/png"),
    coordinates: [
      mercatorToLonLat(xmin, ymax),
      mercatorToLonLat(xmax, ymax),
      mercatorToLonLat(xmax, ymin),
      mercatorToLonLat(xmin, ymin),
    ],
  };
}
