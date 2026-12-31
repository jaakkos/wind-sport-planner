import { NextResponse } from "next/server";

import { isErrorResponse, parseJsonBody, requireUserSession } from "@/lib/api/handler";
import { basemapChoiceSchema } from "@/lib/map/basemapChoice";
import db from "@/lib/prisma";

export async function GET() {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const user = await db.orm.public.User.where({ id: session.userId }).select("basemap").first();
  return NextResponse.json({ basemap: user?.basemap ?? null });
}

export async function PUT(req: Request) {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const body = await parseJsonBody(req, basemapChoiceSchema);
  if (isErrorResponse(body)) return body;

  const { basemap } = body.data;
  await db.orm.public.User.where({ id: session.userId }).updateFirst({ basemap });
  return NextResponse.json({ basemap });
}
