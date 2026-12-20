import { defineConfig } from "vitest/config";

// One run for the whole workspace: each project keeps its own config, so the
// app's tests run exactly as `pnpm test` inside apps/next runs them.
export default defineConfig({
  test: {
    projects: [
      "apps/next",
      "packages/storefront",
      {
        test: {
          name: "scripts",
          root: "scripts",
          environment: "node",
          include: ["**/*.test.mjs"],
        },
      },
    ],
  },
});
