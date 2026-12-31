import db from "@/lib/prisma";
import {
  isErrorResponse,
  parseJsonBody,
  requireUserSession,
} from "@/lib/api/handler";
import {
  AREA_NAME_MAX,
  labelPresetEnum,
  normalizeWindFromDeg,
  polygonSchema,
  sportEnum,
  windSectorsSchema,
} from "@/lib/practiceArea/schema";
import { NextResponse } from "next/server";
import { z } from "zod";

const patchSchema = z
  .object({
    geojson: polygonSchema.optional(),
    name: z.string().max(AREA_NAME_MAX).optional(),
    sports: z.array(sportEnum).min(1).optional(),
    labelPreset: labelPresetEnum.optional(),
    windSectors: windSectorsSchema.optional(),
    optimalWindFromDeg: z.union([z.number().finite(), z.null()]).optional(),
    isPublic: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.geojson != null ||
      d.name !== undefined ||
      d.sports != null ||
      d.labelPreset != null ||
      d.windSectors !== undefined ||
      d.optimalWindFromDeg !== undefined ||
      d.isPublic !== undefined,
    { message: "Provide at least one field to update" },
  );

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;
  const { id } = await ctx.params;

  const existing = await db.orm.public.PracticeArea.where({
    id,
    userId: session.userId,
  })
    .select("id")
    .first();
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await parseJsonBody(req, patchSchema);
  if (isErrorResponse(body)) return body;

  const u = body.data;
  const updated = await db.orm.public.PracticeArea.where({
    id,
    userId: session.userId,
  }).updateFirst({
    ...(u.geojson != null ? { geojson: u.geojson } : {}),
    ...(u.name !== undefined ? { name: u.name.trim().slice(0, AREA_NAME_MAX) } : {}),
    ...(u.sports != null ? { sports: u.sports } : {}),
    ...(u.labelPreset != null ? { labelPreset: u.labelPreset } : {}),
    ...(u.windSectors !== undefined ? { windSectors: u.windSectors } : {}),
    ...(u.optimalWindFromDeg !== undefined
      ? {
          optimalWindFromDeg:
            u.optimalWindFromDeg === null
              ? null
              : normalizeWindFromDeg(u.optimalWindFromDeg),
        }
      : {}),
    ...(u.isPublic !== undefined ? { isPublic: u.isPublic } : {}),
  });
  if (!updated) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(updated);
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;
  const { id } = await ctx.params;
  const deleted = await db.orm.public.PracticeArea.where({
    id,
    userId: session.userId,
  }).deleteFirst();
  if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
