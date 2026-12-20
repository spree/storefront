#!/usr/bin/env bash
# Pre-commit/push gate invoked by Claude Code's PreToolUse hook for every Bash
# tool call. Reads the command from the hook input JSON on stdin and acts on
# two kinds of command; everything else passes through:
#
# - `git commit` / `git push`: runs Biome on the files this branch changed and
#   then the TypeScript check. Exit 2 blocks the call and hands the diagnostic
#   back to the agent, so it fixes the problem before CI rejects it.
# - `gh pr create`: blocked until /open-pr has recorded the reviewed HEAD in
#   the git dir and that HEAD is pushed (see .claude/commands/open-pr.md).

set -u

# Parse the command and its working directory out of the Claude hook input JSON.
# jq reads it; node, which this project needs anyway, stands in when jq is not
# installed, so a missing jq never leaves the command empty and the gate open.
input=$(cat)
if command -v jq >/dev/null 2>&1; then
  cmd=$(jq -r '.tool_input.command // empty' <<<"$input")
  hook_cwd=$(jq -r '.cwd // empty' <<<"$input")
elif command -v node >/dev/null 2>&1; then
  read_json='const j = JSON.parse(require("fs").readFileSync(0, "utf8")); const v = process.argv[1] === "cwd" ? j.cwd : j.tool_input?.command; process.stdout.write(v == null ? "" : String(v));'
  cmd=$(node -e "$read_json" command <<<"$input")
  hook_cwd=$(node -e "$read_json" cwd <<<"$input")
else
  echo "The pre-commit gate needs jq or node to read the command. Install jq." >&2
  exit 2
fi

# Split on shell separators (; && || | &) and check each segment for a real
# git commit/push invocation. Handles env-var prefixes (FOO=bar, env FOO=bar)
# and git's top-level option flags (-C path, -c k=v, --no-pager, etc.) so
# `git -C path commit` and `GIT_AUTHOR_NAME=foo git commit` are caught, while
# quoted strings (`echo 'git commit later'`) and other git subcommands
# (`git checkout`, `git diff`) are not.
#
# GIT_SUB holds the git subcommand of any git segment, matched or not.
# On match, GIT_C_PATH holds the value passed to `-C` (empty when -C wasn't
# used) so the caller can scope the gate to the repo the command targets.
GIT_C_PATH=""
GIT_SUB=""

# Sets LAUNCHED to the segment without what runs in front of the real command:
# variable assignments (quoted values included), `env` with its options and
# assignments, `command`, `builtin`, `exec`, `time` and `nohup`.
LAUNCHED=""
strip_launchers() {
  local s="$1" in_env=0 tok
  local assign="^[A-Za-z_][A-Za-z0-9_]*=(\"[^\"]*\"|'[^']*'|[^[:space:]\"']*)+"
  while :; do
    s="${s#"${s%%[![:space:]]*}"}"
    if [[ "$s" =~ $assign ]]; then s="${s:${#BASH_REMATCH[0]}}"; continue; fi
    tok="${s%%[[:space:]]*}"
    case "$tok" in
      env) in_env=1 ;;
      command|builtin|exec|time|nohup) ;;
      -u|-C|--unset|--chdir)
        [ $in_env -eq 1 ] || break
        s="${s#"$tok"}"; s="${s#"${s%%[![:space:]]*}"}"; tok="${s%%[[:space:]]*}" ;;
      -*) [ $in_env -eq 1 ] || break ;;
      *) break ;;
    esac
    s="${s#"$tok"}"
  done
  LAUNCHED="$s"
}

match_segment() {
  local seg="$1"
  GIT_C_PATH=""
  GIT_SUB=""
  strip_launchers "$seg"
  # shellcheck disable=SC2086
  set -- $LAUNCHED
  # Must now start with literal `git`
  [ "${1:-}" = "git" ] || return 1
  shift
  # Skip git's top-level options between `git` and the subcommand,
  # capturing -C path so the gate can validate the target repo.
  while [ $# -gt 0 ]; do
    case "$1" in
      -C) GIT_C_PATH="${2:-}"; shift 2 ;;
      -c|--git-dir|--work-tree|--namespace|--exec-path|--super-prefix|--config-env)
        shift 2 ;;
      --git-dir=*|--work-tree=*|--namespace=*|--exec-path=*|--super-prefix=*|--config-env=*|--paginate|--no-pager|--no-replace-objects|--bare|--literal-pathspecs|--glob-pathspecs|--noglob-pathspecs|--icase-pathspecs)
        shift ;;
      -*) shift ;;
      *) break ;;
    esac
  done
  GIT_SUB="${1:-}"
  case "$GIT_SUB" in commit|push) return 0 ;; esac
  return 1
}

# Pull requests open through /open-pr, which runs /code-review and
# /security-review and then records the reviewed HEAD in the git dir. Block
# `gh pr create` until that marker matches the HEAD of the branch it opens, and
# that HEAD is the one pushed, so a commit made after the reviews sends the
# branch back through them. The check runs before the command does, so an
# earlier step in the same command that changes directory, moves HEAD or
# pushes is blocked rather than parsed. `gh pr new` is gh's alias for
# `gh pr create`, and gh may be called by its path, so both are gated too.
pr_dir="${hook_cwd:-${CLAUDE_PROJECT_DIR:-.}}"
gh_pr_create='^([^[:space:]]*/)?gh([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+pr[[:space:]]+(create|new)([[:space:]);}]|$)'

# Sets HEAD_FLAG and REPO_FLAG to the last `--head`/`-H` and `--repo`/`-R`
# values in a command line, reading them
# the way gh's option parser does: quoted arguments are one word, a flag's
# value is never read as a flag, and short flags may be clustered (`-fH x`) or
# attached (`-Hx`, `-H=x`). Returns 1 when a quote is left open (the argument
# continues on a later line the gate cannot see) and 2 for a flag it does not
# know, since an unknown flag may take a value that hides a `--head`. Returns 3
# for a `#` comment: the shell drops it, but a `--head` in it would be read.
HEAD_FLAG=""
REPO_FLAG=""
read_head_flag() {
  local s="$1" tok next="" rest char
  local word="^(\"[^\"]*\"|'[^']*'|[^[:space:]\"']+)+"
  local value_longs=" --assignee --base --body --body-file --label --milestone --project --reviewer --repo --title --template --recover "
  local switch_longs=" --draft --fill --fill-first --fill-verbose --web --editor --dry-run --no-maintainer-edit --help "
  HEAD_FLAG=""
  REPO_FLAG=""
  while s="${s#"${s%%[![:space:]]*}"}"; [ -n "$s" ]; do
    [[ "$s" =~ $word ]] || return 1
    tok="${BASH_REMATCH[0]}"
    s="${s:${#tok}}"
    [[ "$tok" == \#* ]] && return 3
    tok="${tok//[\"\']/}"
    case "$next" in
      head) HEAD_FLAG="$tok"; next=""; continue ;;
      repo) REPO_FLAG="$tok"; next=""; continue ;;
      skip) next=""; continue ;;
    esac
    case "$tok" in
      --) return 0 ;;
      --head) next=head ;;
      --head=*) HEAD_FLAG="${tok#--head=}" ;;
      --repo) next=repo ;;
      --repo=*) REPO_FLAG="${tok#--repo=}" ;;
      --*=*) [[ "$value_longs" == *" ${tok%%=*} "* ]] || return 2 ;;
      --*)
        if [[ "$value_longs" == *" $tok "* ]]; then next=skip
        elif [[ "$switch_longs" != *" $tok "* ]]; then return 2
        fi ;;
      -?*)
        rest="${tok#-}"
        while [ -n "$rest" ]; do
          char="${rest:0:1}"; rest="${rest:1}"
          case "$char" in
            [dfweh]) continue ;;
            # Like gh's flag parser (pflag): an attached value loses a leading
            # `=` only when more follows it (`-H=x` is x), so `-H=` is the
            # value `=`, never "the next word".
            H) if [ -n "$rest" ]; then [ ${#rest} -gt 1 ] && rest="${rest#=}"; HEAD_FLAG="$rest"; else next=head; fi; break ;;
            R) if [ -n "$rest" ]; then [ ${#rest} -gt 1 ] && rest="${rest#=}"; REPO_FLAG="$rest"; else next=repo; fi; break ;;
            [aBbFlmprtT]) [ -n "$rest" ] || next=skip; break ;;
            *) return 2 ;;
          esac
        done ;;
    esac
  done
}

# A `--head` in any of gh's spellings, for text the gate could not parse.
gh_head_later='(^|[[:space:]])(--head|-[[:alpha:]]*H)'
chained=0
while IFS= read -r segment; do
  seg="${segment#"${segment%%[![:space:]({]*}"}"
  if match_segment "$seg" || [ -n "$GIT_SUB" ]; then
    case "$GIT_SUB" in status|log|diff|show|rev-parse|remote|branch) ;; *) chained=1 ;; esac
    continue
  fi
  if [[ "$LAUNCHED" =~ ^(cd|pushd|popd)([[:space:]]|$) ]]; then chained=1; continue; fi
  [[ "$LAUNCHED" =~ $gh_pr_create ]] || continue
  # The flags are what follows `pr create` (or `pr new`) in the match.
  pr_args="${LAUNCHED:${#BASH_REMATCH[0]}}"
  if [ $chained -eq 1 ]; then
    echo "Blocked: $seg" >&2
    echo "Run gh pr create as its own command: an earlier cd or git step in the same command changes what it would open." >&2
    exit 2
  fi
  # `--head <branch>` names what the pull request opens, so the gate checks the
  # worktree that has that branch checked out — a session started in another
  # checkout can still open it. Without `--head`, gh opens the current branch.
  # A multi-line argument hides whatever follows it, so a `--head` placed after
  # one cannot be read and the gate would check the wrong branch.
  read_head_flag "$pr_args"
  flags_read=$?
  case $flags_read in
    3)
      echo "Blocked: $seg" >&2
      echo "Remove the # comment from gh pr create: the shell drops it, so a flag inside it would mislead the gate." >&2
      exit 2 ;;
    2)
      echo "Blocked: $seg" >&2
      echo "The gate does not know one of these gh pr create flags, so it cannot tell which branch this opens. Use the long flag names --head, --title, --body-file." >&2
      exit 2 ;;
    1)
      if [[ "${cmd#*"$seg"}" =~ $gh_head_later ]]; then
        echo "Blocked: $seg" >&2
        echo "Put --head before any multi-line argument (or pass the body with --body-file) so the gate can read which branch this opens." >&2
        exit 2
      fi ;;
  esac
  # A backslash escapes a space (`Fix\ --head=x` is one argument) or continues
  # the line, and the gate reads neither the way the shell does.
  if [[ "$LAUNCHED" == *\\* ]]; then
    echo "Blocked: $seg" >&2
    echo "Keep gh pr create on one line without backslashes: quote arguments, or pass the body with --body-file." >&2
    exit 2
  fi
  # The reviews cover this repository's code, so a pull request opened on
  # another repository is not gated. gh reads `--repo` as `[HOST/]OWNER/REPO`
  # or a URL, so every spelling of this repository is gated. Expansions,
  # comments and redirections change which arguments gh gets without the gate
  # seeing it, so only a command made of plain words and quotes, read to its
  # end, can skip the gate. The shell expands nothing in single quotes, nor in
  # double quotes without `$` or a backtick (a backslash is refused above), so
  # those are dropped before the check and may hold any text, such as a title
  # with `^6.0.6` or `(#123)`.
  repo_name=$(tr '[:upper:]' '[:lower:]' <<<"$REPO_FLAG")
  repo_name="${repo_name#*://}"
  repo_name="${repo_name#git@}"
  repo_name="${repo_name#www.}"
  repo_name="${repo_name#github.com[:/]}"
  repo_name="${repo_name%/}"
  repo_name="${repo_name%.git}"
  unquoted=""
  rest="$LAUNCHED"
  inert_quote="^('[^']*'|\"[^\"\$\`]*\")"
  while [ -n "$rest" ]; do
    if [[ "$rest" =~ $inert_quote ]]; then
      rest="${rest:${#BASH_REMATCH[0]}}"
    else
      unquoted+="${rest:0:1}"
      rest="${rest:1}"
    fi
  done
  # The gate's reading of flags given before `pr` may differ from gh's, so a
  # skip needs `pr create` (or `pr new`) right after `gh`. A `--` ends the flags the gate reads but not the ones gh
  # does, so a command with one is never skipped either. And so that no other
  # difference between the gate's reading and gh's can change the repository,
  # a skip needs exactly one `--repo` and no `-R`.
  repo_flags=$(grep -oE '(^|[[:space:]])--repo([=[:space:]]|$)' <<<"$unquoted" | wc -l | tr -d ' ')
  # This repository's own name, as gh resolves it (a fork's upstream when
  # `gh repo set-default` points there). Read only when --repo is given.
  own_repo=""
  if [ -n "$repo_name" ]; then
    own_repo=$(cd "$pr_dir" 2>/dev/null && gh repo view --json nameWithOwner --jq .nameWithOwner 2>/dev/null | tr '[:upper:]' '[:lower:]')
  fi
  if [[ "$repo_name" =~ ^[a-z0-9_.-]+/[a-z0-9_.-]+$ ]] && [ -n "$own_repo" ] && [ "$repo_name" != "$own_repo" ]; then
    if [ $flags_read -eq 0 ] && [[ "$unquoted" =~ ^[[:alnum:]\ $'\t'_./:=@,+%-]*$ ]] \
      && [[ "$LAUNCHED" =~ ^gh[[:space:]]+pr[[:space:]]+(create|new)[[:space:]] ]] \
      && ! [[ " $unquoted " =~ [[:space:]]--[[:space:]] ]] \
      && [ "$repo_flags" = 1 ] && ! [[ " $unquoted" =~ [[:space:]]-[[:alnum:]]*R ]]; then
      continue
    fi
    echo "Blocked: $seg" >&2
    echo "A pull request on $REPO_FLAG is not gated, but the gate must read the whole command to know that: write it as 'gh pr create --repo OWNER/NAME ...' on one line, with no flags before pr, one --repo, no -R and no standalone --, pass the body with --body-file, and quote any text with \$ or a backtick in single quotes." >&2
    exit 2
  fi
  review_dir="$pr_dir"
  head_owner=""
  if [ -n "$HEAD_FLAG" ]; then
    [[ "$HEAD_FLAG" == *:* ]] && head_owner="${HEAD_FLAG%%:*}"
    head_branch="${HEAD_FLAG##*:}"
    review_dir=$(git -C "$pr_dir" worktree list --porcelain 2>/dev/null | awk -v ref="refs/heads/$head_branch" '
      /^worktree / { path = substr($0, 10) }
      $0 == "branch " ref { print path; exit }')
    if [ -z "$review_dir" ]; then
      echo "Blocked: $seg" >&2
      echo "No worktree has $head_branch checked out, so the gate cannot tell whether it was reviewed. Run /open-pr from that branch." >&2
      exit 2
    fi
  else
    head_branch=$(git -C "$pr_dir" symbolic-ref --quiet --short HEAD 2>/dev/null)
  fi

  head=$(git -C "$review_dir" rev-parse HEAD 2>/dev/null)
  marker="$(git -C "$review_dir" rev-parse --absolute-git-dir 2>/dev/null)/claude-reviewed"
  if [ -z "$head" ] || [ "$(cat "$marker" 2>/dev/null)" != "$head" ]; then
    echo "Blocked: $seg" >&2
    echo "Open pull requests with /open-pr: /code-review and /security-review have not run on this HEAD. See AGENTS.md, Git." >&2
    exit 2
  fi

  # The pull request opens the remote branch of the same name, not the local
  # HEAD, so that must be the reviewed commit too. Read the remote-tracking ref
  # rather than `@{push}`: worktrees track their base (origin/dev or
  # origin/main), which `@{push}` either cannot resolve or resolves to it.
  # Git's own order for where a branch pushes.
  push_remote=$(git -C "$review_dir" config "branch.$head_branch.pushRemote" \
    || git -C "$review_dir" config remote.pushDefault \
    || git -C "$review_dir" config "branch.$head_branch.remote" || echo origin)
  # `--head owner:branch` opens that owner's branch, so the push remote must be
  # the owner's repository, or the review checked someone else's branch.
  if [ -n "$head_owner" ]; then
    remote_url=$(git -C "$review_dir" remote get-url "$push_remote" 2>/dev/null)
    remote_owner=""
    # https://github.com/OWNER/…, git@github.com:OWNER/… or, over the HTTPS
    # port, ssh://git@ssh.github.com:443/OWNER/…
    github_owner='github\.com(:[0-9]+)?[:/]+([^/]+)/'
    [[ "$remote_url" =~ $github_owner ]] && remote_owner="${BASH_REMATCH[2]}"
    if [ -z "$remote_owner" ] || [ "$(tr '[:upper:]' '[:lower:]' <<<"$remote_owner")" != "$(tr '[:upper:]' '[:lower:]' <<<"$head_owner")" ]; then
      echo "Blocked: $seg" >&2
      echo "--head $HEAD_FLAG opens $head_owner's branch, but $head_branch pushes to ${remote_owner:-an unknown owner}. Drop the owner or push to that repository." >&2
      exit 2
    fi
  fi
  pushed=$(git -C "$review_dir" rev-parse --verify --quiet "refs/remotes/$push_remote/$head_branch" 2>/dev/null)
  if [ "$pushed" != "$head" ]; then
    echo "Blocked: $seg" >&2
    echo "Push the reviewed commit ($head) to $head_branch before opening the pull request." >&2
    exit 2
  fi
done < <(echo "$cmd" | tr ';&|' '\n')

# A commit inside `( … )` or `{ …; }` runs all the same, so drop the opening
# parentheses and braces as the loop above does. A `cd <dir>` before the commit
# moves it into that directory, which the gate then checks.
trigger=0
cd_dir=""
while IFS= read -r segment; do
  segment="${segment#"${segment%%[![:space:]({]*}"}"
  if match_segment "$segment"; then trigger=1; break; fi
  if [[ "$LAUNCHED" =~ ^(cd|pushd)[[:space:]]+([^[:space:]]+)[[:space:]]*$ ]]; then
    dir="${BASH_REMATCH[2]//[\"\']/}"
    case "$dir" in
      /*) cd_dir="$dir" ;;
      *) cd_dir="${cd_dir:-${hook_cwd:-.}}/$dir" ;;
    esac
  fi
done < <(echo "$cmd" | tr ';&|' '\n')

[ $trigger -eq 1 ] || exit 0

# Resolve the project root from CLAUDE_PROJECT_DIR (the env var Claude Code
# sets to the session's project directory). Falling back to `git rev-parse`
# from the hook's cwd is unreliable: if the agent's working directory is
# outside the repo (e.g. /tmp), rev-parse fails and own_root ends up empty,
# which both bypasses the `git -C` same-repo check and silently lets the
# commit proceed with the gate running from the wrong directory.
own_root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}"
if [ -z "$own_root" ] || [ ! -d "$own_root" ]; then
  # No way to locate the project — fail closed by blocking the commit. exit 2
  # is what Claude Code's PreToolUse contract uses to signal "block this tool
  # call"; exit 1 would silently allow it through.
  echo "Pre-commit gate could not resolve the project root (\$CLAUDE_PROJECT_DIR unset and not in a git repo)." >&2
  exit 2
fi
own_root=$(cd "$own_root" && git rev-parse --show-toplevel 2>/dev/null)
own_common=$(git -C "$own_root" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)

# True when <dir> is the main checkout or a worktree that `git worktree list`
# reports for the repository at <repo>. Directories are compared by device and
# inode (`-ef`), so neither symlinks (macOS's /tmp is /private/tmp) nor letter
# case on a case-insensitive disk hide a match. Stale (prunable) entries, whose
# directory is gone, and entries replaced by a symlink are never trusted.
is_listed_worktree() {
  local repo="$1" dir="$2" path
  while IFS= read -r path; do
    # A listed path replaced by a symlink could point anywhere, so it is
    # never a match.
    [ -L "$path" ] && continue
    [ "$path" -ef "$dir" ] && return 0
  done < <(git -C "$repo" worktree list --porcelain 2>/dev/null | awk '/^worktree /{p=substr($0,10)} /^prunable/{p=""} /^$/{if(p!="")print p; p=""} END{if(p!="")print p}')
  return 1
}

# Check the checkout the command commits in: the `git -C <path>` target, else
# the directory a leading `cd` moved to, else the hook's working directory. A
# worktree of this repository, such as a sibling storefront.<name>, is checked
# in that worktree against its own files. A checkout of another repository is
# skipped: this project's lint and typecheck do not apply to it.
target_dir="${cd_dir:-${hook_cwd:-$own_root}}"
if [ -n "$GIT_C_PATH" ]; then
  case "$GIT_C_PATH" in
    /*) target_dir="$GIT_C_PATH" ;;
    *) target_dir="$target_dir/$GIT_C_PATH" ;;
  esac
fi
target_root=$(git -C "$target_dir" rev-parse --show-toplevel 2>/dev/null)
if [ -n "$target_root" ]; then
  target_common=$(git -C "$target_dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)
  [ "$target_common" = "$own_common" ] || exit 0
  # A plain `.git` file pointing at this repository passes the check above
  # from any directory, and pnpm would then load that directory's
  # .pnpmfile.cjs. Only a checkout git itself lists as a worktree is trusted.
  # The commit would still land in this repository, so block it rather than
  # let it through unchecked.
  if ! is_listed_worktree "$own_root" "$target_root"; then
    echo "Blocked: $target_root shares this repository's git directory but is not a worktree git lists, so the gate will not run pnpm there. Commit from a real checkout, or run 'git worktree repair' if it is one." >&2
    exit 2
  fi
else
  target_root="$own_root"
fi

cd "$target_root" || { echo "Pre-commit gate could not cd to $target_root" >&2; exit 2; }

# 1. Biome: formatting and lint on the files this branch changed (about 1s).
# Compared with the commit the branch was cut from, on origin/dev or
# origin/main (scripts/base-ref.sh), rather than a local branch that may be
# stale or missing.
# The gate may check a worktree whose branch predates the script.
base=$(sh scripts/base-ref.sh 2>/dev/null)
[ -n "$base" ] || base=origin/main
biome_out=$(pnpm exec biome check --changed --since="$base" \
  --no-errors-on-unmatched --files-ignore-unknown=true \
  --reporter=summary 2>&1)
biome_exit=$?

if [ $biome_exit -ne 0 ]; then
  echo "Biome check failed on changed files. CI will reject this commit." >&2
  echo "" >&2
  echo "$biome_out" >&2
  echo "" >&2
  echo "Fix: run 'pnpm exec biome check --changed --since=\$(sh scripts/base-ref.sh) --write' to apply safe fixes, then resolve any remaining lint errors before committing." >&2
  exit 2
fi

# 2. TypeScript: every workspace package (a few seconds). Skipped when Biome
# fails, since its diagnostic is enough to act on first. The root `typecheck`
# script runs each package's own tsc, since the app and the packages each have
# their own tsconfig and no single tsc run covers them all.
tsc_out=$(pnpm run --silent typecheck 2>&1)
tsc_exit=$?

if [ $tsc_exit -ne 0 ]; then
  echo "TypeScript check failed. CI will reject this commit." >&2
  echo "" >&2
  echo "$tsc_out" >&2
  echo "" >&2
  echo "Fix: resolve the type errors above, then run 'pnpm run typecheck' to confirm." >&2
  exit 2
fi

exit 0
