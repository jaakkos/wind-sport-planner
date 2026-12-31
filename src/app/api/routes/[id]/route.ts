import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { isErrorResponse, parseJsonBody, requireUserSession } from "@/lib/api/handler";
import db from "@/lib/prisma";
import {
  routeVisibilitySchema,
  savedRouteColumns,
  savedRouteSchema,
} from "@/lib/routePlanner/savedRouteSchema";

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

/** Makes a saved route public or private. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const body = await parseJsonBody(req, routeVisibilitySchema);
  if (isErrorResponse(body)) return body;

  const { id } = await ctx.params;
  // A route made public again gets a new address, so the old one stays closed.
  const count = await db.orm.public.SavedRoute.where({
    id,
    userId: session.userId,
  }).updateAndCount({ publicId: body.data.isPublic ? randomUUID() : null });
  if (count === 0) {
    return NextResponse.json({ error: "it was deleted." }, { status: 404 });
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
