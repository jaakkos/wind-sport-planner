import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addAccountRoutes,
  deleteAccountRoute,
  fetchAccountRoutes,
  updateAccountRoute,
} from "@/lib/routePlanner/client";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("account routes client", () => {
  it("lists, adds and deletes routes", async () => {
    fetchMock.mockImplementation(async () => Response.json({ routes: [] }));
    expect(await fetchAccountRoutes()).toEqual([]);
    await addAccountRoutes([]);
    await updateAccountRoute({
      id: "a b",
      name: "x",
      savedAt: "",
      distanceM: null,
      ascentM: null,
      pts: [],
      set: {},
      route: null,
    });
    await deleteAccountRoute("a/b");
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ["/api/routes", undefined],
      ["/api/routes", "POST"],
      ["/api/routes/a%20b", "PUT"],
      ["/api/routes/a%2Fb", "DELETE"],
    ]);
  });

  it("explains failures", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: "it is full." }, { status: 409 }));
    await expect(addAccountRoutes([])).rejects.toThrow(
      "Could not save to your account: it is full.",
    );
    fetchMock.mockResolvedValueOnce(Response.json({ error: "Unauthorized" }, { status: 401 }));
    await expect(fetchAccountRoutes()).rejects.toThrow("sign in again");
    fetchMock.mockResolvedValueOnce(new Response("oops", { status: 500 }));
    await expect(deleteAccountRoute("a")).rejects.toThrow("HTTP 500");
  });
});
