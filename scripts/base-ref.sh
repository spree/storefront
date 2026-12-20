#!/bin/sh
# The commit this branch's changes are measured from: its merge-base with the
# branch the work is based on. Hooks and `pnpm test:changed` compare with it,
# so a branch cut from dev covers only its own commits, not everything dev
# has that main does not.
#
#   scripts/base-ref.sh          prints the merge-base commit
#   scripts/base-ref.sh --name   prints the base branch instead, e.g. origin/dev
#
# The base branch, first that applies:
#   1. $BASE_REF, such as origin/dev, when set.
#   2. The branch's recorded base, git config `branch.<branch>.base`.
#   3. The branch's upstream, when it is origin/dev or origin/main:
#      `git worktree add -b <branch> <dir> origin/dev` sets it, and it lasts
#      only until the branch is pushed with -u. So the first run that reads it
#      records it as the branch's base (rule 2): every commit runs this
#      script through the hooks, long before the first push.
#   4. Whichever of origin/dev and origin/main has the nearer merge-base, the
#      one with fewer of this branch's commits since; a tie goes to origin/dev,
#      which pull requests target.
# With neither remote branch present it falls back to origin/main, as before.

candidates="origin/dev origin/main"

has_ref() {
  git rev-parse --verify --quiet "$1^{commit}" >/dev/null
}

branch=$(git symbolic-ref --quiet --short HEAD 2>/dev/null)

base=""
if [ -n "$BASE_REF" ]; then
  base=$BASE_REF
elif [ -n "$branch" ] &&
  recorded=$(git config "branch.$branch.base" 2>/dev/null) &&
  has_ref "$recorded"; then
  base=$recorded
else
  upstream=$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null)
  case " $candidates " in
    *" $upstream "*)
      if has_ref "$upstream"; then
        base=$upstream
        [ -n "$branch" ] && git config "branch.$branch.base" "$upstream" 2>/dev/null
      fi
      ;;
  esac
fi

if [ -z "$base" ]; then
  best_count=""
  for ref in $candidates; do
    has_ref "$ref" || continue
    merge_base=$(git merge-base HEAD "$ref" 2>/dev/null) || continue
    count=$(git rev-list --count "$merge_base..HEAD")
    if [ -z "$best_count" ] || [ "$count" -lt "$best_count" ]; then
      best_count=$count
      base=$ref
    fi
  done
fi

[ -n "$base" ] || base=origin/main

if [ "$1" = "--name" ]; then
  echo "$base"
  exit 0
fi

# The merge-base, not the branch's tip: comparing with the tip would count
# everything the base gained since this branch was cut as this branch's change.
git merge-base HEAD "$base" 2>/dev/null || echo "$base"
