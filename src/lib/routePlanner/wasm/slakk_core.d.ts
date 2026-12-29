/* tslint:disable */
/* eslint-disable */

export class GridMeta {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    groundResolution: number;
    height: number;
    resolution: number;
    width: number;
    readonly bbox: Float64Array;
}

export function decode_hazards(rgba: Uint8Array | number[], width: number, height: number): any;

export function grid_meta(points_latlon: Float64Array | number[], resolution_m: number, corridor_m: number): GridMeta;

/**
 * Ridge/gully class per cell: -1 unknown, 0 other, 1 ridge, 2 gully.
 */
export function landform_classes(width: number, height: number, ground_resolution_m: number, elevations: Float32Array | number[]): any;

/**
 * Plan a route. `corridor_latlon` may be empty (corridor follows `points_latlon`).
 */
export function plan(width: number, height: number, resolution_m: number, ground_resolution_m: number, bbox_xmin: number, bbox_ymin: number, bbox_xmax: number, bbox_ymax: number, elevations: Float32Array | number[], steep: Uint8Array | number[], runout_class: Uint8Array | number[], slope: Float32Array | number[], points_latlon: Float64Array | number[], corridor_latlon: Float64Array | number[], options_json: string): any;

export function start(): void;

export function version(): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_get_gridmeta_groundResolution: (a: number) => number;
    readonly __wbg_get_gridmeta_height: (a: number) => number;
    readonly __wbg_get_gridmeta_resolution: (a: number) => number;
    readonly __wbg_get_gridmeta_width: (a: number) => number;
    readonly __wbg_gridmeta_free: (a: number, b: number) => void;
    readonly __wbg_set_gridmeta_groundResolution: (a: number, b: number) => void;
    readonly __wbg_set_gridmeta_height: (a: number, b: number) => void;
    readonly __wbg_set_gridmeta_resolution: (a: number, b: number) => void;
    readonly __wbg_set_gridmeta_width: (a: number, b: number) => void;
    readonly decode_hazards: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly grid_meta: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly gridmeta_bbox: (a: number) => [number, number];
    readonly landform_classes: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly plan: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number) => [number, number, number];
    readonly start: () => void;
    readonly version: () => [number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
