# `--cut`: open a new batch (stabilizer side)

`--cut` turns the runbook into one invocation: refuse when a batch is
open, work out the range, branch from the current base tip, commit the
batch record, build the QA package and open the batch PR. It is the only
action of this skill that pushes or opens a PR, and it pushes only the new
batch branch. It never tags, merges, refreshes or labels PRs in the range.

Values come from the `qaBatch` config loaded in step 0: `BATCH_PREFIX`
(`qaBatch.batchBranchPrefix`, default `<branchPrefix>qa-`), `GREEN_PREFIX`
(`greenTagPrefix`), `RECORD` (`recordPath`, `{date}` = `BATCH_ID`), `TITLE`
(`batchTitle`, `{date}` = `BATCH_ID`), `allowedCutters`, `allowedCuttersFile`,
`allowedCuttersName`. Validate every interpolated value as in
`references/agentic-setup.md`.

**Batch PRs are same-repository PRs.** Everywhere this skill looks for a
batch (open, merged, earlier), a PR counts only when its head branch starts
with `BATCH_PREFIX` **and** its head repository is the base repository
(**get-pr** / **list-prs** fields `isCrossRepository`, `headRepositoryOwner`:
not cross-repository). A fork can name a branch `stabilize/qa-x`; such a PR
never blocks a cut, is never picked as the batch and never moves a range —
list it in the report as an ignored fork PR. For a merged batch that sets a
range start (C3), also require its title to match `batchTitle` with a date
and its record file to exist at its head; otherwise skip it and say why.

## C1. Refuse when a batch is open

**list-prs** state open over the complete result set (page as in
`references/batch-window.md` step 1), requesting `number,headRefName,isCrossRepository,headRepositoryOwner`,
then keep the same-repository PRs whose head branch starts with
`BATCH_PREFIX` — that exact prefix, never only `qaBatch.branchPrefix`:
other branches under that prefix (CI-fix bots, ad-hoc stabilization) are
not batches. Any match → stop:
`⛔ Batch #<n> (<head>) is still open; one batch at a time. Finish it (tag, merge back) or close it first.`
Unverifiable completeness of the list is a blocker, never "no batch".

## C2. Preflight the cutter

1. The working tree must be clean; refuse otherwise (never stash for the
   user). Then fetch, before anything reads the base:
   `git fetch origin "$BASE_BRANCH" --tags --prune`.
2. **current-user** must be a human login, not a bot or automation
   identity (the batch PR author is the stabilizer and is refused the
   verdict later, so an automation author would orphan the batch).
3. **Allowed account.** The repository's contribution guard may refuse PRs
   from unknown authors. When `allowedCutters` is non-empty, the login must
   be in it (case-insensitive). Otherwise, when `allowedCuttersFile` is set,
   parse the allow-list itself from the fetched base, never grep the file:

   ```bash
   git show "origin/$BASE_BRANCH:$ALLOWED_CUTTERS_FILE" |
     node scripts/allowed-cutters.mjs - "$ALLOWED_CUTTERS_NAME" "$LOGIN"
   ```

   (for a `.json` file pass a path ending in `.json` instead of `-`, e.g.
   a temp file). The helper reads only the array assigned to
   `allowedCuttersName` (default `ALLOWED_LOGINS`), or a JSON array /
   `logins` / `members` list; comments, deny-lists and fixtures never
   count. Exit 1 → stop and name the file; open no PR from an account the
   guard rejects. Exit 2 (no list found) → stop: the check could not run.
   Neither key set → warn that the account was not checked.

## C3. Work out the range

`TO` = `git rev-parse "origin/$BASE_BRANCH"` (the cut commit; record it as
`Base:`). `FROM` is the first usable source; print which one and why every
earlier one was skipped:

1. **`--from <sha>`** given → use it after `git cat-file -e "<sha>^{commit}"`;
   the record says it was set by hand.
2. **The last green tag.** The newest tag named
   `<GREEN_PREFIX>YYYY-MM-DD[-N]`, ordered by date, then by `N` numerically
   (no suffix = 1), so `-10` sorts after `-9`; other names are ignored:

   ```bash
   git for-each-ref --format='%(refname:short)' "refs/tags/$GREEN_PREFIX" |
     awk -v p="$GREEN_PREFIX" 'index($0, p) == 1 {
       id = substr($0, length(p) + 1)
       if (id !~ /^[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9](-[0-9]+)?$/) next
       n = (length(id) > 10) ? substr(id, 12) + 0 : 1
       print substr(id, 1, 10), n, $0 }' |
     sort -k1,1r -k2,2nr | head -1 | cut -d' ' -f3
   ```

   Resolve it with `git rev-parse "<tag>^{commit}"`. Use it only when it
   belongs to the **most recently merged batch** (below): it points at that
   batch's head or a commit of that batch PR (its `commits`). A green tag
   older than the most recently merged batch means that batch merged back
   without one → source 3. No batch merged yet → the newest tag as is.
3. **The previous batch merged without a green tag.** The most recently
   merged batch is the newest same-repository PR with state merged, base
   `$BASE_BRANCH`, head starting with `BATCH_PREFIX`, a `batchTitle` title
   and a record at its head (**list-prs** state merged, then
   **get-pr** with `number,title,headRefName,headRefOid,isCrossRepository,headRepositoryOwner,mergeCommit,mergedAt,commits`).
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

`BATCH_ID` is the one identifier of this batch: the UTC date, plus `-2`,
`-3`, … for a second or later batch the same day. It is used for the
branch, the record, the title, the commit, the green tag and the package —
never the bare date.

```bash
DATE=$(date -u +%Y-%m-%d)
BATCH_ID="$DATE"; n=1
while git ls-remote --exit-code --heads origin "${BATCH_PREFIX}${BATCH_ID}" >/dev/null ||
      git rev-parse -q --verify "refs/tags/${GREEN_PREFIX}${BATCH_ID}" >/dev/null; do
  n=$((n + 1)); BATCH_ID="$DATE-$n"
done
NAME="${BATCH_PREFIX}${BATCH_ID}"
```

Also skip an id already used as any earlier PR's head (**list-prs** state
all, head `NAME`). Then substitute `BATCH_ID` into `RECORD` and `TITLE`:

```bash
git switch -c "$NAME" "origin/$BASE_BRANCH"
mkdir -p "$(dirname "$RECORD")"
# write $RECORD from the Batch record template (references/report-templates.md)
git add "$RECORD"
git commit -m "docs(runs): open batch $BATCH_ID"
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
   `git tag "${GREEN_PREFIX}${BATCH_ID}" "<QA head>"` and
   `git push origin "${GREEN_PREFIX}${BATCH_ID}"`. The tag never moves. Without
   it the next cut falls back to C3 source 3 and the release cut has no
   verified commit.
4. **Merge back with a merge commit only**, pinned with the head-SHA guard
   to the **merge head**: the tagged QA head, or — after step 5 — the
   resolved head. Anything else pushed after the verdict makes the guard
   refuse, and needs a new verdict. Never squash and never rebase: a merge
   commit keeps the green-tagged commit on the base's history. When the
   base's rules allow only squash, stop and get the rule changed for batch
   PRs; do not fall back to squash.
5. **Merge-back conflict.** Tag the QA head first, then merge the base into
   the batch and resolve. The verdict stays on the tagged commit, with no
   retest, when every commit after the tag is a verified merge of the base
   (`references/tracker-writes.md`, merge-back conflict fix). Wait for the
   full suite to pass on the resolved head, then merge as in step 4 pinned
   to that resolved head; the base PRs the resolution brings in are tested
   in the next batch, whose range starts at this tag.
