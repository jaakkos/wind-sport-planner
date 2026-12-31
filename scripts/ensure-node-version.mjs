#!/usr/bin/env node
/**
 * Stops early when Node.js is older than package.json engines allows, because the errors that
 * Prisma and the build tools give on an old version are hard to read.
 */
const required = [26, 0, 0];
const cur = process.version
  .replace(/^v/, "")
  .split(".")
  .map((s) => Number.parseInt(s, 10));
const [a, b, c] = [cur[0] ?? 0, cur[1] ?? 0, cur[2] ?? 0];
const [ra, rb, rc] = required;
const ok =
  a > ra ||
  (a === ra && b > rb) ||
  (a === ra && b === rb && c >= rc);

if (!ok) {
  console.error(
    `[fjelllift] Node.js >= ${ra}.${rb}.${rc} is required (project engines). Current: ${process.version}`,
  );
  console.error("Use the version in mise.toml (run `mise install` in the repo).");
  process.exit(1);
}
