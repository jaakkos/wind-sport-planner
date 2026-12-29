import { sanitizeBlob, type RouteBlob } from "./routeBlob";

/**
 * Share links keep the whole plan in the URL hash: #s=<g|u><base64url>, where
 * g is gzipped JSON and u is plain JSON. Slakk links use the same format, so
 * they open here once the address is changed to this site's /map.
 */

const SHARE_VERSION = 1;
export const SHARE_MAX_CHARS = 120_000;
/** A few kB of gzip can expand without limit, so stop reading past this. */
const MAX_JSON_BYTES = 5_000_000;

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function gzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"))
    .getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.length;
    if (size > MAX_JSON_BYTES) {
      await reader.cancel();
      throw new Error("too large");
    }
    chunks.push(part.value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

export async function encodeShare(blob: RouteBlob): Promise<string> {
  const json = JSON.stringify({ v: SHARE_VERSION, ...blob, route: blob.route ?? undefined });
  return `g${toBase64Url(await gzip(new TextEncoder().encode(json)))}`;
}

export async function decodeShare(payload: string): Promise<RouteBlob> {
  let parsed: unknown;
  try {
    const bytes = fromBase64Url(payload.slice(1));
    const plain = payload[0] === "g" ? await gunzip(bytes) : bytes;
    parsed = JSON.parse(new TextDecoder().decode(plain));
  } catch {
    throw new Error("This share link is damaged or incomplete.");
  }
  const blob = sanitizeBlob(parsed);
  if (!blob) throw new Error("This share link has no route in it.");
  return blob;
}

export function sharePayloadFromHash(hash: string): string | null {
  return /^#s=([gu][A-Za-z0-9_-]+)$/.exec(hash)?.[1] ?? null;
}
