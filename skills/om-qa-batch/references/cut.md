# `--cut`: open a new batch (stabilizer side)

`--cut` turns the runbook into one invocation: refuse when a batch is
open, work out the range, branch from the current base tip, commit the
batch record, build the QA package and open the batch PR. It is the only
action of this skill that pushes or opens a PR, and it pushes only the new
batch branch. It never tags, merges, refreshes or labels PRs in the range.

Values come from the `qaBatch` config loaded in step 0: `BATCH_PREFIX`
(`qaBatch.batchBranchPrefix`, default `<branchPrefix>qa-`), `GREEN_PREFIX`
(`greenTagPrefix`), `RECORD` (`recordPath`, `{date}` substituted), `TITLE`
(`batchTitle`, `{date}` substituted), `allowedCutters`, `allowedCuttersFile`.
Validate every interpolated value as in `references/agentic-setup.md`.

## C1. Refuse when a batch is open

**list-prs** state open over the complete result set (page as in
`references/batch-window.md` step 1), then keep the PRs whose head branch
starts with `BATCH_PREFIX` — that exact prefix, never only
`qaBatch.branchPrefix`: other branches under that prefix (CI-fix bots,
ad-hoc stabilization) are not batches. Any match → stop:
`⛔ Batch #<n> (<head>) is still open; one batch at a time. Finish it (tag, merge back) or close it first.`
Unverifiable completeness of the list is a blocker, never "no batch".

## C2. Preflight the cutter

1. **current-user** must be a human login, not a bot or automation
   identity (the batch PR author is the stabilizer and is refused the
   verdict later, so an automation author would orphan the batch).
2. **Allowed account.** The repository's contribution guard may refuse PRs
   from unknown authors. When `allowedCutters` is non-empty, the login must
   be in it (case-insensitive). Otherwise, when `allowedCuttersFile` is set,
   the file at that path on `origin/$BASE_BRANCH` must contain the login as a
   quoted string literal (`"login"` or `'login'`, case-insensitive). No
   match → stop and name the file; open no PR from an account the guard
   rejects. Neither set → warn that the account was not checked.
3. The working tree must be clean; refuse otherwise (never stash for the
   user). Fetch: `git fetch origin "$BASE_BRANCH" --tags --prune`.

## C3. Work out the range

`TO` = `git rev-parse "origin/$BASE_BRANCH"` (the cut commit; record it as
`Base:`). `FROM` is the first usable source; print which one and why every
earlier one was skipped:

1. **`--from <sha>`** given → use it after `git cat-file -e "<sha>^{commit}"`;
   the record says it was set by hand.
2. **The last green tag.** The newest tag under `GREEN_PREFIX` by its date
   suffix (`git for-each-ref --sort=-refname --format='%(refname:short)' "refs/tags/$GREEN_PREFIX"`),
   resolved with `git rev-parse "<tag>^{commit}"`. Use it only when it
   belongs to the **most recently merged batch** (below): it points at that
   batch's head or a commit of that batch PR (its `commits`). A green tag
   older than the most recently merged batch means that batch merged back
   without one → source 3. No batch merged yet → the newest tag as is.
3. **The previous batch merged without a green tag.** The most recently
   merged batch is the newest PR with state merged, base `$BASE_BRANCH` and
   head starting with `BATCH_PREFIX` (**list-prs** state merged, then
   **get-pr** with `number,headRefName,headRefOid,mergeCommit,mergedAt,commits`).
   Find its merge commit on the base (`mergeCommit`) and its cut base: the
   `Base:` line of its record file at its head
   (`git show "<headRefOid>:<its record path>"`, fetching `pull/<n>/head`
   when the branch is gone), else the first parent of its oldest
   first-parent commit (`git rev-list --first-parent --reverse "<merge>^1..<headRefOid>" | head -1`,
   then `^1`). `FROM` = that cut base, **not** the merge commit: PRs merged
   into the base while that batch was open are ancestors of its merge
   commit but were never in its tested build, so starting at the merge
   commit would drop them. The previous batch PR itself is then inside the
   range; it is excluded in C4. The record names the batch, its merge
   commit and the cut base (template in `references/report-templates.md`).
4. **No green tag and no merged batch** (the first batch) → stop and ask for
   `--from`; print, as a suggestion only, `git merge-base` of the base tip
   with the newest remote release branch when one exists.

Stop when `FROM` equals `TO` or the range holds no commits: nothing to test.

## C4. Enumerate and classify

Run steps 2-4 of the main workflow on `FROM..TO` with `batchBranch` = the
new branch name (it holds no PRs yet), exactly as in
`references/batch-window.md` and `references/checklist.md`. That already
removes an earlier batch PR from the list (record it as excluded: "its PRs
were tested in batch <name>") and keeps `(no PR found)` commits. Pull the
open blockers (**search-issues** open, `qaBatch.blockerLabel`).

For the QA package, normalize per PR, in addition to the classifier input:
`body`, `mergedAt`, `closingIssues` (numbers), and `qaSteps` = the newest
QA-instructions comment by the review automation (the one step 3 already
reads): `{ "url": <comment URL>, "firstStep": <first P0 step, else first
step>, "p0": <count of P0 steps> }`; omit `qaSteps` when there is none.
Then render: `references/qa-package.md`.

## C5. Branch, record, commit

```bash
DATE=$(date -u +%Y-%m-%d)
NAME="${BATCH_PREFIX}${DATE}"   # second batch the same day: -2, -3, …
```

If `NAME` exists on the remote (`git ls-remote --exit-code --heads origin "$NAME"`)
or as any earlier PR's head, append `-2`, `-3`, … to `NAME`, the record
date and the title, until free. Then:

```bash
git switch -c "$NAME" "origin/$BASE_BRANCH"
mkdir -p "$(dirname "$RECORD")"
# write $RECORD from the Batch record template (references/report-templates.md)
git add "$RECORD"
git commit -m "docs(runs): open batch $DATE"
```

The record is the only change on top of the base; the host refuses a PR
with no commits, and it carries what the PR description summarizes. Never
add source PR commits, cherry-picks or merges to the batch branch.

## C6. Push and open the batch PR

1. `git push -u origin "$NAME"`.
2. **create-pr** with base `$BASE_BRANCH`, head `$NAME`, title `TITLE`,
   **not draft** (draft PRs may skip CI; the batch needs its full suite),
   body = the rendered package. Read the PR back with **get-pr** and confirm
   head, base and that it is not a draft.
3. Labels: apply the canonical PR label set only when the project's labels
   apply to batch PRs (`skip-changelog` or its equivalent category, one
   priority, one risk) through the descriptor guards, with one label
   rationale comment. Never `qa-approved`, never `qaBatch.inProgressLabel`
   (that is the tester's `--start`).
4. Print the next commands for the team: the project's QA deploy command
   when its docs name one, and `om-qa-batch <n> --start` for the tester.

A failure after the push (PR creation refused, e.g. by the guard) leaves
the branch: report it and the exact command to retry; never delete the
branch or force-push.

## Lifecycle after the cut (the stabilizer's part)

The skill prints this in its report and the package carries it in the PR
description. The stabilizer follows it by hand:

1. **One QA pass.** A tester runs `--start`, the checklist, and records
   blockers and the verdict (`--blocker`, `--bug`, `--verdict`). Too long
   for one sitting → several QA sessions on this batch, listed under "QA
   sessions" in the record. Never cut a second batch to split the work.
2. **Fix forward, only on the batch branch.** Red CI and QA blockers are
   fixed by the stabilizer with commits pushed directly onto the batch
   branch. **No PR is ever merged into the batch branch** — neither source
   PRs nor fix PRs. A new head needs a `--retest` and a new verdict.
3. **Green tag — never skip it.** On a STABLE verdict whose `QA head:` is
   the current batch head and with a green full suite on that head:
   `git tag "${GREEN_PREFIX}${DATE}" "<QA head>"` and
   `git push origin "${GREEN_PREFIX}${DATE}"`. The tag never moves. Without
   it the next cut falls back to C3 source 3 and the release cut has no
   verified commit.
4. **Merge back with a merge commit only.** Merge the batch PR into the base
   with the host's merge-commit method, pinned to the tagged head (the
   head-SHA guard refuses when anything was pushed after the verdict).
   Never squash and never rebase: a merge commit keeps the green-tagged
   commit on the base's history. When the base's rules allow only squash,
   stop and get the rule changed for batch PRs; do not fall back to squash.
5. **Merge-back conflict.** Tag first, then merge the base into the batch
   and resolve; the verdict stays on the tagged commit
   (`references/tracker-writes.md`, merge-back conflict fix).
