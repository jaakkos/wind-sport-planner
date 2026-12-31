import type { Sport } from "@/lib/dbTypes";
import db from "@/lib/prisma";
import { or } from "@prisma/orm-postgres/orm-client";

/** Areas a person may see: their own and the shared ones. `userId` is null when signed out. */
export function visibleAreas(userId: string | null) {
  const areas = db.orm.public.PracticeArea;
  return userId == null
    ? areas.where({ isPublic: true })
    : areas.where((a) => or(a.userId.eq(userId), a.isPublic.eq(true)));
}

/** The visible areas tagged for a sport. */
export function visibleAreasForSport(userId: string | null, sport: Sport) {
  return visibleAreas(userId).where((a, { fns }) =>
    fns.raw`${sport}::text = any(${a.sports}::text[])`.returns("pg/bool@1"),
  );
}
