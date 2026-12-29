import { NextResponse } from "next/server";

import { isErrorResponse, requireUserSession } from "@/lib/api/handler";
import prisma from "@/lib/prisma";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const { id } = await ctx.params;
  // Deleting a route that is already gone is fine.
  await prisma.savedRoute.deleteMany({ where: { id, userId: session.userId } });
  return NextResponse.json({ ok: true });
}
