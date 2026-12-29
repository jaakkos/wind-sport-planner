/** Raster preparation before a search: slope and hazard cushions. */

/** Slope in degrees by central differences, one-sided at the edges. */
export function slopeDegrees(
  elevations: Float32Array,
  width: number,
  height: number,
  gs: number,
): Float32Array {
  const out = new Float32Array(width * height);
  const z = (r: number, c: number) => {
    const v = elevations[r * width + c]!;
    return Number.isFinite(v) ? v : 0;
  };
  for (let r = 0; r < height; r++) {
    const r0 = Math.max(0, r - 1);
    const r1 = Math.min(height - 1, r + 1);
    for (let c = 0; c < width; c++) {
      const c0 = Math.max(0, c - 1);
      const c1 = Math.min(width - 1, c + 1);
      const dzdy = r1 > r0 ? (z(r1, c) - z(r0, c)) / ((r1 - r0) * gs) : 0;
      const dzdx = c1 > c0 ? (z(r, c1) - z(r, c0)) / ((c1 - c0) * gs) : 0;
      out[r * width + c] = (Math.atan(Math.hypot(dzdy, dzdx)) * 180) / Math.PI;
    }
  }
  return out;
}

/** Spread the highest class within `radius` cells (square neighbourhood). */
export function dilateMax(
  values: Uint8Array,
  width: number,
  height: number,
  radius: number,
): Uint8Array {
  let cur = values.slice();
  // A square maximum separates into a row pass and a column pass.
  for (let pass = 0; pass < radius; pass++) {
    const rows = new Uint8Array(cur.length);
    for (let r = 0; r < height; r++) {
      const off = r * width;
      for (let c = 0; c < width; c++) {
        let m = cur[off + c]!;
        if (c > 0) m = Math.max(m, cur[off + c - 1]!);
        if (c < width - 1) m = Math.max(m, cur[off + c + 1]!);
        rows[off + c] = m;
      }
    }
    const next = new Uint8Array(cur.length);
    for (let i = 0; i < next.length; i++) {
      let m = rows[i]!;
      if (i >= width) m = Math.max(m, rows[i - width]!);
      if (i + width < next.length) m = Math.max(m, rows[i + width]!);
      next[i] = m;
    }
    cur = next;
  }
  return cur;
}
