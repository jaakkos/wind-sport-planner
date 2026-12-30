#!/usr/bin/env node
/**
 * Copies only the files `prisma migrate deploy` needs into <outDir>, for the production image.
 * The full CLI also ships Prisma Studio, a local Postgres (PGlite) and drivers we never use,
 * which is about 200 MB. The Dockerfile runs the copy once, so a missing file fails the build.
 *
 * Usage: node scripts/trace-prisma-cli.mjs <outDir>
 */
import { cpSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

// The tracer Next.js uses for `output: "standalone"`.
const require = createRequire(import.meta.url);
const { nodeFileTrace } = require("next/dist/compiled/@vercel/nft");

const outDir = process.argv[2];
if (!outDir) {
  console.error("Usage: node scripts/trace-prisma-cli.mjs <outDir>");
  process.exit(1);
}

const root = join(import.meta.dirname, "..");
const enginesDir = "node_modules/@prisma/engines";

const { fileList } = await nodeFileTrace(
  [join(root, "node_modules/prisma/build/index.js"), join(root, "prisma.config.ts")],
  {
    base: root,
    ignore: [
      "node_modules/@electric-sql/**",
      "node_modules/@prisma/dev/dist/runtime-assets/**",
      "node_modules/@prisma/query-plan-executor/**",
      "node_modules/@prisma/streams-local/**",
      "node_modules/mysql2/**",
      "node_modules/prisma/build/query_compiler*",
      "node_modules/prisma/build/studio*",
    ],
  },
);

// The schema engine is a native binary the CLI spawns, so the tracer cannot see it.
const engines = readdirSync(join(root, enginesDir))
  .filter((name) => name.startsWith("schema-engine-"))
  .map((name) => `${enginesDir}/${name}`);
if (engines.length === 0) throw new Error(`No schema engine in ${enginesDir}`);

let bytes = 0;
for (const file of [...fileList, ...engines]) {
  const source = join(root, file);
  const stat = statSync(source);
  if (!stat.isFile()) continue;
  bytes += stat.size;
  cpSync(source, join(outDir, file), { preserveTimestamps: true });
}
cpSync(join(root, "prisma"), join(outDir, "prisma"), { recursive: true });
console.log(`Prisma migrate runtime: ${(bytes / 1e6).toFixed(1)} MB in ${outDir}`);
