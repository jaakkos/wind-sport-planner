"use client";

import { useMemo } from "react";
import { Layer, Marker, Source } from "react-map-gl/maplibre";

import { ROUTE_HIT_LAYER_ID, type RoutePlanner } from "@/components/map-hub/hooks/useRoutePlanner";
import type { RouteLayerToggles } from "@/components/map-hub/route/routeLayerToggles";
import { ROUTE_COVERAGE } from "@/lib/routePlanner/coverage";
import { buildLandformImage, buildRouteFeatures } from "@/lib/routePlanner/routeLayers";
import { NVE_EXPORT_URL } from "@/lib/routePlanner/sources";

function nveTiles(layers: string): string[] {
  const params = new URLSearchParams({
    bboxSR: "3857",
    imageSR: "3857",
    size: "512,512",
    f: "image",
    format: "png32",
    transparent: "true",
    layers: `show:${layers}`,
  });
  return [`${NVE_EXPORT_URL}?${params}&bbox={bbox-epsg-3857}`];
}

const HAZARD_LAYERS = [
  { id: "nve-runout", tiles: nveTiles("2,3,4") },
  { id: "nve-steep", tiles: nveTiles("1") },
] as const;

const NVE_ATTRIBUTION = '© <a href="https://www.nve.no/">NVE</a>';

type Props = {
  planner: RoutePlanner;
  /** The Route tab is open, so points can be edited. */
  active: boolean;
  toggles: RouteLayerToggles;
  /** Show steep slopes and runout in every tab. */
  hazardsEverywhere: boolean;
};

/** Hazard overlays, the planned lines and their points. Routes stay visible in every tab. */
export function RouteMapLayers({ planner, active, toggles, hazardsEverywhere }: Props) {
  const { displayRoutes, selected, track, planPoints, failure, landforms, hover } = planner;
  const failedLeg = failure?.failedLeg ?? null;
  const features = useMemo(
    () =>
      buildRouteFeatures({
        routes: displayRoutes.map((r) => r.path_latlon),
        selected,
        track,
        points: planPoints,
        failedLeg,
      }),
    [displayRoutes, selected, track, planPoints, failedLeg],
  );
  const landformImage = useMemo(
    () => (landforms ? buildLandformImage(landforms) : null),
    [landforms],
  );
  const visible = {
    "nve-steep": hazardsEverywhere || (active && toggles.steep),
    "nve-runout": hazardsEverywhere || (active && toggles.runout),
  };

  return (
    <>
      {HAZARD_LAYERS.map(({ id, tiles }) => (
        <Source
          key={id}
          id={id}
          type="raster"
          tiles={tiles as string[]}
          tileSize={512}
          minzoom={9}
          maxzoom={16}
          bounds={ROUTE_COVERAGE}
          attribution={NVE_ATTRIBUTION}
        >
          <Layer
            id={`${id}-raster`}
            type="raster"
            minzoom={9}
            layout={{ visibility: visible[id] ? "visible" : "none" }}
            paint={{ "raster-opacity": 0.5 }}
          />
        </Source>
      ))}
      {landformImage ? (
        <Source
          key={landformImage.url}
          id="route-landforms"
          type="image"
          url={landformImage.url}
          coordinates={landformImage.coordinates}
        >
          <Layer
            id="route-landforms-raster"
            type="raster"
            layout={{ visibility: active && toggles.landforms ? "visible" : "none" }}
            paint={{ "raster-opacity": 0.65 }}
          />
        </Source>
      ) : null}
      <Source id="route-lines" type="geojson" data={features}>
        <Layer
          id="route-reference"
          type="line"
          filter={["==", ["get", "kind"], "reference"]}
          paint={{
            "line-color": "#2b59c3",
            "line-width": 2.5,
            "line-opacity": 0.65,
            "line-dasharray": [2, 1.5],
          }}
        />
        <Layer
          id="route-failed-leg"
          type="line"
          filter={["==", ["get", "kind"], "failed"]}
          paint={{ "line-color": "#c44300", "line-width": 6, "line-opacity": 0.9 }}
        />
        <Layer
          id="route-line-casing"
          type="line"
          filter={["==", ["get", "selected"], true]}
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{ "line-color": "#ffffff", "line-width": 8, "line-opacity": 0.85 }}
        />
        <Layer
          id="route-line"
          type="line"
          filter={["==", ["get", "kind"], "route"]}
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": ["get", "color"],
            "line-width": ["case", ["get", "selected"], 5, 3],
            "line-opacity": ["case", ["get", "selected"], 1, 0.7],
          }}
        />
        <Layer
          id={ROUTE_HIT_LAYER_ID}
          type="line"
          filter={["==", ["get", "kind"], "route"]}
          paint={{ "line-color": "#000000", "line-width": 16, "line-opacity": 0 }}
        />
      </Source>
      <RoutePointMarkers planner={planner} active={active} />
      {hover ? (
        <Marker longitude={hover.lon} latitude={hover.lat} style={{ pointerEvents: "none" }}>
          <span className="block h-4 w-4 rounded-full border-2 border-app-fg bg-white shadow" />
        </Marker>
      ) : null}
    </>
  );
}

function RoutePointMarkers({ planner, active }: { planner: RoutePlanner; active: boolean }) {
  const { planPoints, pointLabels, failure, upload, movePoint } = planner;
  const blocked = new Set(failure?.blockedPoints.map((b) => b.index));
  return planPoints.map((p, i) => {
    const label = pointLabels[i]!;
    const color = blocked.has(i)
      ? "bg-red-600"
      : label === "Start"
        ? "bg-emerald-700"
        : label === "End"
          ? "bg-orange-700"
          : "bg-blue-700";
    return (
      <Marker
        key={i}
        longitude={p.lon}
        latitude={p.lat}
        draggable={active && !upload}
        onClick={(e) => e.originalEvent.stopPropagation()}
        onDragEnd={(e) => movePoint(i, { lat: e.lngLat.lat, lon: e.lngLat.lng })}
      >
        <span
          className={`block rounded-full border-2 border-white px-1.5 py-0.5 text-[10px] font-semibold text-white shadow ${color}`}
        >
          {label}
        </span>
      </Marker>
    );
  });
}
