---
description: Review, security-review, open and monitor a pull request for the current branch.
---

Take the current branch from finished work to an open, monitored pull request,
in one uninterrupted run. Run the steps in order and skip none because the
change looks small. A pre-tool hook blocks `gh pr create` until steps 1–3 have
run on the branch's `HEAD` and that commit is pushed.

Never run this on `main`: branch first (`feat/`, `fix/` or `chore/`). Commit any
uncommitted work before step 1 so the reviews see it.

## Run it end to end

- `/code-review` and `/security-review` are sub-steps, not the end of this
  command. Each one ends with its own report (`/code-review` through
  `ReportFindings`). That report is input for the next step. Do not end the
  turn, summarize or wait for the user after it. Go straight on to the next
  step.
- A review that runs in the background ends your turn while you wait. When its
  result arrives, resume at the next step. Do not repeat the review's report
  to the user as your reply.
- This command has one closing message: the final report below. It holds the
  pull request URL, or the reason there is none.
- Fix every finding yourself. Do not ask which ones to fix and do not ask
  before you commit, push or open the pull request.
- Reject a finding only when it is wrong: a false positive, already handled,
  or outside this branch's diff. Note a one-line reason for the final report.
- Stop early only for something you cannot fix: a test failure you cannot
  resolve, a fix that needs a product decision, or a permission error. Report
  it, and leave the pull request unopened.

"Run the checks" below means `pnpm run typecheck` and `pnpm test:changed`. Fix
what fails, then commit. Biome runs on its own: the edit hook formats each
file, and the commit hook and lefthook block lint errors.

## 1. Code review

Run `/code-review high --fix` on the branch. Apply any findings the `--fix`
pass left unapplied. Run the checks, then commit with a `Fix: ` message.

## 2. Security review

Run `/security-review` in a subagent, never in this conversation. Start one
`general-purpose` agent with this prompt:

> Run the `/security-review` skill on the current branch and reply with its
> full report.

The skill tells whoever runs it that the final reply must be the report and
nothing else. Loaded here, that instruction ends this command at the report.
In a subagent it only shapes the subagent's reply.

The report is input, not the end. The skill only reports, so fix every
confirmed finding yourself. Run the checks, then commit. With no findings, go
straight to step 3.

If step 2 changed code, run `/code-review --fix` once more on those fixes only,
and apply any finding it leaves unapplied. Run the checks, then commit. Then go
to step 3. Do not loop further: two rounds are enough.

## 3. Record the reviewed commit

With the working tree clean:

```bash
git rev-parse HEAD > "$(git rev-parse --absolute-git-dir)/claude-reviewed"
```

Any later commit makes this stale; go back to step 1 before opening the PR.

## 4. Open the pull request

Push the branch in one command (`git push -u origin <branch>`; lefthook's
pre-push runs Biome, typecheck and the changed unit tests). Then open the PR in
another command:

```bash
gh pr create --base <base> --head <branch> --title "<title>" --body-file <file>
```

`<base>` is the branch the work was cut from. Read it with
`scripts/base-ref.sh --name` **before** the push above, while the branch's
upstream still names it, and pass it without `origin/` (`dev` or `main`).
`--head` tells the hook which worktree's review to check, so this works even
when the session started in another checkout. Keep `--head` before any
multi-line argument; pass the body with `--body-file` (write it to the
scratchpad, not the repository). Follow AGENTS.md "Git" for the title and body:
plain past-tense verbs, `Fix: ` for bug fixes, a short public description with
what changed and why, bullets for larger changes. When an issue tracker id
exists (GitHub issue or Linear), end the title with it in parentheses and
reference it in the body.

## 5. Monitor it

Run `/autofix-pr` to watch CI, Vercel and review comments, fix what comes back,
and push each round as its own commit. It stops and reports when something
needs the user.

## Final report

The PR URL, the review findings fixed, the findings skipped with their reasons,
and the check and review state when monitoring stopped.
