#!/usr/bin/env bash
# PostToolUse hook: format the file Claude just edited with Biome.
#
# Reads the Claude Code hook input JSON from stdin and takes the file_path.
# `cd` to the root of the checkout that holds the file, so pnpm and Biome use
# that checkout even when the agent works from a subdirectory or edits a
# sibling worktree of this repository. Files outside every checkout of this
# repository are left alone (Biome refuses paths outside its root). Never
# blocks an edit: Biome's result goes to stderr and the hook exits 0. The
# pre-commit gate is the real enforcement.

project_dir="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}"

file_path=$(jq -r '.tool_input.file_path // empty')
[ -z "$file_path" ] && exit 0

file_dir=$(dirname "$file_path")
file_root=$(git -C "$file_dir" rev-parse --show-toplevel 2>/dev/null) || exit 0
[ "$(git -C "$file_dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" \
  = "$(git -C "$project_dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" ] || exit 0

# A plain `.git` file pointing at this repository passes the check above from
# any directory, and pnpm would then load that directory's .pnpmfile.cjs. Only
# a checkout git itself lists as a worktree is trusted. Directories are
# compared by device and inode (`-ef`), so neither symlinks (macOS's /tmp is
# /private/tmp) nor letter case on a case-insensitive disk hide a match. Stale
# (prunable) entries and entries replaced by a symlink are never trusted. Stale (prunable) entries, whose
# directory is gone, and entries replaced by a symlink are never trusted.
listed=0
while IFS= read -r path; do
  [ -L "$path" ] && continue
  [ "$path" -ef "$file_root" ] && { listed=1; break; }
done < <(git -C "$project_dir" worktree list --porcelain 2>/dev/null | awk '/^worktree /{p=substr($0,10)} /^prunable/{p=""} /^$/{if(p!="")print p; p=""} END{if(p!="")print p}')
[ $listed -eq 1 ] || exit 0
cd "$file_root" || exit 0

# Only the extensions Biome formats in this project (see biome.json).
case "$file_path" in
  *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs|*.mts|*.cts|*.json|*.jsonc) ;;
  *) exit 0 ;;
esac

# "$file_path" is one argv element, so spaces and brackets in route paths
# such as src/app/[country]/[locale]/(storefront) are passed through intact.
pnpm exec biome check --write \
  --no-errors-on-unmatched \
  --files-ignore-unknown=true \
  --reporter=summary \
  "$file_path" >&2 || true

exit 0
