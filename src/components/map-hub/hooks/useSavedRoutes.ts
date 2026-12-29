"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";

import {
  addAccountRoutes,
  deleteAccountRoute,
  fetchAccountRoutes,
} from "@/lib/routePlanner/client";
import {
  deleteSavedRoutes,
  listSavedRoutes,
  newestFirst,
  saveRoute,
  withIdentity,
  type NewSavedRoute,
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
  const [account, setAccount] = useState<SavedRoute[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let stale = false;
    const load = async () => {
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
      let routes: SavedRoute[] = [];
      try {
        routes = await fetchAccountRoutes();
      } catch (err) {
        problem = messageOf(err);
      }
      if (stale) return;
      setAccount(routes);
      setError(problem);
      setLoadedFor(userId);
    };
    void load();
    return () => {
      stale = true;
    };
  }, [userId]);

  /** Browser routes stay listed until the account has them. */
  const routes = useMemo(() => {
    if (!userId) return local;
    if (loadedFor !== userId) return [];
    const inAccount = new Set(account.map((r) => r.id));
    return [...account, ...local.filter((r) => !inAccount.has(r.id))].sort(newestFirst);
  }, [userId, loadedFor, account, local]);

  /** Returns where the route went, for the confirmation. Throws when it was not saved. */
  const save = useCallback(
    async (entry: NewSavedRoute): Promise<string> => {
      if (!userId) {
        setLocal(saveRoute(entry));
        return "this browser";
      }
      const route = withIdentity(entry);
      await addAccountRoutes([route]);
      setAccount((prev) => [route, ...prev]);
      return "your account";
    },
    [userId],
  );

  const remove = useCallback(
    async (id: string) => {
      setError(null);
      try {
        if (local.some((r) => r.id === id)) setLocal(deleteSavedRoutes([id]));
        if (!userId) return;
        await deleteAccountRoute(id);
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
    save,
    remove,
  };
}
