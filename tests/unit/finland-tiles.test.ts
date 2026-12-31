import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/map/tiles/finland/[layer]/[z]/[x]/[y]/route";
import { finlandTileUrl } from "@/lib/map/finlandTiles";

const HELSINKI = { layer: "topo", z: "10", x: "582", y: "296" };
const get = (p = HELSINKI, headers?: HeadersInit) =>
  GET(new Request("http://localhost/tile", { headers }), { params: Promise.resolve(p) });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("finlandTileUrl", () => {
  it("puts the row before the column", () => {
    expect(finlandTileUrl(HELSINKI)).toBe(
      "https://avoin-karttakuva.maanmittauslaitos.fi/avoin/wmts/1.0.0/maastokartta/default/WGS84_Pseudo-Mercator/10/296/582.png",
    );
  });

  it.each([
    { ...HELSINKI, layer: "ortokuva" },
    { ...HELSINKI, layer: "toString" },
    { ...HELSINKI, z: "17" },
    { ...HELSINKI, x: "../1" },
    { ...HELSINKI, x: "500" },
    { ...HELSINKI, y: "100" },
  ])("rejects %o", (tile) => {
    expect(finlandTileUrl(tile)).toBeNull();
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
