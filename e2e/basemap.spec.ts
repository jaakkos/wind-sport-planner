import { expect, test } from "@playwright/test";

test("switches to a national basemap and remembers it", async ({ page }) => {
  // No real tiles: only which service the map asks matters here.
  const tiles: string[] = [];
  await page.route(/^https:\/\//, (route) => {
    tiles.push(route.request().url());
    return route.abort();
  });
  const asked = (part: string) => () => tiles.some((url) => url.includes(part));

  await page.goto("/map");
  await page.getByRole("tab", { name: "Map" }).click();
  const section = page.getByRole("button", { name: /^Basemap/ });
  await section.click();
  const picker = page.getByRole("combobox").filter({ hasText: "Kartverket" });
  await expect(picker).toHaveValue("hybrid");

  await picker.selectOption("kartverket_raster");
  await expect.poll(asked("cache.kartverket.no/v1/wmts/1.0.0/toporaster/")).toBe(true);

  tiles.length = 0;
  await page.reload();
  await page.getByRole("tab", { name: "Map" }).click();
  await expect(section).toContainText("Norway hiking map");
  await section.click();
  await expect(picker).toHaveValue("kartverket_raster");
  await expect.poll(asked("cache.kartverket.no/v1/wmts/1.0.0/toporaster/")).toBe(true);
});

test("asks our own server for the Finnish maps", async ({ page }) => {
  await page.route(/^https:\/\//, (route) => route.abort());
  const tiles: string[] = [];
  await page.route("**/api/map/tiles/**", (route) => {
    tiles.push(route.request().url());
    return route.abort();
  });

  await page.goto("/map");
  await page.getByRole("tab", { name: "Map" }).click();
  await page.getByRole("button", { name: /^Basemap/ }).click();
  const picker = page.getByRole("combobox").filter({ hasText: "Kartverket" });
  await picker.selectOption("finland_topo");
  await expect.poll(() => tiles.some((u) => u.includes("/finland/topo/"))).toBe(true);
});
