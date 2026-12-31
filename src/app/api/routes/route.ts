import { not } from "@prisma/orm-postgres/orm-client";
import { NextResponse } from "next/server";

import { isErrorResponse, parseJsonBody, requireUserSession } from "@/lib/api/handler";
import db from "@/lib/prisma";
import { sanitizeBlob } from "@/lib/routePlanner/routeBlob";
import {
  addRoutesSchema,
  MAX_ACCOUNT_ROUTES,
  savedRouteColumns,
} from "@/lib/routePlanner/savedRouteSchema";
import type { OwnRoute } from "@/lib/routePlanner/savedRoutes";

export async function GET() {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const rows = await db.orm.public.SavedRoute.where({ userId: session.userId })
    .orderBy((r) => r.savedAt.desc())
    .all();
  const routes = rows.flatMap((row): OwnRoute[] => {
    const blob = sanitizeBlob(row.plan);
    if (!blob) return [];
    const { id, name, distanceM, ascentM } = row;
    const savedAt = row.savedAt.toISOString();
    return [{ ...blob, id, name, savedAt, distanceM, ascentM, isPublic: row.publicId !== null }];
  });
  return NextResponse.json({ routes });
}

/** Adds routes. One that is already saved is left as it is, so a retry is harmless. */
export async function POST(req: Request) {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const body = await parseJsonBody(req, addRoutesSchema);
  if (isErrorResponse(body)) return body;

  const { userId } = session;
  const { routes } = body.data;
  const { others } = await db.orm.public.SavedRoute.where({ userId })
    .where((r) => not(r.id.in(routes.map((route) => route.id))))
    .aggregate((a) => ({ others: a.count() }));
  if (others + routes.length > MAX_ACCOUNT_ROUTES) {
    return NextResponse.json(
      { error: `an account holds ${MAX_ACCOUNT_ROUTES} routes. Delete some first.` },
      { status: 409 },
    );
  }

  await db.orm.public.SavedRoute.createAndCount(
    routes.map((route) => ({ ...savedRouteColumns(route), id: route.id, userId })),
    { onConflict: "skip" },
  );
  return NextResponse.json({ ok: true });
}
