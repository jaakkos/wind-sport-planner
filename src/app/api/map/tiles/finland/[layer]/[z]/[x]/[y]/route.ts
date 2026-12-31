import { NextResponse } from "next/server";
import { clipToFinland, finlandTilePlace, transparentTile } from "@/lib/map/finlandClip";
import { finlandApiKey, parseFinlandTile } from "@/lib/map/finlandTiles";

type Params = { layer: string; z: string; x: string; y: string };

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

function tileResponse(png: BodyInit) {
  return new Response(png, {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=604800" },
  });
}

/** Passes on one Finnish map tile, adding the API key on the server and cutting it at the border. */
export async function GET(req: Request, { params }: { params: Promise<Params> }) {
  const key = finlandApiKey();
  if (!key) return fail(404, "Finnish maps are not set up");
  // The key has a fair-use limit, so other websites cannot use this route for their maps.
  if (req.headers.get("sec-fetch-site") === "cross-site") return fail(403, "Forbidden");

  const tile = parseFinlandTile(await params);
  if (!tile) return fail(404, "No such tile");
  const { url, z, x, y } = tile;
  const place = finlandTilePlace(z, x, y);
  if (place === "outside") return tileResponse(new Uint8Array(await transparentTile()));

  try {
    const res = await fetch(url, {
      headers: { authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) return fail(404, "No such tile");
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) {
      console.error(`Finnish map tile failed: HTTP ${res.status}`);
      return fail(502, "Map service error");
    }
    const png = await res.arrayBuffer();
    if (place === "inside") return tileResponse(png);
    return tileResponse(new Uint8Array(await clipToFinland(png, z, x, y)));
  } catch {
    return fail(502, "Map service did not answer");
  }
}
