import { NextResponse } from "next/server";

import { auth } from "@/auth";
import db from "@/lib/prisma";
import type { PublicRouteSummary } from "@/lib/routePlanner/savedRoutes";

const MAX_LISTED = 200;

/** Public routes of other people, newest first. Open to everyone, and never says whose they are. */
export async function GET() {
  const userId = (await auth())?.user?.id ?? null;
  const rows = await db.orm.public.SavedRoute.where((r) => r.publicId.isNotNull())
    .with((q) => userId !== null && q.where((r) => r.userId.neq(userId)))
    .select("publicId", "name", "distanceM", "ascentM", "savedAt")
    .orderBy((r) => r.savedAt.desc())
    .limit(MAX_LISTED)
    .all();
  const routes = rows.flatMap(({ publicId, savedAt, ...row }): PublicRouteSummary[] =>
    publicId === null ? [] : [{ ...row, publicId, savedAt: savedAt.toISOString() }],
  );
  return NextResponse.json({ routes });
}
