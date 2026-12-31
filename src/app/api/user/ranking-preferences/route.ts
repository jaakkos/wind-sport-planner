import db from "@/lib/prisma";
import {
  defaultRankingPreferencesResponse,
  parseRankingPreferencesDoc,
  rankingPreferencesDocSchema,
  type RankingPreferencesDoc,
} from "@/lib/heuristics/rankingPreferences";
import { multiPointForecastPrefsSchema } from "@/lib/heuristics/ranking/multiPointPrefs";
import { sportRankingPrefsSchema } from "@/lib/heuristics/ranking/sportPrefs";
import {
  isErrorResponse,
  parseJsonBody,
  requireUserSession,
} from "@/lib/api/handler";
import { NextResponse } from "next/server";
import { z } from "zod";

const patchBodySchema = z
  .object({
    kiteski: z.union([sportRankingPrefsSchema.partial(), z.null()]).optional(),
    kitesurf: z.union([sportRankingPrefsSchema.partial(), z.null()]).optional(),
    multiPointForecast: z
      .union([multiPointForecastPrefsSchema.partial(), z.null()])
      .optional(),
  })
  .strict();

function mergeRankingPreferences(
  existingRaw: unknown,
  patch: z.infer<typeof patchBodySchema>,
): { ok: true; doc: RankingPreferencesDoc | null } | { ok: false; error: z.ZodError } {
  const existing = parseRankingPreferencesDoc(existingRaw);
  const next: Record<string, unknown> = existing ? { ...existing } : {};
  for (const sport of ["kiteski", "kitesurf"] as const) {
    if (!(sport in patch)) continue;
    const p = patch[sport];
    if (p === null) {
      delete next[sport];
      continue;
    }
    const prev = (existing?.[sport] ?? {}) as Record<string, unknown>;
    next[sport] = { ...prev, ...p };
  }
  if ("multiPointForecast" in patch) {
    const mp = patch.multiPointForecast;
    if (mp === null) {
      delete next.multiPointForecast;
    } else {
      const prev = (existing?.multiPointForecast ?? {}) as Record<string, unknown>;
      next.multiPointForecast = { ...prev, ...mp };
    }
  }
  if (Object.keys(next).length === 0) return { ok: true, doc: null };
  const validated = rankingPreferencesDocSchema.safeParse(next);
  if (!validated.success) return { ok: false, error: validated.error };
  return { ok: true, doc: validated.data };
}

export async function GET() {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const user = await db.orm.public.User.where({ id: session.userId })
    .select("rankingPreferences")
    .first();

  const doc = parseRankingPreferencesDoc(user?.rankingPreferences ?? null);

  return NextResponse.json({
    doc,
    ...defaultRankingPreferencesResponse(),
  });
}

export async function PATCH(req: Request) {
  const session = await requireUserSession();
  if (isErrorResponse(session)) return session;

  const body = await parseJsonBody(req, patchBodySchema);
  if (isErrorResponse(body)) return body;

  const user = await db.orm.public.User.where({ id: session.userId })
    .select("rankingPreferences")
    .first();

  const merged = mergeRankingPreferences(user?.rankingPreferences ?? null, body.data);
  if (!merged.ok) {
    return NextResponse.json(
      { error: "Invalid merged preferences", details: merged.error.flatten() },
      { status: 400 },
    );
  }

  await db.orm.public.User.where({ id: session.userId }).updateFirst({
    rankingPreferences: merged.doc,
  });

  return NextResponse.json({
    doc: merged.doc,
    ...defaultRankingPreferencesResponse(),
  });
}
