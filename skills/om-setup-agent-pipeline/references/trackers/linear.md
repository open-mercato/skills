# Tracker provider: Linear issues + GitHub pull requests

This is the split-provider implementation of the tracker operations contract for teams that keep issues in Linear and source code on GitHub. Issue operations use [`schpet/linear-cli`](https://github.com/schpet/linear-cli); repository, pull-request, review, CI, and PR-label operations delegate to the companion `.ai/trackers/github.md` descriptor.

At runtime, `om-setup-agent-pipeline` installs both files and sets `"tracker": "linear"`. The repository's copies are authoritative: teams may add flags or project conventions without editing installed skills.

## Prerequisites

- Install the `linear` CLI from its upstream releases or package instructions, then authenticate with `linear auth login`. Prefer the native keyring; `LINEAR_API_KEY` is the CI fallback. Never commit an API key to `.linear.toml`.
- Run `linear config` in the repository, or set `LINEAR_TEAM_ID` to a Linear team key. Multi-team reads can use `--all-teams`, but mutations need an explicit issue identifier or team.
- Install and authenticate the `gh` CLI, and keep the companion `.ai/trackers/github.md` descriptor. Pull-request and CI operations fail loudly when either is missing.
- This descriptor requires `linear` 2.4.0 or newer because guarded label mutations use `issue update --add-label` / `--remove-label`. The **auth-check** operation verifies availability, authentication, and the required command surface before mutating tracker state.

## Conventions

- Linear issue identifiers are team keys plus numbers, such as `ENG-123`. Preserve that token in branch names and PR bodies. GitHub does not auto-close Linear issues from `Closes ENG-123`; after merge, explicitly run **close-issue** and include the merged PR URL in the closing comment.
- `{repo}` means a Linear team key for issue creation/search and `owner/name` for delegated GitHub operations. When omitted, issue commands use `LINEAR_TEAM_ID` or the team in `.linear.toml`; GitHub commands infer the repository from the checkout.
- Linear has no pull-request object. Drafts, reviews, mergeability, CI status, and PR labels are GitHub concepts and always delegate to `.ai/trackers/github.md`.
- The issue claim signals are: assignee = the Linear automation user, the `in-progress` issue label, and a `🤖`-prefixed timestamped comment. `linear issue view <id> --json --no-download` returns assignee, labels, state, and comments so all three signals are readable.
- Use file flags for multi-line Markdown: `--description-file` for descriptions and `--body-file` for comments. Add `--no-interactive` to issue creation so autonomous runs never wait for a prompt.
- Mutations are read back with `linear issue view <id> --json --no-download` when a later decision depends on success.

## Label guards

Linear labels can be workspace-wide or team-scoped. The guard searches both and skips an unknown label instead of creating it during ordinary work.

```bash
linear_issue_label_exists() {
  linear label list --all --json \
    | jq -e --arg label "$1" '.nodes[] | select(.name == $label)' >/dev/null
}

apply_issue_label() {
  if [ "$LABELS_ENABLED" != "true" ]; then return 0; fi
  if linear_issue_label_exists "$1"; then
    linear issue update "$2" --add-label "$1"
    linear issue view "$2" --json --no-download \
      | jq -e --arg label "$1" '.labels.nodes[] | select(.name == $label)' >/dev/null
  else
    echo "Skipping Linear label '$1' (not defined in this workspace/team). Create it with: linear label create --name '$1'"
  fi
}

remove_issue_label() {
  if [ "$LABELS_ENABLED" != "true" ]; then return 0; fi
  if linear_issue_label_exists "$1"; then
    linear issue update "$2" --remove-label "$1"
  fi
}
```

PR label helpers (`label_exists`, `apply_label`, `remove_label`, and `set_pipeline_label`) execute exactly as defined in `.ai/trackers/github.md`. Setup's **list-labels** and **ensure-label-taxonomy** operations provision the GitHub PR taxonomy. Linear issue labels are intentionally team-owned; optionally create matching category, priority, risk, `in-progress`, and `do-not-close` labels with `linear label create` before running issue-authoring skills.

## Operations

### Identity and repository

#### auth-check

Verify both halves before a batch run:

```bash
linear_tracker_auth_check() {
  command -v linear >/dev/null || {
    echo "linear CLI is not installed: https://github.com/schpet/linear-cli" >&2
    return 1
  }
  linear --version
  linear auth status
  linear issue create --help | grep -Fq -- '--no-interactive' &&
    linear issue update --help | grep -Fq -- '--add-label' &&
    linear issue update --help | grep -Fq -- '--remove-label' &&
    linear issue update --help | grep -Fq -- '--unassign' &&
    linear issue comment update --help | grep -Fq -- '--body-file' &&
    linear api --help | grep -Fq -- '--paginate' || {
    echo "Installed linear CLI lacks the required 2.4.0+ command surface; upgrade it." >&2
    return 1
  }
  [ -f .ai/trackers/github.md ] || {
    echo "Missing companion .ai/trackers/github.md" >&2
    return 1
  }
  gh auth status
}
linear_tracker_auth_check
```

#### current-user

For an issue claim, use the authenticated Linear username because `linear issue view --json` exposes that same value as `assignee.name`; `self` remains the mutation alias. For a PR claim, execute **current-user** from `.ai/trackers/github.md` instead.

```bash
CURRENT_USER=$(linear auth whoami | sed -n 's/^User:[[:space:]]*//p' | head -n 1)
[ -n "$CURRENT_USER" ] || { echo "Could not resolve the Linear automation user" >&2; exit 1; }
```

#### repo-info

Repository identity comes from **repo-info** in `.ai/trackers/github.md`. For issue scope, resolve the Linear workspace with `linear auth whoami` and the configured team with `LINEAR_TEAM_ID` or `.linear.toml`; never silently substitute a GitHub repository name for a Linear team key.

#### default-branch

Execute **default-branch** from `.ai/trackers/github.md`.

### Issues

#### get-issue

`{issueId}` and requested fields → structured issue data. `--no-download` prevents a read from writing remote images into the worktree.

```bash
linear issue view "{issueId}" --json --no-download
```

The view command's embedded comment connection is bounded. When the caller needs complete comment history (claim/stale-lock detection or marker idempotency), also run **list-issue-comments**.

#### search-issues

Text query, state, optional team → matching issues. Translate `open` to non-terminal state types and `closed` to terminal types; omit the state flags for all states.

```bash
# open; omit --search for an empty query, add --search "$ISSUE_QUERY" otherwise
ISSUE_QUERY="<query>"
set -- --all-teams
[ -z "$ISSUE_QUERY" ] || set -- "$@" --search "$ISSUE_QUERY"
linear issue query "$@" \
  --state triage --state backlog --state unstarted --state started --limit 0 --json

# closed
linear issue query "$@" \
  --state completed --state canceled --limit 0 --json

# any state
linear issue query --search "<query>" --all-teams --all-states --limit 0 --json
```

Use `--team "{repo}"` instead of `--all-teams` when a Linear team key was passed. Add `--search-comments` only when the caller explicitly asks to search comments.

#### create-issue

Title, description body file, assignee, labels, and optional team → created issue URL. Repeat `--label` once per guarded label. Capture the final URL line, then resolve the identifier from that URL or the command output.

```bash
linear issue create <optional: --team "{repo-or-LINEAR_TEAM_ID}"> --title "<title>" \
  --description-file <body-file> --assignee "${ASSIGNEE:-self}" \
  <repeat: --label "<label>"> --no-interactive
```

#### close-issue

Post the closing explanation/PR link first, then move the issue to a terminal state and read it back. Use `canceled` only when the caller's reason is explicitly not-planned; otherwise use `completed`.

```bash
linear issue comment add "{issueId}" --body-file <closing-comment-file>
linear issue update "{issueId}" --state completed
linear issue view "{issueId}" --json --no-download
```

#### comment-issue

```bash
linear issue comment add "{issueId}" --body-file <body-file>
```

#### update-issue

Pass only the fields that changed; file-based description input preserves Markdown.

```bash
linear issue update "{issueId}" --title "<new-title>"
linear issue update "{issueId}" --description-file <body-file>
```

#### assign-issue / unassign-issue

```bash
linear issue update "{issueId}" --assignee "<user-or-self>"
linear issue update "{issueId}" --unassign
```

#### label-issue / unlabel-issue

Always use `apply_issue_label "<label>" "{issueId}"` / `remove_issue_label "<label>" "{issueId}"` from the guard above.

#### get-issue-comment

Comment id → body, author, URL. The dedicated CLI has list/update but no single-comment read, so use its documented GraphQL fallback:

```bash
linear api --variable id="{commentId}" <<'GRAPHQL' | jq '.data.comment'
query($id: String!) {
  comment(id: $id) {
    id
    body
    createdAt
    updatedAt
    url
    user { name displayName email }
    externalUser { name displayName }
  }
}
GRAPHQL
```

#### list-issue-comments

The dedicated list command currently returns only its first connection page. Use the CLI's `api --paginate` fallback so lock and marker detection sees the whole history:

```bash
linear api --variable id="{issueId}" --paginate <<'GRAPHQL'
query($id: String!, $after: String) {
  issue(id: $id) {
    comments(first: 100, after: $after, orderBy: createdAt) {
      nodes {
        id
        body
        createdAt
        updatedAt
        url
        user { name displayName email }
        externalUser { name displayName }
        parent { id }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
}
GRAPHQL
```

The JSON array carries `id`, `body`, `createdAt`, `updatedAt`, `url`, user/external-user identity, and parent id for every page.

#### update-comment

```bash
linear issue comment update "{commentId}" --body-file <body-file>
```

#### get-lock

For a PR, delegate to the companion `.ai/trackers/github.md` **get-lock**,
including repository/kind/item, owner identity, exact SHA and failure semantics.
For a Linear issue, return explicit `UNSUPPORTED`: the shared protocol
uses comment election for these issues, never for GitHub PRs.

#### acquire-lock

For a PR, delegate to the companion `.ai/trackers/github.md` **acquire-lock**,
including repository/kind/item, owner identity, exact SHA and failure semantics.
For a Linear issue, return explicit `UNSUPPORTED`: the shared protocol
uses comment election for these issues, never for GitHub PRs.

#### release-lock

For a PR, delegate to the companion `.ai/trackers/github.md` **release-lock**,
including repository/kind/item, owner identity, exact SHA and failure semantics.
For a Linear issue, return explicit `UNSUPPORTED`: the shared protocol
uses comment election for these issues, never for GitHub PRs.

#### get-claim-reset

`{kind}`, `{item}` → latest tracker-audited human `claim-reset` label application
as `{id,createdAt,actor}`, or `null` if none. Read every event page, including past
applications after label removal. Verify the event actor is a human permitted to
manage item labels; bot applications and comment/body text never authorize reset.
A failed/unsupported audit read is not `null`: stop recovery and report the gap.
This cutoff permanently retires claim comments created strictly before it;
same-second/unknown timestamps are uncertain and remain blocking. It does not
relax QA, merge, scheduler reservations or command/process isolation.

For PRs delegate to the companion `.ai/trackers/github.md` **get-claim-reset**.
For tracker issues return an explicit `UNSUPPORTED` recovery result unless this
repository's descriptor implements an authenticated human label-history read.
Do not infer reset authority from an issue's current labels or text. Normal
claim election remains available without reset; a requested but unverifiable
reset blocks takeover and names the missing provider capability.

#### claim-winner

`{kind}`, `{item}`, `LIVE_CLAIM_IDS` (JSON array of comment handles from a complete
fresh **list-issue-comments** read, selected by the skill's live/stale policy) →
`{id,user,body}` for the lowest server creation-order candidate, or `null` when
none is visible. Missing/unreadable/incomplete data is an error, never an empty
success. Require the caller's own id in the fresh candidate set before proceeding.
Ignore explicitly `released`/`withdrawn` comments even if passed as live. Do not
filter by actor: two contenders may share one bot account. Numeric ids compare
numerically; opaque ids use creation time then stable id. The caller repeats the
read/election and performs the post-label ownership check; this is not atomic.

For a PR, delegate to the companion `.ai/trackers/github.md` **claim-winner**.
For a Linear issue, use this descriptor's paginated **list-issue-comments**,
intersect UUID handles with `LIVE_CLAIM_IDS`, exclude terminal comments, and sort
by UTC `createdAt` then UUID (Linear UUIDs are not monotonic). Return the original
UUID, authenticated user identity and body. Tied creation timestamps remain a
visibility race; UUID order is deterministic once both comments are visible.

#### withdraw-claim

`{kind}`, `{item}`, `{commentId}`, full terminal body file, expected authenticated
actor and `Claim-Run` → rewrite only that run's original candidate through **update-comment**,
then read it back through **list-issue-comments**. Retain its legacy first line,
marker and run id; change `Claim-State: active` to `withdrawn` (loser) or `released`
(owner after cleanup), with the reason/winner. Before writing, verify exact item,
comment id, authenticated author and run id; a mismatch stops cleanup. Do not
edit a foreign candidate or delete its label. Return the same id and verified
terminal state; failed update/read-back is a blocker. Never fall back to a new
comment leaving the old active candidate in place.

For a PR, delegate to the companion `.ai/trackers/github.md` **withdraw-claim**,
passing the repository, PR number, GitHub conversation comment id, run identity
and terminal body unchanged. Perform both ownership verification and read-back
against GitHub; never pass a GitHub id to this descriptor's issue comment commands.
For a Linear issue, use this descriptor's own **update-comment** and complete
**list-issue-comments**, preserving the original issue-specific handle and actor.
If the companion predates **withdraw-claim**, perform the same checks using its
GitHub **update-comment** and **list-issue-comments** operations. Missing safe
listing/editing remains a blocker; do not fall back to the issue tracker.

### Pull requests

Every operation in this section executes the same-named operation from `.ai/trackers/github.md`, preserving its inputs, outputs, guards, pagination, and cross-repository rules.

#### get-pr
Delegate to GitHub **get-pr**.

#### list-prs
Delegate to GitHub **list-prs**.

#### search-prs
Delegate to GitHub **search-prs**. Search for a Linear key such as `ENG-123` as plain text rather than a GitHub `#123` reference.

#### create-pr
Delegate to GitHub **create-pr**. Reference the Linear key in the body, then use **comment-issue** to attach the resulting PR URL to Linear.

#### update-pr
Delegate to GitHub **update-pr**.

#### close-pr
Delegate to GitHub **close-pr**. Keep linked Linear issues unchanged.

#### comment-pr
Delegate to GitHub **comment-pr**.

#### attach-image-evidence
Delegate to GitHub **attach-image-evidence**.

#### assign-pr / unassign-pr
Delegate both operations to GitHub.

#### label-pr / unlabel-pr
Delegate both operations and all PR label guards to GitHub.

#### get-pr-diff
Delegate to GitHub **get-pr-diff**.

#### get-pr-files
Delegate to GitHub **get-pr-files**.

#### get-pr-author-association
Delegate to GitHub **get-pr-author-association**.

#### get-label-events
Delegate to GitHub **get-label-events** (PR label history lives on the code host).

#### get-collaborator-permission
Delegate to GitHub **get-collaborator-permission** (repository permission lives on the code host).

#### checkout-pr
Delegate to GitHub **checkout-pr**.

#### review-pr
Delegate to GitHub **review-pr**.

#### merge-pr
Delegate to GitHub **merge-pr**. After a successful merge, call Linear **close-issue** explicitly.

#### mark-pr-ready
Delegate to GitHub **mark-pr-ready**.

#### get-pr-checks
Delegate to GitHub **get-pr-checks**.

#### get-required-checks
Delegate to GitHub **get-required-checks**.

#### get-pr-comment / get-review-comment
Delegate both operations to GitHub.

#### list-review-comments
Delegate to GitHub **list-review-comments**.

### CI runs

#### list-runs
Delegate to GitHub **list-runs**.

#### get-run
Delegate to GitHub **get-run**.

#### get-run-failed-logs
Delegate to GitHub **get-run-failed-logs**.

#### rerun-failed
Delegate to GitHub **rerun-failed**.

#### approve-pending-runs
Delegate to GitHub **approve-pending-runs**.

**Reviewed-SHA binding:** `sha-bound` — inherited from the GitHub operation it delegates to.

#### watch-run
Delegate to GitHub **watch-run**.

### Labels

#### list-labels
Delegate to GitHub **list-labels**; this is the PR label taxonomy setup inspects.

#### create-label
Delegate to GitHub **create-label**.

#### ensure-label-taxonomy
Delegate to GitHub **ensure-label-taxonomy**. Linear issue-label provisioning remains an explicit team-owned setup step described under Label guards. Create `autofix.label` (default `cez-autofix`) in the selected issue team before applying issue-triage proposals; GitHub companion labels do not provision it.
