import { defineConfig } from "tsdown";

// The build every published @spree/storefront-* package shares, run from the
// package's own directory (`tsdown --config ../../tsdown.config.ts`): ESM with
// type declarations into dist/, which `publishConfig.exports` points at. In
// the workspace the packages' `exports` point at src/ instead, so nothing is
// built for development.
export default defineConfig({
  // A config loaded with --config resolves paths from its own directory;
  // resolve them from the package being built instead.
  cwd: process.cwd(),
  entry: ["src/index.ts"],
  format: "esm",
  platform: "neutral",
  dts: true,
  clean: true,
  fixedExtension: false,
});
