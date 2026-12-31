import { expect, test, type Page } from "@playwright/test";

import { blockOutside, createSession, deleteTestUsers, signIn } from "./account";

test.afterAll(deleteTestUsers);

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

async function openPicker(page: Page) {
  await page.goto("/map");
  await page.getByRole("tab", { name: "Map" }).click();
  await page.getByRole("button", { name: /^Basemap/ }).click();
  return page.getByRole("combobox").filter({ hasText: "Kartverket" });
}

test("the basemap follows the account", async ({ page, context, browser, baseURL }) => {
  const token = await createSession();
  await blockOutside(page);
  const saved = async () =>
    ((await (await page.request.get("/api/user/basemap")).json()) as { basemap: unknown }).basemap;

  // Picked before signing in: the account has none yet, so it takes this one.
  await (await openPicker(page)).selectOption("topo");
  await signIn(context, token, baseURL!);
  await expect(await openPicker(page)).toHaveValue("topo");
  await expect.poll(saved).toBe("topo");

  // Another browser shows it, instead of its own, and changes it.
  const second = await browser.newContext({ baseURL });
  const other = await second.newPage();
  await blockOutside(other);
  await (await openPicker(other)).selectOption("osm");
  await signIn(second, token, baseURL!);
  const otherPicker = await openPicker(other);
  await expect(otherPicker).toHaveValue("topo");
  await otherPicker.selectOption("swisstopo");
  await expect.poll(saved).toBe("swisstopo");
  await second.close();
  await expect(await openPicker(page)).toHaveValue("swisstopo");

  // A choice that could not be saved is kept and sent on the next visit.
  await page.route("**/api/user/basemap", (route) => route.abort());
  await (await openPicker(page)).selectOption("satellite");
  await page.unroute("**/api/user/basemap");
  await expect(await openPicker(page)).toHaveValue("satellite");
  await expect.poll(saved).toBe("satellite");
});
