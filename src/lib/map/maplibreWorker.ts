import { setWorkerUrl } from "maplibre-gl";

/**
 * MapLibre 6 ships its web worker as a separate ES module and finds it next to
 * `maplibre-gl.mjs` via `import.meta.url`. Webpack inlines that as a `file://`
 * path, so MapLibre ends up with an empty worker URL and the browser loads the
 * page HTML as the worker. GeoJSON sources (practice areas, draw preview, wind
 * arrows) then never render. Point MapLibre at the worker file that webpack
 * emits as a static asset instead.
 */
export function configureMaplibreWorker(): void {
  setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
}
