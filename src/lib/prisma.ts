import citext from "@prisma/orm-postgres-contrib/citext/runtime";
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "@/prisma/contract.d";
import contractJson from "@/prisma/contract.json" with { type: "json" };

function createClient() {
  // Connects on the first query, so importing this at build time needs no database.
  return postgres({
    contract: contractFromJson<Contract>(contractJson),
    extensions: [citext],
    url: process.env.DATABASE_URL,
  });
}

const globalForDb = globalThis as unknown as { db?: ReturnType<typeof createClient> };

const db = globalForDb.db ?? createClient();

// Keep one connection pool across hot reloads.
if (process.env.NODE_ENV !== "production") globalForDb.db = db;

export default db;
