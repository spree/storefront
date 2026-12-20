import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "tsdown";

/**
 * One entry per export of the package being built, read from its
 * `package.json` (`"./seo": "./src/seo/index.ts"` builds `dist/seo/index.js`),
 * so a package adds a subpath export without touching this file.
 */
function exportEntries(): Record<string, string> {
  const { exports } = JSON.parse(
    readFileSync(resolve(process.cwd(), "package.json"), "utf8"),
  ) as { exports: Record<string, string> };
  return Object.fromEntries(
    Object.values(exports).map((source) => [
      source.replace(/^\.\/src\//, "").replace(/\.ts$/, ""),
      source,
    ]),
  );
}

// The build every published @spree/storefront* package shares, run from the
// package's own directory (`tsdown --config ../../tsdown.config.ts`): ESM with
// type declarations into dist/, which `publishConfig.exports` points at. In
// the workspace the packages' `exports` point at src/ instead, so nothing is
// built for development.
export default defineConfig({
  // A config loaded with --config resolves paths from its own directory;
  // resolve them from the package being built instead.
  cwd: process.cwd(),
  entry: exportEntries(),
  format: "esm",
  platform: "neutral",
  dts: true,
  clean: true,
  fixedExtension: false,
});
