"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";

import {
  addAccountRoutes,
  deleteAccountRoute,
  fetchAccountRoutes,
  setAccountRoutePublic,
  updateAccountRoute,
} from "@/lib/routePlanner/client";
import {
  deleteSavedRoutes,
  listSavedRoutes,
  newestFirst,
  saveRoute,
  updateSavedRoute,
  withIdentity,
  type NewSavedRoute,
  type OwnRoute,
  type SavedRoute,
} from "@/lib/routePlanner/savedRoutes";

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Saved routes: in the account when signed in, otherwise in this browser.
 * Signing in moves the browser's routes to the account.
 */
export function useSavedRoutes() {
  const { data: session, status } = useSession();
  const userId = session?.user?.id ?? null;
  const [local, setLocal] = useState<SavedRoute[]>(() => listSavedRoutes());
  const [account, setAccount] = useState<OwnRoute[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Counts changes made here, so a list requested before one does not undo it. */
  const changesRef = useRef(0);

  useEffect(() => {
    if (!userId) return;
    let stale = false;
    const load = async () => {
      const before = changesRef.current;
      let problem: string | null = null;
      const pending = listSavedRoutes();
      if (pending.length) {
        try {
          await addAccountRoutes(pending);
          // Only after the account has them.
          setLocal(deleteSavedRoutes(pending.map((r) => r.id)));
        } catch (err) {
          problem = messageOf(err);
        }
      }
      let routes: OwnRoute[] | null = null;
      try {
        routes = await fetchAccountRoutes();
      } catch (err) {
        problem = messageOf(err);
      }
      if (stale) return;
      if (routes && changesRef.current === before) setAccount(routes);
      setError(problem);
      setLoadedFor(userId);
    };
    void load();
    // Pick up changes made on another device when coming back to this tab.
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stale = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId]);

  /** Browser routes stay listed until the account has them. */
  const routes = useMemo((): OwnRoute[] => {
    if (!userId) return local;
    if (loadedFor !== userId) return [];
    const inAccount = new Set(account.map((r) => r.id));
    return [...account, ...local.filter((r) => !inAccount.has(r.id))].sort(newestFirst);
  }, [userId, loadedFor, account, local]);

  /** Both return the stored route and where it is, and throw when it was not saved. */
  const add = useCallback(
    async (entry: NewSavedRoute) => {
      const route = withIdentity(entry);
      if (!userId) {
        setLocal(saveRoute(route));
        return { route, place: "this browser" };
      }
      await addAccountRoutes([route]);
      changesRef.current += 1;
      setAccount((prev) => [{ ...route, isPublic: false }, ...prev]);
      return { route, place: "your account" };
    },
    [userId],
  );

  const update = useCallback(
    async (id: string, entry: NewSavedRoute) => {
      const route = { ...withIdentity(entry), id };
      if (local.some((r) => r.id === id)) {
        setLocal(updateSavedRoute(route));
        return { route, place: "this browser" };
      }
      if (!userId) throw new Error("This route was deleted. Save it as a new one.");
      await updateAccountRoute(route);
      changesRef.current += 1;
      setAccount((prev) => {
        const isPublic = prev.some((r) => r.id === id && r.isPublic);
        return [{ ...route, isPublic }, ...prev.filter((r) => r.id !== id)];
      });
      return { route, place: "your account" };
    },
    [userId, local],
  );

  const setPublic = useCallback(async (id: string, isPublic: boolean) => {
    setError(null);
    try {
      await setAccountRoutePublic(id, isPublic);
      changesRef.current += 1;
      setAccount((prev) => prev.map((r) => (r.id === id ? { ...r, isPublic } : r)));
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);

  const remove = useCallback(
    async (id: string) => {
      setError(null);
      try {
        if (local.some((r) => r.id === id)) setLocal(deleteSavedRoutes([id]));
        if (!userId) return;
        await deleteAccountRoute(id);
        changesRef.current += 1;
        setAccount((prev) => prev.filter((r) => r.id !== id));
      } catch (err) {
        setError(messageOf(err));
      }
    },
    [userId, local],
  );

  return {
    routes,
    inAccount: userId !== null,
    loading: status === "loading" || (userId !== null && loadedFor !== userId),
    error,
    add,
    update,
    setPublic,
    remove,
  };
}
