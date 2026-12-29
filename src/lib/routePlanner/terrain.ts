import { fromArrayBuffer } from "geotiff";
import { NVE_EXPORT_URL } from "./sources";
import { getCachedTerrain, setCachedTerrain, type TerrainRasters } from "./terrainCache";
import type { Grid } from "./types";

/** Elevation (Kartverket) and hazard (NVE) downloads. Runs in the planner worker. */

const DTM_URL = "https://hoydedata.no/arcgis/rest/services/DTM/ImageServer/exportImage";

/** Kartverket truncates larger elevation tiles in the browser. */
const TILE_SIDE = 256;
const TILE_CONCURRENCY = 3;
const TILE_ATTEMPTS = 3;

/** Caps for the assembled grid, set by browser memory and search time. */
export const MAX_GRID_SIDE = 2500;
export const MAX_GRID_CELLS = 2_500_000;

export type Tile = {
  c0: number;
  r0: number;
  width: number;
  height: number;
  bbox: Grid["bbox"];
};

export function planTiles(grid: Pick<Grid, "bbox" | "width" | "height">): Tile[] {
  const { width, height } = grid;
  const [xmin, ymin, xmax, ymax] = grid.bbox;
  const dx = (xmax - xmin) / width;
  const dy = (ymax - ymin) / height;
  const tiles: Tile[] = [];
  for (let r0 = 0; r0 < height; r0 += TILE_SIDE) {
    for (let c0 = 0; c0 < width; c0 += TILE_SIDE) {
      const w = Math.min(TILE_SIDE, width - c0);
      const h = Math.min(TILE_SIDE, height - r0);
      tiles.push({
        c0,
        r0,
        width: w,
        height: h,
        bbox: [xmin + c0 * dx, ymax - (r0 + h) * dy, xmin + (c0 + w) * dx, ymax - r0 * dy],
      });
    }
  }
  return tiles;
}

function exportUrl(base: string, tile: Tile, params: Record<string, string>): string {
  return `${base}?${new URLSearchParams({
    bbox: tile.bbox.join(","),
    bboxSR: "3857",
    imageSR: "3857",
    size: `${tile.width},${tile.height}`,
    f: "image",
    ...params,
  })}`;
}

async function download(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.arrayBuffer();
}

async function fetchElevations(tile: Tile): Promise<Float32Array> {
  const buffer = await download(
    exportUrl(DTM_URL, tile, {
      format: "tiff",
      pixelType: "F32",
      interpolation: "RSP_BilinearInterpolation",
      renderingRule: JSON.stringify({ rasterFunction: "None" }),
    }),
  );
  const image = await (await fromArrayBuffer(buffer)).getImage();
  const band = (await image.readRasters())[0];
  if (
    image.getWidth() !== tile.width ||
    image.getHeight() !== tile.height ||
    typeof band === "number" ||
    !band ||
    band.length < tile.width * tile.height
  ) {
    throw new Error("incomplete elevation tile");
  }
  return Float32Array.from(band);
}

async function fetchHazards(tile: Tile): Promise<Uint8ClampedArray> {
  const buffer = await download(
    exportUrl(NVE_EXPORT_URL, tile, {
      format: "png32",
      transparent: "true",
      layers: "show:1,2,3,4",
    }),
  );
  const bitmap = await createImageBitmap(new Blob([buffer], { type: "image/png" }));
  try {
    if (bitmap.width !== tile.width || bitmap.height !== tile.height) {
      throw new Error("hazard tile has the wrong size");
    }
    const ctx = new OffscreenCanvas(tile.width, tile.height).getContext("2d");
    if (!ctx) throw new Error("this browser cannot decode images in the background");
    ctx.drawImage(bitmap, 0, 0);
    return ctx.getImageData(0, 0, tile.width, tile.height).data;
  } finally {
    bitmap.close();
  }
}

async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (err) {
      if (attempt >= TILE_ATTEMPTS) throw err;
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
}

function paste<T extends Float32Array | Uint8Array>(
  dest: T,
  destWidth: number,
  src: ArrayLike<number> & { subarray(a: number, b: number): ArrayLike<number> },
  tile: Tile,
  channels: number,
): void {
  const rowLength = tile.width * channels;
  for (let r = 0; r < tile.height; r++) {
    dest.set(
      src.subarray(r * rowLength, (r + 1) * rowLength),
      ((tile.r0 + r) * destWidth + tile.c0) * channels,
    );
  }
}

export async function fetchTerrain(
  grid: Grid,
  onProgress: (text: string) => void,
): Promise<TerrainRasters> {
  const { width, height } = grid;
  const key = `${grid.bbox.map((v) => v.toFixed(2)).join(",")}|${width}x${height}`;
  const cached = await getCachedTerrain(key);
  if (cached) return cached;

  const elevations = new Float32Array(width * height);
  const rgba = new Uint8Array(width * height * 4);
  const tiles = planTiles(grid);
  const queue = [...tiles];
  let done = 0;
  onProgress(`Loading terrain, 0 of ${tiles.length} tiles`);
  const runQueue = async () => {
    for (let tile = queue.shift(); tile; tile = queue.shift()) {
      const t = tile;
      const [z, hazards] = await Promise.all([
        withRetry(() => fetchElevations(t)),
        withRetry(() => fetchHazards(t)),
      ]);
      paste(elevations, width, z, t, 1);
      paste(rgba, width, hazards, t, 4);
      done += 1;
      onProgress(`Loading terrain, ${done} of ${tiles.length} tiles`);
    }
  };
  try {
    await Promise.all(Array.from({ length: TILE_CONCURRENCY }, runQueue));
  } catch (err) {
    throw new Error(`Terrain download failed: ${err instanceof Error ? err.message : err}`);
  }
  const rasters = { elevations, rgba };
  await setCachedTerrain(key, rasters);
  return rasters;
}
