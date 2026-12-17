#!/usr/bin/env bash
# PostToolUse hook: format the file Claude just edited with Biome.
#
# Reads the Claude Code hook input JSON from stdin and takes the file_path.
# `cd` to the project root first so pnpm finds the project even when the agent
# works from a subdirectory. Never blocks an edit: Biome's result goes to
# stderr and the hook exits 0. The pre-commit gate is the real enforcement.

cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}" 2>/dev/null || exit 0

file_path=$(jq -r '.tool_input.file_path // empty')
[ -z "$file_path" ] && exit 0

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
