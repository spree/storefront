import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { gitEnv } from "./build-template.mjs";

const script = join(import.meta.dirname, "base-ref.sh");

let repo;

function git(...args) {
  return execFileSync("git", args, {
    cwd: repo,
    encoding: "utf8",
    env: gitEnv(),
  }).trim();
}

function commit(message) {
  git("commit", "--allow-empty", "-q", "-m", message);
  return git("rev-parse", "HEAD");
}

function baseRef(args = [], env = {}) {
  const { BASE_REF: _, ...rest } = gitEnv();
  return execFileSync("sh", [script, ...args], {
    cwd: repo,
    encoding: "utf8",
    env: { ...rest, ...env },
  }).trim();
}

/** Points origin/<branch> at a commit, as a fetch would. */
function setRemote(branch, sha) {
  git("update-ref", `refs/remotes/origin/${branch}`, sha);
}

// main: A─B─M (M a hotfix on main only)
// dev:  A─B─C─D
let b;
let m;
let d;

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "base-ref-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("remote", "add", "origin", "https://example.com/repo.git");
  commit("A");
  b = commit("B");
  m = commit("M");
  setRemote("main", m);
  git("checkout", "-q", "-b", "dev", b);
  commit("C");
  d = commit("D");
  setRemote("dev", d);
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe("base-ref.sh", () => {
  it("measures a branch cut from dev from dev", () => {
    git("checkout", "-q", "-b", "feat/x", d);
    commit("E");

    expect(baseRef(["--name"])).toBe("origin/dev");
    expect(baseRef()).toBe(d);
  });

  it("measures a branch cut from main from main, not from everything dev added", () => {
    git("checkout", "-q", "-b", "fix/y", m);
    commit("F");

    expect(baseRef(["--name"])).toBe("origin/main");
    expect(baseRef()).toBe(m);
  });

  it("uses the merge-base, so commits the base gained later are not the branch's", () => {
    git("checkout", "-q", "-b", "feat/x", d);
    commit("E");
    git("checkout", "-q", "dev");
    setRemote("dev", commit("G"));
    git("checkout", "-q", "feat/x");

    expect(baseRef()).toBe(d);
  });

  it("follows the upstream a worktree recorded", () => {
    // Cut from B, which both share; the upstream says it came from main.
    git("checkout", "-q", "-b", "fix/y", b);
    git("branch", "-q", "--set-upstream-to=origin/main");
    commit("F");

    expect(baseRef(["--name"])).toBe("origin/main");
    expect(baseRef()).toBe(b);
  });

  it("keeps the upstream's answer after a push with -u replaces it", () => {
    // main is an ancestor of dev, so a hotfix cut from main's tip ties.
    setRemote("main", b);
    git("checkout", "-q", "-b", "fix/y", b);
    git("branch", "-q", "--set-upstream-to=origin/main");
    commit("F");
    expect(baseRef(["--name"])).toBe("origin/main");

    // What `git push -u origin fix/y` does to the upstream.
    setRemote("fix/y", git("rev-parse", "HEAD"));
    git("branch", "-q", "--set-upstream-to=origin/fix/y");

    expect(baseRef(["--name"])).toBe("origin/main");
    expect(git("config", "branch.fix/y.base")).toBe("origin/main");
  });

  it("follows a base recorded by hand", () => {
    setRemote("main", b);
    git("checkout", "-q", "-b", "fix/y", b);
    git("config", "branch.fix/y.base", "origin/main");

    expect(baseRef(["--name"])).toBe("origin/main");
  });

  it("gives a tie to dev", () => {
    git("checkout", "-q", "-b", "chore/z", b);
    commit("F");

    expect(baseRef(["--name"])).toBe("origin/dev");
    expect(baseRef()).toBe(b);
  });

  it("takes BASE_REF over everything else", () => {
    git("checkout", "-q", "-b", "feat/x", d);

    expect(baseRef(["--name"], { BASE_REF: "origin/main" })).toBe(
      "origin/main",
    );
    expect(baseRef([], { BASE_REF: "origin/main" })).toBe(b);
  });

  it("falls back to origin/main without either remote branch", () => {
    git("update-ref", "-d", "refs/remotes/origin/dev");
    git("update-ref", "-d", "refs/remotes/origin/main");

    expect(baseRef(["--name"])).toBe("origin/main");
  });
});
