import type { AdapterAccount } from "next-auth/adapters";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** Runs the sign-in storage and the API routes against a real, migrated database. */
const url = process.env.TEST_DATABASE_URL;

let signedInAs: string | null = null;
vi.mock("@/auth", () => ({
  auth: async () => (signedInAs ? { user: { id: signedInAs } } : null),
}));
vi.mock("@/lib/weather/providers/openMeteo", () => ({
  openMeteoProvider: {
    id: "open-meteo",
    fetchHistoricalSnapshot: async (_lat: number, _lng: number, at: Date) => ({
      data: { windDirDeg: 200, windSpeedMs: 7.5, gustMs: null, observedAt: at },
    }),
  },
}));

const run = `${Date.now()}`;
const req = (method = "GET", body?: unknown, query = "") =>
  new Request(`http://localhost/api${query}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const polygon = {
  type: "Polygon",
  coordinates: [[[25, 60], [25.1, 60], [25.1, 60.1], [25, 60]]],
};

describe.skipIf(!url)("database", () => {
  let db: (typeof import("@/lib/prisma"))["default"];
  let adapter: Required<(typeof import("@/lib/authAdapter"))["authAdapter"]>;
  let owner = "";
  let other = "";

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = (await import("@/lib/prisma")).default;
    adapter = (await import("@/lib/authAdapter")).authAdapter as typeof adapter;
    const make = (name: string) =>
      adapter.createUser({ id: "ignored", email: `${name}-${run}@example.com`, emailVerified: null });
    owner = (await make("Owner")).id;
    other = (await make("Other")).id;
  });

  afterAll(async () => {
    await db.orm.public.User.where((u) => u.id.in([owner, other])).deleteAndCount();
    await db.close();
  });

  describe("sign-in storage", () => {
    it("finds a user by email whatever the case, and updates only the given fields", async () => {
      const found = await adapter.getUserByEmail(`OWNER-${run}@EXAMPLE.com`);
      expect(found).toMatchObject({ id: owner, email: `Owner-${run}@example.com` });
      const at = new Date("2026-07-01T12:00:00.000Z");
      await adapter.updateUser({ id: owner, name: "Owner" });
      const updated = await adapter.updateUser({ id: owner, name: undefined, emailVerified: at });
      expect(updated).toMatchObject({ name: "Owner", emailVerified: at });
      expect(await adapter.getUser(owner)).toEqual(updated);
      expect(await adapter.getUser("missing")).toBeNull();
      await expect(adapter.updateUser({ id: "missing", name: "x" })).rejects.toThrow();
    });

    it("refuses a second account for the same email", async () => {
      await expect(
        adapter.createUser({ id: "x", email: `owner-${run}@example.com`, emailVerified: null }),
      ).rejects.toThrow();
    });

    it("lets a magic-link token be used once, also when two requests race", async () => {
      const token = { identifier: `owner-${run}@example.com`, token: `t-${run}` };
      const expires = new Date("2030-01-01T00:00:00.000Z");
      await adapter.createVerificationToken({ ...token, expires });
      expect(await adapter.useVerificationToken({ ...token, identifier: "someone@else" })).toBeNull();
      const used = await Promise.all(
        Array.from({ length: 5 }, () => adapter.useVerificationToken(token)),
      );
      expect(used.filter(Boolean)).toEqual([{ ...token, expires }]);
    });

    it("creates, reads, extends and deletes a session", async () => {
      const sessionToken = `s-${run}`;
      const expires = new Date("2030-01-01T00:00:00.000Z");
      await adapter.createSession({ sessionToken, userId: owner, expires });
      const read = await adapter.getSessionAndUser(sessionToken);
      expect(read?.session).toMatchObject({ sessionToken, userId: owner, expires });
      expect(read?.user.id).toBe(owner);
      const later = new Date("2031-01-01T00:00:00.000Z");
      expect(await adapter.updateSession({ sessionToken, expires: later })).toMatchObject({
        userId: owner,
        expires: later,
      });
      await adapter.deleteSession(sessionToken);
      await adapter.deleteSession(sessionToken);
      expect(await adapter.getSessionAndUser(sessionToken)).toBeNull();
    });

    it("links an account to a user", async () => {
      const key = { provider: "test", providerAccountId: run };
      await adapter.linkAccount({ ...key, userId: owner, type: "oauth" } as AdapterAccount);
      expect((await adapter.getUserByAccount(key))?.id).toBe(owner);
      expect(await adapter.getUserByAccount({ ...key, provider: "none" })).toBeNull();
    });
  });

  describe("API routes", () => {
    it("keeps practice areas to their owner unless shared", async () => {
      const areas = await import("@/app/api/practice-areas/route");
      const area = await import("@/app/api/practice-areas/[id]/route");
      const bundle = await import("@/app/api/map/bundle/route");
      const experiences = await import("@/app/api/experiences/route");
      const experience = await import("@/app/api/experiences/[id]/route");
      const visibleIds = async (sport = "kiteski") => {
        const body = await (await bundle.GET(req("GET", undefined, `?activeSport=${sport}`))).json();
        return body.practiceAreas.features.map((f: { id: string }) => f.id) as string[];
      };

      signedInAs = owner;
      const made = await (
        await areas.POST(
          req("POST", { geojson: polygon, sports: ["kiteski"], name: " Lake ", windSectors: [[10, 90]] }),
        )
      ).json();
      expect(made).toMatchObject({
        userId: owner,
        name: "Lake",
        geojson: polygon,
        sports: ["kiteski"],
        labelPreset: "other",
        windSectors: [[10, 90]],
        optimalWindFromDeg: null,
        isPublic: false,
      });
      expect(await (await areas.GET()).json()).toEqual([made]);
      expect(await visibleIds()).toContain(made.id);
      expect(await visibleIds("kitesurf")).not.toContain(made.id);

      const log = { practiceAreaId: made.id, sport: "kiteski", occurredAt: "2026-01-02T10:00:00.000Z", sessionSuitability: "ideal" };
      signedInAs = other;
      expect(await visibleIds()).not.toContain(made.id);
      expect((await experiences.POST(req("POST", log))).status).toBe(404);
      expect((await area.PATCH(req("PATCH", { name: "Mine" }), params(made.id))).status).toBe(404);
      expect((await area.DELETE(req("DELETE"), params(made.id))).status).toBe(404);

      signedInAs = owner;
      const patched = await (
        await area.PATCH(
          req("PATCH", { windSectors: null, optimalWindFromDeg: 370, isPublic: true }),
          params(made.id),
        )
      ).json();
      expect(patched).toEqual({ ...made, windSectors: null, optimalWindFromDeg: 10, isPublic: true });

      signedInAs = null;
      expect(await visibleIds()).toContain(made.id);
      signedInAs = other;
      const { experience: logged } = await (await experiences.POST(req("POST", log))).json();
      expect(logged).toMatchObject({
        ...log,
        practiceAreaName: "Lake",
        windDirDeg: 200,
        windSpeedMs: 7.5,
        gustMs: null,
        weatherObservedAt: log.occurredAt,
      });
      await experiences.POST(req("POST", { ...log, occurredAt: "2026-01-03T10:00:00.000Z" }));
      const list = await (await experiences.GET(req("GET", undefined, "?sport=kiteski"))).json();
      expect(list.experiences).toHaveLength(2);
      expect(list.experiences[1]).toEqual(logged);
      expect((await (await experiences.GET(req("GET", undefined, "?sport=kitesurf"))).json()).experiences).toEqual([]);

      signedInAs = owner;
      expect((await experience.DELETE(req("DELETE"), params(logged.id))).status).toBe(404);
      signedInAs = other;
      expect((await experience.DELETE(req("DELETE"), params(logged.id))).status).toBe(200);

      signedInAs = owner;
      expect((await area.DELETE(req("DELETE"), params(made.id))).status).toBe(200);
      signedInAs = other;
      expect((await (await experiences.GET(req())).json()).experiences).toEqual([]);
    });

    it("saves routes once, replaces and deletes only the owner's", async () => {
      const routes = await import("@/app/api/routes/route");
      const route = await import("@/app/api/routes/[id]/route");
      const plan = { pts: [[25, 60], [25.1, 60.1]], set: {}, route: null, distanceM: 1200, ascentM: null };
      const saved = (id: string, name: string, savedAt: string) => ({ ...plan, id, name, savedAt });
      const names = async () =>
        (await (await routes.GET()).json()).routes.map((r: { name: string }) => r.name);

      signedInAs = owner;
      const a = saved("a", "A", "2026-01-01T00:00:00.000Z");
      const b = saved("b", "B", "2026-01-02T00:00:00.000Z");
      expect((await routes.POST(req("POST", { routes: [a] }))).status).toBe(200);
      expect((await routes.POST(req("POST", { routes: [{ ...a, name: "A again" }, b] }))).status).toBe(200);
      expect(await names()).toEqual(["B", "A"]);

      const many = Array.from({ length: 99 }, (_, i) => saved(`m${i}`, "M", a.savedAt));
      expect((await routes.POST(req("POST", { routes: many }))).status).toBe(409);

      signedInAs = other;
      expect((await route.PUT(req("PUT", a), params("a"))).status).toBe(404);
      await route.DELETE(req("DELETE"), params("a"));
      expect(await names()).toEqual([]);

      signedInAs = owner;
      expect((await route.PUT(req("PUT", { ...a, name: "A2" }), params("a"))).status).toBe(200);
      expect(await names()).toEqual(["B", "A2"]);
      expect((await route.DELETE(req("DELETE"), params("b"))).status).toBe(200);
      expect(await names()).toEqual(["A2"]);
    });

    it("shows a route to other people only while it is public", async () => {
      const routes = await import("@/app/api/routes/route");
      const route = await import("@/app/api/routes/[id]/route");
      const publicRoutes = await import("@/app/api/public-routes/route");
      const publicRoute = await import("@/app/api/public-routes/[publicId]/route");
      const plan = { pts: [[25, 60], [25.1, 60.1]], set: {}, route: null, distanceM: 900, ascentM: 80 };
      const mine = { ...plan, id: "pub", name: `Public ${run}`, savedAt: "2026-01-01T00:00:00.000Z" };
      const listed = async () =>
        (await (await publicRoutes.GET()).json()).routes.filter((r: { name: string }) => r.name.endsWith(run));
      const setPublic = (isPublic: unknown) => route.PATCH(req("PATCH", { isPublic }), params("pub"));
      const read = (publicId: string) =>
        publicRoute.GET(req(), { params: Promise.resolve({ publicId }) });
      const isPublic = async () =>
        (await (await routes.GET()).json()).routes.find((r: { id: string }) => r.id === "pub").isPublic;

      signedInAs = owner;
      await routes.POST(req("POST", { routes: [{ ...mine, isPublic: true, publicId: "chosen" }] }));
      expect(await isPublic()).toBe(false);
      signedInAs = null;
      expect(await listed()).toEqual([]);
      expect((await read("pub")).status).toBe(404);
      expect((await setPublic(true)).status).toBe(401);
      signedInAs = other;
      expect((await setPublic(true)).status).toBe(404);

      signedInAs = owner;
      expect((await setPublic("yes")).status).toBe(400);
      expect((await setPublic(true)).status).toBe(200);
      expect(await isPublic()).toBe(true);
      expect(await listed()).toEqual([]);
      // Saving changes keeps it public.
      const renamed = { ...mine, name: `Renamed ${run}` };
      expect((await route.PUT(req("PUT", renamed), params("pub"))).status).toBe(200);

      let publicId = "";
      for (const viewer of [other, null]) {
        signedInAs = viewer;
        const list = await listed();
        expect(list).toEqual([
          { publicId: expect.any(String), name: renamed.name, savedAt: mine.savedAt, distanceM: 900, ascentM: 80 },
        ]);
        publicId = list[0].publicId;
        const body = await (await read(publicId)).json();
        expect(body).toEqual({ route: { pts: plan.pts, set: expect.any(Object), route: null } });
      }

      signedInAs = owner;
      expect((await setPublic(false)).status).toBe(200);
      signedInAs = null;
      expect(await listed()).toEqual([]);
      expect((await read(publicId)).status).toBe(404);
    });

    it("stores and clears ranking preferences", async () => {
      const prefs = await import("@/app/api/user/ranking-preferences/route");
      signedInAs = owner;
      const set = await (await prefs.PATCH(req("PATCH", { kiteski: { directionEmphasis: 0.5 } }))).json();
      expect(set.doc).toEqual({ kiteski: { directionEmphasis: 0.5 } });
      expect((await (await prefs.GET()).json()).doc).toEqual(set.doc);
      await prefs.PATCH(req("PATCH", { kiteski: null }));
      expect((await (await prefs.GET()).json()).doc).toBeNull();
    });

    it("keeps each user's basemap", async () => {
      const basemap = await import("@/app/api/user/basemap/route");
      const saved = async () => (await (await basemap.GET()).json()).basemap;
      signedInAs = owner;
      expect(await saved()).toBeNull();
      expect((await basemap.PUT(req("PUT", { basemap: "kartverket" }))).status).toBe(200);
      expect((await basemap.PUT(req("PUT", { basemap: "nope" }))).status).toBe(400);
      expect(await saved()).toBe("kartverket");
      signedInAs = other;
      expect(await saved()).toBeNull();
      signedInAs = null;
      expect((await basemap.GET()).status).toBe(401);
      expect((await basemap.PUT(req("PUT", { basemap: "osm" }))).status).toBe(401);
    });
  });
});
