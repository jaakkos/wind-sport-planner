import { deflateSync, crc32 } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { writeArrayBuffer } from "geotiff";

/** Made-up terrain in place of the Kartverket and NVE downloads. */

function tileOf(url: string) {
  const q = new URL(url).searchParams;
  const [width, height] = q.get("size")!.split(",").map(Number) as [number, number];
  const bbox = q.get("bbox")!.split(",").map(Number) as [number, number, number, number];
  return { width, height, bbox };
}

async function elevationTiff(url: string): Promise<Buffer> {
  const { width, height, bbox } = tileOf(url);
  const values = new Float32Array(width * height);
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const x = bbox[0] + ((c + 0.5) / width) * (bbox[2] - bbox[0]);
      const y = bbox[3] - ((r + 0.5) / height) * (bbox[3] - bbox[1]);
      // Small hills, so that the line found is not straight.
      const hills = 25 * Math.sin(x / 300) * Math.cos(y / 300);
      values[r * width + c] = 500 + 80 * Math.sin(x / 2500) + 80 * Math.cos(y / 2500) + hills;
    }
  }
  const tiff = await writeArrayBuffer(values, {
    width,
    height,
    SampleFormat: [3],
    BitsPerSample: [32],
  });
  return Buffer.from(tiff as ArrayBuffer);
}

function transparentPng(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6], 8);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.alloc((width * 4 + 1) * height))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function mockMapData(page: Page) {
  const headers = { "access-control-allow-origin": "*" };
  const png = (width: number, height: number) => ({
    contentType: "image/png",
    headers,
    body: transparentPng(width, height),
  });
  // Everything outside the app itself: basemaps, relief, fonts.
  await page.route(/^https:\/\//, (route) => route.fulfill(png(256, 256)));
  await page.route(/hoydedata\.no/, async (route) =>
    route.fulfill({
      contentType: "image/tiff",
      headers,
      body: await elevationTiff(route.request().url()),
    }),
  );
  await page.route(/gis3\.nve\.no.*export/, (route) => {
    const { width, height } = tileOf(route.request().url());
    return route.fulfill(png(width, height));
  });
}

const shareLink = (pts: [number, number][]) =>
  `/map#s=u${Buffer.from(JSON.stringify({ v: 1, pts, set: { resolution: 10 } })).toString("base64url")}`;

const NORWAY: [number, number][] = [
  [69.6, 18.9],
  [69.606, 18.915],
];

test.describe("Route planner", () => {
  test("opens a shared route, plans it and saves it", async ({ page }) => {
    await mockMapData(page);
    await page.goto(shareLink(NORWAY));

    const points = page.getByRole("list", { name: "Route points" });
    await expect(points.getByRole("listitem")).toHaveCount(2);
    await page.getByRole("button", { name: "Plan route" }).click();
    await expect(page.getByRole("button", { name: "Plan again" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole("button", { name: /GPX/ }).first()).toBeVisible();

    const found = page.getByRole("list", { name: "Routes found" });
    const planned = await found.innerText();

    await page.getByRole("textbox", { name: "Save this route as" }).fill("Test ridge");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.reload();
    await page.getByRole("tab", { name: "Route" }).click();
    await page.getByRole("button", { name: "Open Test ridge" }).click();
    await expect(found).toHaveText(planned, { useInnerText: true });
  });

  test("adds points from map clicks", async ({ page }) => {
    await mockMapData(page);
    await page.goto(shareLink(NORWAY));
    const items = page.getByRole("list", { name: "Route points" }).getByRole("listitem");
    await expect(items).toHaveCount(2);
    await page.locator("canvas.maplibregl-canvas").click({ position: { x: 900, y: 150 } });
    await expect(items).toHaveCount(3);
    await page.getByRole("button", { name: "Remove End" }).click();
    await expect(items).toHaveCount(2);
  });

  test("plans to a ranked area", async ({ page }) => {
    await mockMapData(page);
    await page.route(/\/api\/forecast\/rank/, (route) =>
      route.fulfill({
        json: {
          at: "2026-01-01T12:00:00.000Z",
          sport: "kiteski",
          optimalWindHalfWidthDeg: 30,
          ranked: [
            {
              areaId: "area-1",
              name: "Test plateau",
              score: 80,
              centroid: { lat: 69.606, lng: 18.915 },
              wind: null,
              breakdown: {},
            },
          ],
        },
      }),
    );
    await page.goto("/map");
    await page.getByRole("button", { name: "Route here" }).click();
    const items = page.getByRole("list", { name: "Route points" }).getByRole("listitem");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("End");

    // Wait for the map to stop moving to the area.
    await page.waitForTimeout(1500);
    await page.locator("canvas.maplibregl-canvas").click({ position: { x: 900, y: 150 } });
    await expect(items).toHaveCount(2);
    await expect(items.last()).toContainText("69.60600, 18.91500");
    await page.getByRole("button", { name: "Plan route" }).click();
    await expect(page.getByRole("button", { name: "Plan again" })).toBeVisible();
  });
});
