import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildTemplate, tarballName } from "./build-template.mjs";

const repoRoot = join(import.meta.dirname, "..");

function write(root, file, content) {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    typeof content === "string" ? content : JSON.stringify(content),
  );
}

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

/** A minimal workspace with the files build-template.mjs reads. */
function fixtureWorkspace(root) {
  write(root, "package.json", {
    name: "workspace",
    private: true,
    packageManager: "pnpm@12.0.0",
  });
  write(
    root,
    "pnpm-workspace.yaml",
    "# The workspace.\npackages:\n  - apps/*\n  - packages/*\n\nallowBuilds:\n  esbuild: true\n",
  );
  write(root, "biome.json", {
    formatter: { enabled: true },
    overrides: [{ includes: ["packages/**"] }],
  });
  write(
    root,
    "Dockerfile",
    "ARG APP_DIR=apps/next\n# docker run --env-file apps/next/.env.local storefront\n",
  );
  write(root, ".dockerignore", "node_modules\n");
  write(root, ".gitignore", "node_modules\n.env.local\n");
  write(root, "LICENSE", "MIT\n");
  write(root, "AGENTS.md", "# Agents\n");
  write(root, "apps/next/package.json", {
    name: "storefront",
    dependencies: {
      next: "^16.0.0",
      "@spree/storefront-commerce": "workspace:*",
      "@spree/storefront-ui": "workspace:*",
    },
  });
  write(root, "apps/next/src/components/Header.tsx", "export {};\n");
  write(
    root,
    "apps/next/src/app/globals.css",
    '@import "tailwindcss";\n/* The components in packages/ui, until scripts/build-template.mjs copies them\n   into src/components, which Tailwind already scans. */\n@source "../../../../packages/ui/src";\n\nbody {}\n',
  );
  write(root, "apps/next/.env.local", "SECRET=1\n");
  write(root, "packages/commerce/package.json", {
    name: "@spree/storefront-commerce",
    version: "0.1.0-next.2",
  });
  write(root, "packages/ui/package.json", {
    name: "@spree/storefront-ui",
    version: "0.0.0",
    private: true,
  });
  write(root, "packages/ui/src/index.ts", "export {};\n");
  write(root, "packages/ui/src/product/ProductCard.tsx", "export {};\n");
  execFileSync("git", ["init", "--quiet"], { cwd: root });
  execFileSync("git", ["add", "--all"], { cwd: root });
  // Untracked, so never copied, even though .gitignore misses it.
  write(root, "apps/next/.env.production", "SECRET=1\n");
}

describe("build-template", () => {
  let root;
  let out;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "template-root-"));
    out = join(mkdtempSync(join(tmpdir(), "template-out-")), "app");
    fixtureWorkspace(root);
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(dirname(out), { recursive: true, force: true });
  });

  it("copies the app and places the ui components in src/components", () => {
    buildTemplate({ root, out });

    expect(existsSync(join(out, "src/components/Header.tsx"))).toBe(true);
    expect(
      existsSync(join(out, "src/components/product/ProductCard.tsx")),
    ).toBe(true);
    expect(existsSync(join(out, "src/components/index.ts"))).toBe(false);
  });

  it("pins workspace dependencies to the published versions and drops ui", () => {
    buildTemplate({ root, out });

    const manifest = readJson(join(out, "package.json"));
    expect(manifest.dependencies).toEqual({
      next: "^16.0.0",
      "@spree/storefront-commerce": "0.1.0-next.2",
    });
    expect(manifest.packageManager).toBe("pnpm@12.0.0");
  });

  it("uses the --version given for every package", () => {
    buildTemplate({ root, out, version: "0.2.0-next.0" });

    const manifest = readJson(join(out, "package.json"));
    expect(manifest.dependencies["@spree/storefront-commerce"]).toBe(
      "0.2.0-next.0",
    );
  });

  it("points workspace dependencies at packed tarballs", () => {
    const tarballs = mkdtempSync(join(tmpdir(), "template-tarballs-"));
    const tarball = join(
      tarballs,
      tarballName("@spree/storefront-commerce", "0.1.0-next.2"),
    );
    writeFileSync(tarball, "");

    buildTemplate({ root, out, tarballs });

    const manifest = readJson(join(out, "package.json"));
    expect(manifest.dependencies["@spree/storefront-commerce"]).toBe(
      `file:${tarball}`,
    );
    rmSync(tarballs, { recursive: true, force: true });
  });

  it("leaves out ignored and workspace-only files", () => {
    buildTemplate({ root, out });

    expect(existsSync(join(out, ".env.local"))).toBe(false);
    expect(existsSync(join(out, ".env.production"))).toBe(false);
    expect(existsSync(join(out, "AGENTS.md"))).toBe(false);
    expect(readJson(join(out, "biome.json"))).toEqual({
      formatter: { enabled: true },
    });
    expect(readFileSync(join(out, "src/app/globals.css"), "utf8")).toBe(
      '@import "tailwindcss";\n\nbody {}\n',
    );
  });

  it("writes single-package workspace and Docker files", () => {
    buildTemplate({ root, out });

    const workspace = readFileSync(join(out, "pnpm-workspace.yaml"), "utf8");
    expect(workspace).toContain("packages: []");
    expect(workspace).toContain("allowBuilds:\n  esbuild: true");
    expect(workspace).not.toContain("apps/*");
    expect(readFileSync(join(out, "Dockerfile"), "utf8")).toBe(
      "ARG APP_DIR=.\n# docker run --env-file .env.local storefront\n",
    );
  });

  it("refuses a ui component that would overwrite an app component", () => {
    write(root, "packages/ui/src/Header.tsx", "export {};\n");
    execFileSync("git", ["add", "--all"], { cwd: root });

    expect(() => buildTemplate({ root, out })).toThrow(/would overwrite/);
  });

  it("refuses an output directory that is not empty", () => {
    write(out, "keep.txt", "");

    expect(() => buildTemplate({ root, out })).toThrow(/not empty/);
  });

  it("builds from this repository", () => {
    buildTemplate({ root: repoRoot, out });

    const manifest = readJson(join(out, "package.json"));
    const specs = Object.values({
      ...manifest.dependencies,
      ...manifest.devDependencies,
    });
    expect(specs.some((spec) => spec.startsWith("workspace:"))).toBe(false);
    expect(manifest.dependencies["@spree/storefront-ui"]).toBeUndefined();
    expect(existsSync(join(out, "next.config.ts"))).toBe(true);
    expect(existsSync(join(out, "pnpm-workspace.yaml"))).toBe(true);
    expect(existsSync(join(out, "node_modules"))).toBe(false);
  });
});
