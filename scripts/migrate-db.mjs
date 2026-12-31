#!/usr/bin/env node
/**
 * Brings the database in DATABASE_URL up to the committed Prisma 8 migrations.
 * The production container runs this before the server starts, so it uses the control
 * client instead of the much larger `prisma` CLI (a development dependency).
 *
 * A database made by the Prisma 7 migrations already has the tables of the first Prisma 8
 * migration. It is signed with that migration's contract once, which first checks that the
 * tables match and changes nothing in them.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import citext from "@prisma/orm-postgres-contrib/citext/control";
import { createPostgresControlClient } from "@prisma/orm-postgres/control";
import { contractFromJson } from "@prisma/orm-postgres/static";
import pg from "pg";

/** The contract of the first Prisma 8 migration, equal to the last Prisma 7 schema. */
const PRISMA_7_CONTRACT = "96ac76fd2953db04ae80f3908e9bc6c8800b0f38cd9e08e23bdb38c7a7692f1c";

const root = join(import.meta.dirname, "..");
const migrationsDir = join(root, "migrations");
const readContract = (path) => contractFromJson(JSON.parse(readFileSync(join(root, path), "utf8")));

async function hasPrisma7Tables(connectionString) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query(
      `select to_regclass('public._prisma_migrations') is not null as found`,
    );
    return rows[0].found;
  } finally {
    await client.end();
  }
}

function unwrap(result, step) {
  if (result.ok) return result.value;
  const { code, why, fix } = result.failure;
  throw new Error([`${step} failed: ${code ?? ""} ${result.failure.message}`, why, fix].filter(Boolean).join("\n"));
}

const connection = process.env.DATABASE_URL;
if (!connection) throw new Error("DATABASE_URL is not set");

const invocation = { cwd: root, configPath: undefined, dbGiven: true };
const client = createPostgresControlClient({ connection, extensions: [citext] });
try {
  await client.connect();
  if ((await client.readSignature()) === null && (await hasPrisma7Tables(connection))) {
    const contract = readContract(`migrations/snapshots/${PRISMA_7_CONTRACT}/contract.json`);
    const { spaces } = unwrap(
      await client.dbSign({ contract, invocation, migrationsDir }),
      "Signing the Prisma 7 database",
    );
    // A database that does not match is reported as an outcome, not as a failure.
    const refused = spaces.filter((s) => !["created", "updated", "unchanged"].includes(s.status));
    if (refused.length > 0) {
      throw new Error(
        `The database does not match the last Prisma 7 schema. No app table was changed.\n${JSON.stringify(
          refused.map((s) => s.schema?.schema.issues ?? s),
          null,
          2,
        )}`,
      );
    }
    console.log("Signed the existing Prisma 7 database");
  }
  const contract = readContract("src/prisma/contract.json");
  const result = await client.migrate({ contract, invocation, migrationsDir });
  if (!result.ok && result.failure.code === "MIGRATION.SIGNATURE_NOT_IN_GRAPH") {
    // A newer image migrated the database before a rollback to this one. Migrations are
    // expand/contract, so this version still works with the newer tables.
    console.warn("The database is at a migration this version does not have. Starting without migrating.");
  } else {
    const { migrationsApplied } = unwrap(result, "Migration");
    console.log(migrationsApplied === 0 ? "Database is up to date" : `Applied ${migrationsApplied} migration(s)`);
  }
} finally {
  await client.close();
}
