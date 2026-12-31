import { NextResponse } from "next/server";

import db from "@/lib/prisma";
import { sanitizeBlob } from "@/lib/routePlanner/routeBlob";

/** Points, settings and line of a public route. Open to everyone. */
export async function GET(_req: Request, ctx: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await ctx.params;
  const row = await db.orm.public.SavedRoute.where({ publicId }).select("plan").first();
  const route = row && sanitizeBlob(row.plan);
  if (!route) {
    return NextResponse.json({ error: "it is not public any more." }, { status: 404 });
  }
  return NextResponse.json({ route });
}
