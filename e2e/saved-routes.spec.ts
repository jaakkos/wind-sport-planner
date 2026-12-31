import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { Client } from "pg";

/** Saved routes in the account. Signs in by adding a session to the test database. */

const db = () => new Client({ connectionString: process.env.DATABASE_URL });
const userIds: string[] = [];

async function createSession(): Promise<string> {
  const userId = `e2e-${randomUUID()}`;
  const token = randomUUID();
  userIds.push(userId);
  const client = db();
  await client.connect();
  await client.query(`INSERT INTO "User" (id, email) VALUES ($1, $2)`, [
    userId,
    `${userId}@example.test`,
  ]);
  await client.query(
    `INSERT INTO "Session" (id, "sessionToken", "userId", expires) VALUES ($1, $2, $3, now() + interval '1 hour')`,
    [randomUUID(), token, userId],
  );
  await client.end();
  return token;
}

const signIn = (context: BrowserContext, token: string, baseURL: string) =>
  context.addCookies([{ name: "authjs.session-token", value: token, url: baseURL }]);

const blockOutside = (page: Page) => page.route(/^https:\/\//, (route) => route.abort());

const plan = { v: 1, pts: [[69.6, 18.9], [69.606, 18.915]], set: {} };
const shareLink = `/map#s=u${Buffer.from(JSON.stringify(plan)).toString("base64url")}`;

async function saveAs(page: Page, name: string) {
  await page.getByRole("textbox", { name: "Save this route as" }).fill(name);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: `Open ${name}` })).toBeVisible();
}

async function openSavedRoutes(page: Page) {
  await page.goto("/map");
  await page.getByRole("tab", { name: "Route" }).click();
}

test.afterAll(async () => {
  const client = db();
  await client.connect();
  await client.query(`DELETE FROM "User" WHERE id = ANY($1)`, [userIds]);
  await client.end();
});

test("saved routes follow the account", async ({ page, context, browser, baseURL }) => {
  const token = await createSession();
  await blockOutside(page);

  // Signed out: the route stays in this browser.
  await page.goto(shareLink);
  await saveAs(page, "From the browser");
  await expect(page.getByText("Saved routes stay in this browser.")).toBeVisible();

  // Signing in moves it to the account.
  await signIn(context, token, baseURL!);
  await page.goto("about:blank");
  await page.goto(shareLink);
  await expect(page.getByText("Saved in your account")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open From the browser" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("fjelllift.route.saved"))).toBe("[]");
  await saveAs(page, "From the account");

  // Another browser on the same account sees both and can delete one.
  const second = await browser.newContext({ baseURL });
  await signIn(second, token, baseURL!);
  const other = await second.newPage();
  await blockOutside(other);
  await openSavedRoutes(other);
  await other.getByRole("button", { name: "Open From the account" }).click();
  await expect(
    other.getByRole("list", { name: "Route points" }).getByRole("listitem"),
  ).toHaveCount(2);
  other.on("dialog", (dialog) => void dialog.accept());
  await other.getByRole("button", { name: "Delete From the browser" }).click();
  await expect(other.getByRole("button", { name: "Open From the browser" })).toHaveCount(0);
  await second.close();

  await openSavedRoutes(page);
  await expect(page.getByRole("button", { name: "Open From the account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open From the browser" })).toHaveCount(0);
});

for (const signedIn of [true, false]) {
  test(`edits a saved route ${signedIn ? "in the account" : "in the browser"}`, async ({
    page,
    context,
    baseURL,
  }) => {
    if (signedIn) await signIn(context, await createSession(), baseURL!);
    await blockOutside(page);
    page.on("dialog", (dialog) => void dialog.accept());
    await page.goto(shareLink);
    const points = page.getByRole("list", { name: "Route points" }).getByRole("listitem");
    const list = page.getByRole("list", { name: "Saved routes" }).getByRole("listitem");
    const name = page.getByRole("textbox", { name: "Name", exact: true });
    const saveChanges = page.getByRole("button", { name: "Save changes" });
    await saveAs(page, "Ridge");
    await expect(saveChanges).toBeDisabled();

    // Change the points and the name, and save over it.
    await page.locator("canvas.maplibregl-canvas").click({ position: { x: 900, y: 150 } });
    await expect(points).toHaveCount(3);
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await name.fill("Ridge, longer");
    await saveChanges.click();
    await expect(page.getByText("All changes saved")).toBeVisible();
    await expect(list).toHaveCount(1);

    await openSavedRoutes(page);
    await page.getByRole("button", { name: "Open Ridge, longer" }).click();
    await expect(points).toHaveCount(3);
    await expect(saveChanges).toBeDisabled();

    // Save a changed copy, and check that the first one is untouched.
    await page.getByRole("button", { name: "Remove Via 1" }).click();
    await name.fill("Ridge, short");
    await page.getByRole("button", { name: "Save as new" }).click();
    await expect(list).toHaveCount(2);
    await page.getByRole("button", { name: "Open Ridge, longer" }).click();
    await expect(points).toHaveCount(3);

    // Starting over must not leave the old route open for saving.
    await page.getByRole("button", { name: "Start over" }).click();
    await expect(saveChanges).toHaveCount(0);
  });
}

test("saved routes are private to their owner", async ({ playwright, baseURL }) => {
  const requestAs = async (token?: string) =>
    playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: token ? { cookie: `authjs.session-token=${token}` } : {},
    });
  const owner = await requestAs(await createSession());
  const stranger = await requestAs(await createSession());
  const nobody = await requestAs();
  const route = { ...plan, id: randomUUID(), name: "Mine", savedAt: new Date().toISOString() };

  for (let i = 0; i < 2; i++) {
    expect((await owner.post("/api/routes", { data: { routes: [route] } })).status()).toBe(200);
  }
  const names = async (as: typeof owner) =>
    ((await (await as.get("/api/routes")).json()) as { routes: { name: string }[] }).routes.map(
      (r) => r.name,
    );
  expect(await names(owner)).toEqual(["Mine"]);
  expect(await names(stranger)).toEqual([]);
  await stranger.delete(`/api/routes/${route.id}`);
  const renamed = { ...route, name: "Taken" };
  expect((await stranger.put(`/api/routes/${route.id}`, { data: renamed })).status()).toBe(404);
  expect(await names(owner)).toEqual(["Mine"]);

  expect((await nobody.get("/api/routes")).status()).toBe(401);
  expect((await nobody.post("/api/routes", { data: { routes: [route] } })).status()).toBe(401);
  expect((await nobody.put(`/api/routes/${route.id}`, { data: route })).status()).toBe(401);
  expect((await nobody.delete(`/api/routes/${route.id}`)).status()).toBe(401);
  expect((await owner.post("/api/routes", { data: { routes: [{ name: "x" }] } })).status()).toBe(400);
  const many = Array.from({ length: 100 }, () => ({ ...route, id: randomUUID() }));
  expect((await owner.post("/api/routes", { data: { routes: many } })).status()).toBe(409);
});

test("a public route can be opened and copied without an account", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const name = `Open to all ${randomUUID().slice(0, 8)}`;
  await signIn(context, await createSession(), baseURL!);
  await blockOutside(page);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto(shareLink);
  await saveAs(page, name);
  await page.getByRole("button", { name: `Make ${name} public` }).click();
  await expect(page.getByRole("button", { name: `Make ${name} private` })).toBeVisible();

  const second = await browser.newContext({ baseURL });
  const visitor = await second.newPage();
  await blockOutside(visitor);
  await openSavedRoutes(visitor);
  await visitor.getByRole("button", { name: `Open public route ${name}` }).click();
  await expect(
    visitor.getByRole("list", { name: "Route points" }).getByRole("listitem"),
  ).toHaveCount(2);
  await saveAs(visitor, "My copy");

  await page.getByRole("button", { name: `Make ${name} private` }).click();
  await expect(page.getByRole("button", { name: `Make ${name} public` })).toBeVisible();
  const reloaded = visitor.waitForResponse("**/api/public-routes");
  await openSavedRoutes(visitor);
  await reloaded;
  await expect(visitor.getByText("Loading public routes")).toHaveCount(0);
  await expect(visitor.getByRole("button", { name: "Open My copy" })).toBeVisible();
  await expect(visitor.getByRole("button", { name: `Open public route ${name}` })).toHaveCount(0);
  await second.close();
});
