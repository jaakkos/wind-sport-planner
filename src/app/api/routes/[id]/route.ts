import { NextResponse } from "next/server";

import { isErrorResponse, parseJsonBody, requireUserSession } from "@/lib/api/handler";
import db from "@/lib/prisma";
import { savedRouteColumns, savedRouteSchema } from "@/lib/routePlanner/savedRouteSchema";

/** Replaces a saved route: name, points, settings and line. */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const body = await parseJsonBody(req, savedRouteSchema);
  if (isErrorResponse(body)) return body;

  const { id } = await ctx.params;
  const count = await db.orm.public.SavedRoute.where({
    id,
    userId: session.userId,
  }).updateAndCount(savedRouteColumns(body.data));
  if (count === 0) {
    return NextResponse.json(
      { error: "it was deleted. Save it as a new route." },
      { status: 404 },
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const { id } = await ctx.params;
  // Deleting a route that is already gone is fine.
  await db.orm.public.SavedRoute.where({ id, userId: session.userId }).deleteAndCount();
  return NextResponse.json({ ok: true });
}
