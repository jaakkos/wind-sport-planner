import { NextResponse } from "next/server";

import { isErrorResponse, parseJsonBody, requireUserSession } from "@/lib/api/handler";
import prisma from "@/lib/prisma";
import { sanitizeBlob } from "@/lib/routePlanner/routeBlob";
import {
  addRoutesSchema,
  MAX_ACCOUNT_ROUTES,
  savedRouteColumns,
} from "@/lib/routePlanner/savedRouteSchema";
import type { SavedRoute } from "@/lib/routePlanner/savedRoutes";

export async function GET() {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const rows = await prisma.savedRoute.findMany({
    where: { userId: session.userId },
    orderBy: { savedAt: "desc" },
  });
  const routes = rows.flatMap((row): SavedRoute[] => {
    const blob = sanitizeBlob(row.plan);
    if (!blob) return [];
    const { id, name, distanceM, ascentM } = row;
    return [{ ...blob, id, name, savedAt: row.savedAt.toISOString(), distanceM, ascentM }];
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
  const others = await prisma.savedRoute.count({
    where: { userId, id: { notIn: routes.map((r) => r.id) } },
  });
  if (others + routes.length > MAX_ACCOUNT_ROUTES) {
    return NextResponse.json(
      { error: `an account holds ${MAX_ACCOUNT_ROUTES} routes. Delete some first.` },
      { status: 409 },
    );
  }

  await prisma.savedRoute.createMany({
    data: routes.map((route) => ({ ...savedRouteColumns(route), id: route.id, userId })),
    skipDuplicates: true,
  });
  return NextResponse.json({ ok: true });
}
