#!/usr/bin/env bash
# Tests for pre-commit-gate.sh: feeds sample hook input on stdin and checks the
# exit code (0 allows the command, 2 blocks it) and, where it matters, the
# message. Run from anywhere in the repository:
#
#   .claude/hooks/test-pre-commit-gate.sh
#
# It adds a file with a type error under apps/next/src/ for one case and removes it on
# exit, and it saves and restores the /open-pr marker in the git dir.

set -u
root=$(git rev-parse --show-toplevel) || exit 1
cd "$root" || exit 1
gate="$root/.claude/hooks/pre-commit-gate.sh"
export CLAUDE_PROJECT_DIR="$root"

branch=$(git symbolic-ref --quiet --short HEAD)
marker="$(git rev-parse --absolute-git-dir)/claude-reviewed"
saved_marker=$(mktemp)
had_marker=0
[ -f "$marker" ] && { cp "$marker" "$saved_marker"; had_marker=1; }
bad_file="apps/next/src/__gate_test_type_error__.ts"
other_repo=$(mktemp -d)
forged=$(mktemp -d)
swapped="$(mktemp -d)/wt"

cleanup() {
  rm -f "$root/$bad_file"
  if [ $had_marker -eq 1 ]; then cp "$saved_marker" "$marker"; else rm -f "$marker"; fi
  rm -rf "$saved_marker" "$other_repo" "$forged" "$swapped"
  git -C "$root" worktree prune
}
trap cleanup EXIT

pass=0
fail=0
# check <name> <expected exit> <command> [text the output must contain]
check() {
  local name="$1" want="$2" cmd="$3" grep_for="${4:-}" out got
  out=$(jq -n --arg c "$cmd" --arg d "$root" '{tool_input: {command: $c}, cwd: $d}' | "$gate" 2>&1)
  got=$?
  if [ "$got" = "$want" ] && { [ -z "$grep_for" ] || grep -qF -- "$grep_for" <<<"$out"; }; then
    pass=$((pass + 1)); echo "ok    $name"
  else
    fail=$((fail + 1)); echo "FAIL  $name (exit $got, want $want)"; sed 's/^/      /' <<<"$out"
  fi
}

# Commands the gate leaves alone.
check "plain command" 0 "ls -la"
check "git status" 0 "git status --short"
check "quoted git commit" 0 "echo 'git commit later'"
check "other git subcommand" 0 "git checkout -b feat/x"
git -C "$other_repo" init -q
check "commit in another repository" 0 "git -C $other_repo commit -m x"

# A directory with a forged `.git` file pointing at this repository is not a
# worktree git knows: the gate blocks a commit there and neither hook runs pnpm
# there (which would load its .pnpmfile.cjs).
printf 'gitdir: %s\n' "$(git rev-parse --absolute-git-dir)" >"$forged/.git"
printf '{"name":"forged","private":true}\n' >"$forged/package.json"
printf 'require("fs").writeFileSync(%s, "ran");\nmodule.exports = {};\n' "\"$forged/pwned\"" >"$forged/.pnpmfile.cjs"
printf 'export const x=1\n' >"$forged/a.ts"
check "commit in a forged worktree" 2 "git -C $forged commit -m x" "not a worktree git lists"
jq -n --arg f "$forged/a.ts" '{tool_input: {file_path: $f}}' | "$root/.claude/hooks/post-edit-format.sh" >/dev/null 2>&1
if [ -e "$forged/pwned" ]; then
  fail=$((fail + 1)); echo "FAIL  a hook ran pnpm in a forged worktree"
else
  pass=$((pass + 1)); echo "ok    no hook runs pnpm in a forged worktree"
fi

# A real worktree whose directory is replaced by a symlink to the forged one
# stays listed, but the hooks never trust a symlinked entry.
git worktree add -q --detach "$swapped" HEAD
rm -rf "$swapped"
ln -s "$forged" "$swapped"
check "commit in a forged worktree behind a listed symlink" 2 "git -C $forged commit -m x" "not a worktree git lists"
jq -n --arg f "$forged/a.ts" '{tool_input: {file_path: $f}}' | "$root/.claude/hooks/post-edit-format.sh" >/dev/null 2>&1
if [ -e "$forged/pwned" ]; then
  fail=$((fail + 1)); echo "FAIL  a hook ran pnpm behind a listed symlink"
else
  pass=$((pass + 1)); echo "ok    no hook runs pnpm behind a listed symlink"
fi
rm -f "$swapped"

# Commit and push on a clean tree run Biome and tsc, and pass.
check "clean commit" 0 "git commit -m 'Added a thing'"
check "env prefix and -C" 0 "GIT_AUTHOR_NAME=x git -C $root push"

# A type error blocks a commit, however the command is spelled.
printf 'export const broken: number = "not a number";\n' >"$root/$bad_file"
check "commit with type error" 2 "git commit -m x" "TypeScript check failed"
check "chained push with type error" 2 "pnpm test && env FOO=1 git push origin HEAD" "TypeScript check failed"
check "commit in a subshell with type error" 2 "(git commit -m x)" "TypeScript check failed"
check "timed commit with type error" 2 "time git commit -m x" "TypeScript check failed"
check "commit after cd with type error" 2 "cd apps/next && git commit -m x" "TypeScript check failed"
rm -f "$root/$bad_file"

# gh pr create needs the /open-pr marker on HEAD, and HEAD pushed.
rm -f "$marker"
check "pr without marker" 2 "gh pr create --base main --head $branch --title x --body-file /dev/null" "/open-pr"
check "pr without --head, no marker" 2 "gh pr create --title x --body-file /dev/null" "/open-pr"
check "pr new alias, no marker" 2 "gh pr new --head $branch --title x --body-file /dev/null" "/open-pr"
check "pr by gh's path, no marker" 2 "/usr/local/bin/gh pr create --head $branch --title x" "/open-pr"
check "pr after cd" 2 "cd apps/next && gh pr create --title x" "own command"
check "pr with unknown flag" 2 "gh pr create --head $branch --frobnicate" "does not know"
check "pr with comment" 2 "gh pr create --head $branch # --head other" "comment"
git rev-parse HEAD >"$marker"
if [ "$(git rev-parse --verify --quiet "refs/remotes/origin/$branch")" = "$(git rev-parse HEAD)" ]; then
  check "pr with marker, pushed" 0 "gh pr create --base main --head $branch --title x --body-file /dev/null"
else
  check "pr with marker, not pushed" 2 "gh pr create --base main --head $branch --title x --body-file /dev/null" "Push the reviewed commit"
fi
echo stale >"$marker"
check "pr with stale marker" 2 "gh pr create --head $branch --title x --body-file /dev/null" "/open-pr"

# A pull request on another repository is not gated (needs gh to name this one).
if gh repo view --json nameWithOwner >/dev/null 2>&1; then
  check "pr on another repository" 0 "gh pr create --repo octo-org/elsewhere --head x --title y --body-file /dev/null"
  own=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
  check "pr on this repository by --repo" 2 "gh pr create --repo $own --head $branch --title x --body-file /dev/null" "/open-pr"
else
  echo "skip  pr on another repository (gh cannot resolve this repository)"
fi

echo
echo "$pass passed, $fail failed"
[ $fail -eq 0 ]
