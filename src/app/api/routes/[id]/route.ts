import { NextResponse } from "next/server";

import { isErrorResponse, parseJsonBody, requireUserSession } from "@/lib/api/handler";
import prisma from "@/lib/prisma";
import { savedRouteColumns, savedRouteSchema } from "@/lib/routePlanner/savedRouteSchema";

/** Replaces a saved route: name, points, settings and line. */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const body = await parseJsonBody(req, savedRouteSchema);
  if (isErrorResponse(body)) return body;

  const { id } = await ctx.params;
  const { count } = await prisma.savedRoute.updateMany({
    where: { id, userId: session.userId },
    data: savedRouteColumns(body.data),
  });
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
  await prisma.savedRoute.deleteMany({ where: { id, userId: session.userId } });
  return NextResponse.json({ ok: true });
}
