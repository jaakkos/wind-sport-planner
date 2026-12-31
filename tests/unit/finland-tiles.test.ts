import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/map/tiles/finland/[layer]/[z]/[x]/[y]/route";
import { finlandTilePlace } from "@/lib/map/finlandClip";
import { parseFinlandTile } from "@/lib/map/finlandTiles";
import sharp from "sharp";

const HELSINKI = { layer: "topo", z: "10", x: "582", y: "296" };
/** Tornio and Haparanda, with the border river between them. */
const TORNIO = { layer: "topo", z: "10", x: "580", y: "260" };
const get = (p = HELSINKI, headers?: HeadersInit) =>
  GET(new Request("http://localhost/tile", { headers }), { params: Promise.resolve(p) });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("parseFinlandTile", () => {
  it("puts the row before the column", () => {
    expect(parseFinlandTile(HELSINKI)?.url).toBe(
      "https://avoin-karttakuva.maanmittauslaitos.fi/avoin/wmts/1.0.0/maastokartta/default/WGS84_Pseudo-Mercator/10/296/582.png",
    );
  });

  it.each([
    { ...HELSINKI, layer: "ortokuva" },
    { ...HELSINKI, layer: "toString" },
    { ...HELSINKI, z: "19" },
    { ...HELSINKI, x: "../1" },
    { ...HELSINKI, x: "500" },
    { ...HELSINKI, y: "100" },
  ])("rejects %o", (tile) => {
    expect(parseFinlandTile(tile)).toBeNull();
  });
});

describe("GET /api/map/tiles/finland", () => {
  it("adds the key to the upstream request only", async () => {
    vi.stubEnv("MML_API_KEY", "secret");
    const upstream = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response("png", { headers: { "content-type": "image/png" } }),
    );
    vi.stubGlobal("fetch", upstream);

    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("max-age");
    const [url, init] = upstream.mock.calls[0]!;
    expect(url).not.toContain("secret");
    expect(new Headers(init.headers).get("authorization")).toBe(`Basic ${btoa("secret:")}`);
  });

  it("makes the Swedish side of a border tile see-through", async () => {
    vi.stubEnv("MML_API_KEY", "secret");
    const white = await sharp({
      create: { width: 256, height: 256, channels: 3, background: "#fff" },
    })
      .png()
      .toBuffer();
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(new Uint8Array(white), { headers: { "content-type": "image/png" } }),
    );
    const res = await get(TORNIO);
    const { data, info } = await sharp(await res.arrayBuffer())
      .raw()
      .toBuffer({ resolveWithObject: true });
    const alpha = (x: number, y: number) => data[(y * info.width + x) * info.channels + 3];
    expect(alpha(2, 128)).toBe(0);
    expect(alpha(253, 100)).toBe(255);
  });

  it("does not ask the service for tiles outside Finland", async () => {
    vi.stubEnv("MML_API_KEY", "secret");
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    expect((await get({ ...TORNIO, x: "570" })).status).toBe(200);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("answers 404 without a key and 403 to other websites", async () => {
    vi.stubEnv("MML_API_KEY", "");
    expect((await get()).status).toBe(404);
    vi.stubEnv("MML_API_KEY", "secret");
    expect((await get(HELSINKI, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  });

  it("does not let browsers keep a failed tile", async () => {
    vi.stubEnv("MML_API_KEY", "wrong");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("no", { status: 401 }));
    const res = await get();
    expect(res.status).toBe(502);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("finlandTilePlace", () => {
  it.each([
    ["Tampere", 13, 4636, 2309, "inside"],
    ["Luleå", 13, 4600, 2100, "outside"],
    ["the whole country", 4, 9, 4, "border"],
  ] as const)("knows where %s is", (_name, z, x, y, place) => {
    expect(finlandTilePlace(z, x, y)).toBe(place);
  });
});
