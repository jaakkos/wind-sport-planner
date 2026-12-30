import { registerHooks } from "node:module";

// typescript-eslint and madge read source through the TypeScript 6 compiler API, which
// TypeScript 7 no longer has. Give them TypeScript 6 (installed as `typescript-6`) while
// everything else uses 7. Load this before those tools; it only affects their own process.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "typescript") {
      return nextResolve("typescript-6", {
        ...context,
        parentURL: import.meta.url,
      });
    }
    return nextResolve(specifier, context);
  },
});
