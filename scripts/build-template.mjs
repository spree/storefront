#!/usr/bin/env node
/**
 * Writes the plain Next.js app a storefront developer receives.
 *
 *   node scripts/build-template.mjs --out <dir> [--version <version>] [--tarballs <dir>]
 *
 * - apps/next is copied as git tracks it: untracked files, such as env files
 *   with real keys, node_modules or .next, never reach the output. Add a new
 *   file to the index before generating.
 * - packages/ui/src is copied into src/components, where the app's
 *   `@/components` alias points. Its index.ts, the workspace package's entry,
 *   is left out: the app imports components by path, never from the package.
 * - Every `workspace:*` dependency becomes the version of that package being
 *   published (its package.json version, or --version for all of them), or,
 *   with --tarballs, the packed tarball in that directory, which is how CI
 *   installs the app against the packages built from the same commit. The
 *   private packages/ui dependency is dropped, since its code is now in the
 *   app.
 * - The workspace files the project still needs are written for a single
 *   package: pnpm-workspace.yaml with no `packages`, biome.json without the
 *   package import guards, and the Dockerfile building `.` instead of apps/next.
 *   The rest of the workspace (AGENTS.md, .claude/, .github/, lefthook.yml,
 *   .changeset/, scripts/, e2e-backend/) is not copied.
 *
 * No import is rewritten.
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const APP_DIR = "apps/next";
const UI_DIR = "packages/ui";
// The workspace package's entry; components are imported by path instead.
const UI_SKIPPED = new Set(["index.ts"]);

/**
 * The environment without git's GIT_* variables. Git hooks set GIT_DIR and
 * GIT_INDEX_FILE for the repository that runs them, and a git command that
 * inherits them reads that repository instead of the one in its cwd.
 */
export function gitEnv() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
  );
}

/** Files git tracks under `dir`, as they are on disk, relative to it. */
function listFiles(root, dir) {
  const output = execFileSync(
    "git",
    ["ls-files", "--cached", "-z", "--", dir],
    { cwd: root, encoding: "utf8", env: gitEnv() },
  );
  return output
    .split("\0")
    .filter(Boolean)
    .filter((file) => existsSync(join(root, file)))
    .map((file) => relative(dir, file));
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

/** Every workspace package under packages/, by name. */
function workspacePackages(root) {
  const packages = new Map();
  for (const entry of readdirSync(join(root, "packages"), {
    withFileTypes: true,
  })) {
    const manifest = join(root, "packages", entry.name, "package.json");
    if (!entry.isDirectory() || !existsSync(manifest)) continue;
    const pkg = readJson(manifest);
    packages.set(pkg.name, { dir: join("packages", entry.name), pkg });
  }
  return packages;
}

/** The file name `pnpm pack` gives a package's tarball. */
export function tarballName(name, version) {
  return `${name.replace(/^@/, "").replace("/", "-")}-${version}.tgz`;
}

function replaceOnce(text, search, replacement, file) {
  if (!text.includes(search)) {
    throw new Error(`${file} no longer contains ${JSON.stringify(search)}`);
  }
  return text.replace(search, replacement);
}

/** The root pnpm-workspace.yaml with an empty `packages` list. */
function singlePackageWorkspace(source) {
  const lines = source.split("\n");
  const start = lines.findIndex((line) => line.startsWith("packages:"));
  if (start === -1) throw new Error("pnpm-workspace.yaml has no packages list");
  let end = start + 1;
  while (end < lines.length && /^\s+-/.test(lines[end])) end++;
  // Drop the comment above `packages`, which describes the workspace.
  let commentStart = start;
  while (commentStart > 0 && lines[commentStart - 1].startsWith("#")) {
    commentStart--;
  }
  return [
    "# A single package, not a monorepo: the empty `packages` list marks this",
    "# directory as a workspace root, so pnpm stops walking up the filesystem",
    "# and never adopts a parent workspace's overrides and lockfile.",
    "packages: []",
    ...lines.slice(end),
  ].join("\n");
}

/**
 * @param {{ root: string, out: string, version?: string, tarballs?: string }} options
 */
export function buildTemplate({ root, out, version, tarballs }) {
  if (existsSync(out) && readdirSync(out).length > 0) {
    throw new Error(`${out} is not empty`);
  }
  mkdirSync(out, { recursive: true });

  for (const file of listFiles(root, APP_DIR)) {
    const target = join(out, file);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(root, APP_DIR, file), target);
  }

  const uiSource = join(UI_DIR, "src");
  for (const file of listFiles(root, uiSource)) {
    if (UI_SKIPPED.has(file)) continue;
    const target = join(out, "src", "components", file);
    if (existsSync(target)) {
      throw new Error(
        `${join(uiSource, file)} would overwrite ${join(APP_DIR, "src", "components", file)}`,
      );
    }
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(root, uiSource, file), target);
  }

  const packages = workspacePackages(root);
  const rootManifest = readJson(join(root, "package.json"));
  const manifest = readJson(join(out, "package.json"));
  for (const field of ["dependencies", "devDependencies"]) {
    for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
      if (!spec.startsWith("workspace:")) continue;
      const workspacePackage = packages.get(name);
      if (!workspacePackage) {
        throw new Error(`${name} is not a package in packages/`);
      }
      if (workspacePackage.pkg.private) {
        delete manifest[field][name];
        continue;
      }
      const packageVersion = version ?? workspacePackage.pkg.version;
      if (tarballs) {
        const tarball = resolve(tarballs, tarballName(name, packageVersion));
        if (!existsSync(tarball)) throw new Error(`${tarball} not found`);
        manifest[field][name] = `file:${tarball}`;
      } else {
        manifest[field][name] = packageVersion;
      }
    }
  }
  manifest.packageManager = rootManifest.packageManager;
  writeJson(join(out, "package.json"), manifest);

  writeFileSync(
    join(out, "pnpm-workspace.yaml"),
    singlePackageWorkspace(
      readFileSync(join(root, "pnpm-workspace.yaml"), "utf8"),
    ),
  );

  const biome = readJson(join(root, "biome.json"));
  delete biome.overrides;
  writeJson(join(out, "biome.json"), biome);

  let dockerfile = readFileSync(join(root, "Dockerfile"), "utf8");
  dockerfile = replaceOnce(
    dockerfile,
    "ARG APP_DIR=apps/next",
    "ARG APP_DIR=.",
    "Dockerfile",
  );
  dockerfile = replaceOnce(
    dockerfile,
    "--env-file apps/next/.env.local",
    "--env-file .env.local",
    "Dockerfile",
  );
  writeFileSync(join(out, "Dockerfile"), dockerfile);
  cpSync(join(root, ".dockerignore"), join(out, ".dockerignore"));
  cpSync(join(root, "LICENSE"), join(out, "LICENSE"));

  // Tailwind scans packages/ui only in the workspace; here the components are
  // in src/components, which it scans already.
  const cssPath = join(out, "src", "app", "globals.css");
  const css = readFileSync(cssPath, "utf8");
  const uiSourceLine =
    /\/\* The components in packages\/ui[\s\S]*?\*\/\n@source "[^"]*packages\/ui\/src";\n/;
  if (!uiSourceLine.test(css)) {
    throw new Error("globals.css no longer has the packages/ui @source line");
  }
  writeFileSync(cssPath, css.replace(uiSourceLine, ""));

  return { out };
}

function main() {
  const { values } = parseArgs({
    options: {
      out: { type: "string" },
      version: { type: "string" },
      tarballs: { type: "string" },
    },
  });
  if (!values.out) {
    console.error(
      "Usage: node scripts/build-template.mjs --out <dir> [--version <version>] [--tarballs <dir>]",
    );
    process.exit(1);
  }
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const out = resolve(values.out);
  buildTemplate({
    root,
    out,
    version: values.version,
    tarballs: values.tarballs && resolve(values.tarballs),
  });
  console.log(`Wrote the storefront app to ${out}`);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
