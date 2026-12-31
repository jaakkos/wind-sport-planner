#!/usr/bin/env node
/**
 * Copies only the files `scripts/migrate-db.mjs` needs into <outDir>, for the production image.
 * The Dockerfile runs the copy once, so a missing file fails the build.
 *
 * Usage: node scripts/trace-migrate-runtime.mjs <outDir>
 */
import { cpSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

// The tracer Next.js uses for `output: "standalone"`.
const require = createRequire(import.meta.url);
const { nodeFileTrace } = require("next/dist/compiled/@vercel/nft");

const outDir = process.argv[2];
if (!outDir) {
  console.error("Usage: node scripts/trace-migrate-runtime.mjs <outDir>");
  process.exit(1);
}

const root = join(import.meta.dirname, "..");
const { fileList } = await nodeFileTrace([join(root, "scripts/migrate-db.mjs")], { base: root });

let bytes = 0;
for (const file of fileList) {
  const source = join(root, file);
  const stat = statSync(source);
  if (!stat.isFile()) continue;
  bytes += stat.size;
  cpSync(source, join(outDir, file), { preserveTimestamps: true });
}
// Read at run time, so the tracer does not see them.
cpSync(join(root, "migrations"), join(outDir, "migrations"), { recursive: true });
cpSync(join(root, "src/prisma/contract.json"), join(outDir, "src/prisma/contract.json"));
console.log(`Migration runtime: ${(bytes / 1e6).toFixed(1)} MB in ${outDir}`);
