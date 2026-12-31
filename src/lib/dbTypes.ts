import type { Scalars } from "@prisma/orm-postgres/components/runtime";
import type { Models } from "@/prisma/contract.d";

/** Rows as queries return them. Type-only, so client components may import it. */
export type PracticeArea = Scalars<Models.public_PracticeArea>;
export type Sport = Models.public_SessionExperience["sport"];
