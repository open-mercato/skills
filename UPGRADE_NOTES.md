# Upgrade notes

Upgrading the skills themselves is easy — re-run `npx skills add open-mercato/skills --skill '*'`
(or `git pull` in a symlinked local checkout) and the new skill instructions are live on the next
invocation. What does **not** auto-update is everything a skill previously **installed into your
repository**. Those files are yours, they may carry your local edits, and the skills execute
against them — not against the copies shipped in this repo:

| Installed artifact | Installed by | Updated how |
|--------------------|--------------|-------------|
| `.ai/trackers/<tracker>.md` (tracker descriptor — the file every tracker operation executes from) | `om-setup-agent-pipeline` | Manual re-sync (see below) |
| `.ai/browsers/<provider>.md` (browser automation and autonomous provisioning operations) | `om-setup-agent-pipeline` | Manual re-sync (see below) |
| `.ai/agentic.config.json` | `om-setup-agent-pipeline`; optional `agentHarness` section by `om-setup-agent-harness` | Re-run the owning setup skill; both preserve unrelated values |
| `.claude/output-styles/om-harness-review.md` (optional) | `om-setup-agent-harness` | Re-run `/om-setup-agent-harness` and review the diff before replacing local edits |
| `.claude/hooks/om-harness/*.sh` + `PreToolUse` entries in `.claude/settings.json` (optional prevention hooks) | `om-setup-agent-harness` | Re-run `/om-setup-agent-harness` and review the diff before replacing local edits |
| `SDLC.md`, `CODE_REVIEW.md`, `BACKWARD_COMPATIBILITY.md`, `AGENTS.md` starter | `om-setup-agent-pipeline` | Regenerated only when missing — edit or regenerate deliberately |
| `.ai/skills/<name>/SKILL.md` repo-local overrides | you | Never touched by upgrades; review them against new skill behavior |

## 2026-12-15 — Spec stage in the ticket lifecycle

Newly generated `SDLC.md` files include a Spec stage between Design and
Implement, naming `om-spec-writing` / `om-auto-write-spec` for authoring,
`om-pre-implement-spec` for readiness review, and `om-auto-implement-spec`
for implementation. The row is included regardless of `discovery.enabled`;
work that does not require a specification skips the stage.

Existing `SDLC.md` files are preserved by setup. Copy the Spec row from the
updated `skills/om-setup-agent-pipeline/references/sdlc-template.md` into the
existing lifecycle table, preserving local edits, or deliberately regenerate
the document after reviewing those edits. No config migration is required.

## 2026-12-10 — `om-qa-batch --cut` opens a QA batch

- New `--cut` action (stabilizer side): refuses while a batch PR is open,
  takes the range from the last green tag (or, when the previous batch
  merged back without one, from that batch's cut base, named with its merge
  commit in the record), branches from the base tip, commits the batch
  record and opens the batch PR with a QA package rendered by the new
  deterministic `scripts/render-package.mjs`.
- **Behavior change:** batches are now detected by
  `qaBatch.batchBranchPrefix`, default `<branchPrefix>qa-` (`stabilize/qa-`),
  instead of every branch under `branchPrefix`, so CI-fix branches under the
  same prefix are no longer taken for batches. Projects whose batch
  branches are named differently set `batchBranchPrefix` (setting it equal
  to `branchPrefix` restores the old detection).
- New optional `qaBatch` keys with defaults: `batchTitle`
  (`chore(ci): QA batch {date}`), `recordPath`
  (`.ai/runs/{date}-qa-batch.md`), `allowedCutters` (`[]`),
  `allowedCuttersFile` (`null`), `allowedCuttersName` (`ALLOWED_LOGINS`),
  `migrationPaths` (`["**/migrations/**"]`). Batch detection also requires a
  same-repository head, so fork PRs are never batches.
  Set `allowedCutters` or `allowedCuttersFile` when a contribution guard
  restricts PR authors.
- The documented merge-back is a merge commit pinned to the green-tagged
  head; never squash or rebase. Allow merge commits for batch PRs in the
  base branch rules before the next merge-back.

## Codex as staged-harness host

Host selection is repository policy. Existing `host: "claude"` stays binding;
`--host codex` does not override it. Deliberately update the shared host setting
to switch conductors, and regenerate bound artifacts. Per-user provider overlays
are not a supported way to switch host across capture/review/staging. The shipped
template omits host so its legacy default cannot silently select Codex; setup
still records the selected active host explicitly.

Refresh `om-harness`, `om-setup-agent-harness`, `om-fix-issue`, `om-implement-feature`, and their installed aliases together. Setup now detects Codex or Claude and records `agentHarness.host`; `--host` may make the choice explicit. Codex setup creates no Claude output styles or settings/hooks. Existing Claude configurations and version 1 artifacts remain supported.

For Codex, regenerate review packets and fresh-host attestations as envelope version 2; do not relabel a Claude artifact. Pass the same resolved `--host` to capture, preparation, and council review. Capture binds the host for stage. Test a bound fresh review and stage in a disposable fixture, not just adapter probes. The Codex host pass is separate from any Codex advisor and never satisfies provider policy. These requirements supersede the historical Claude-only descriptions below.

## 2026-11-28: Opt-in review gate — triage and human acceptance before review

**Additive; nothing changes until you opt in.** An unchanged version-1
`.ai/agentic.config.json` (no `prTriage`, or only `ciScopeFile`,
`areaLabelPrefix`, `acceptanceLabel`) keeps today's behavior:
`om-review-pr` runs `om-triage-pr` inline when triage is missing,
`om-auto-review-pr` claims and reviews as before, `om-triage-pr` adds no
new label, and the merge buddy finishes as before. This holds on an older
`.ai/trackers/*.md` too, as far as it can be done safely: without
**get-collaborator-permission**, `om-review-pr`'s merge gate counts only a
repository `owner` (from **get-pr-author-association**) as core. `member`
and `collaborator` can lack write access, so those authors stay in
`review` with a "refresh the tracker descriptor" message until you re-sync
`.ai/trackers/<tracker>.md`. An external PR still needs a verifiable
acceptance (**get-label-events**), as before.

**Opting in.** Set `prTriage.reviewGate: true`, or configure any of
`acceptedLabel`, `triagedLabel`, `coreTeamFile` or `trustedBots` (an
explicit `reviewGate: false` turns it off again). Then review does not
start until:

1. **Triaged:** the PR carries `prTriage.triagedLabel` (default `triaged`)
   and a trusted `om-triage-pr` comment's `CI-Triage-Head:` equals the
   current head. `om-triage-pr` adds the label with a complete triage and
   removes only that label when triage is incomplete; a workflow should
   remove it on every push. Both `om-review-pr` and `om-auto-review-pr` run
   `om-triage-pr` themselves first when the head is not triaged, then check
   again, so chained runs never dead-end.
2. **Accepted (external authors only):** `prTriage.acceptedLabel` (default
   `human-triage-accepted`) was added by a human core maintainer, verified
   through the label history. Bots and `trustedBots` never count; a
   maintainer who accepts and then reviews in their own session does.

An opted-in example (open-mercato's):

```json
"prTriage": {
  "acceptanceLabel": "needs-triage",
  "acceptedLabel": "human-triage-accepted",
  "triagedLabel": "triaged",
  "coreTeamFile": ".github/core-team.json",
  "trustedBots": ["open-mercato-maintenance[bot]", "open-mercato-assistant[bot]", "dependabot[bot]"]
}
```

With the gate on, the defaults are `acceptanceLabel: "needs-triage"`,
`triagedLabel: "triaged"` and `coreTeamFile: ".github/core-team.json"`;
with it off they stay `null` (permission-based core check, no acceptance
draft, no triaged label).

**Before you opt in:**

- **Refresh tracker descriptors.** Re-sync `.ai/trackers/<tracker>.md`
  from the shipped template (or run `om-apply-upgrade-notes`). It adds
  **get-label-events** (who added a label, complete history) and
  **get-collaborator-permission** (normalized repository permission) for
  GitHub, GitLab and Forgejo; Linear and Jira delegate both to GitHub. An
  older descriptor without them fails closed: external PRs are never
  accepted and the skipped report says "tracker descriptor too old".
- Create the `triaged`, `human-triage-accepted` and (if used)
  `needs-triage` labels, then run `om-triage-pr --open` once so open PRs
  get the triaged label.
- Add the core team file on the base branch: a JSON array of logins, or an
  object with a `logins` or `members` array (for example
  `{"source": "...", "updated": "...", "logins": ["alice"]}`). When set it
  is the only source, logins compared case-insensitively; a missing or
  unreadable file makes every author external. Or set
  `coreTeamFile: null` to use `write`/`maintain`/`admin` permission.
- **Your automation account's own PRs** need acceptance unless the account
  is in the core team file (or has write access when `coreTeamFile` is
  `null`) or in `prTriage.trustedBots`.
- `trustedBots` entries must end in `[bot]`, match only bot accounts
  (`app/<slug>` authors are read as `<slug>[bot]`), and still need triage
  and a human core approval before `merge-queue`.
- **A generic `needs-triage` label already in use?** Point
  `acceptanceLabel` at a dedicated label: every PR carrying it gets an
  acceptance draft and an external PR carrying it stays out of
  `merge-queue` until a valid acceptance exists. A valid human core
  acceptance satisfies the merge gate even if the marker is still on the
  PR; the open-mercato workflow removes the marker on a valid acceptance.
- The three gate labels can never be a protected label (`qa`, configured
  `labels.pipeline`, `qaGateLabel`, `qaReadyLabel`, human verdict, batch,
  approved-design or automerge labels); the config load stops before any
  tracker access when one collides.
- Under `--orchestrated` a gate miss returns `outcome=waiting-triage` or
  `outcome=waiting-acceptance`; `om-auto-merge-buddy` waits and revisits
  (no `automerge-blocked`, no attempt) and re-checks acceptance before it
  merges, so a removed acceptance label on the same head stops the merge.

**Label rename with a bridge.** `human-triage-accepted` replaces
`accepted`. For this release cycle both count, with the same human and
core provenance checks, in the review gate and in `om-review-pr`'s merge
gate. **Release 1.4.0 removes the legacy `accepted` label**: relabel open
accepted PRs with `human-triage-accepted` before upgrading to it.

## 2026-11-26: PR routing with `om-triage-pr` and `om-review-pr`

Additive; existing skills and their labels are unchanged.

- New skill `om-triage-pr` sets category, priority, risk, the QA lane (the
  same `humanQaPolicy` rules `om-auto-review-pr` uses) and, with
  `prTriage.ciScopeFile`, CI level and area labels from that file. It is
  raise-only and writes one comment per PR whose last line is
  `CI-Triage-Head: <sha>`; a CI check can require that line from a trusted
  identity on the current head.
- New skill `om-review-pr` gives the merge decision without an autofix loop:
  the `om-code-review` checklist, hosted CI on the head instead of the local
  validation gate, approve or request changes, raise-only routing labels,
  and `merge-queue` only when every gate holds. Resolves `baseBranch: "auto"`
  through the tracker before target filtering, inspects atomic claims without
  acquiring them, and requires current-head QA evidence and CI for the final
  routing labels (including raises made by delegated triage). Human QA vetoes
  and other reviewers' outstanding changes requests remain holds.
- Optional config object `prTriage` (`ciScopeFile`, `areaLabelPrefix`,
  `acceptanceLabel`). Without it, triage sets no CI label and drafts no
  acceptance. Create the level and area labels your scope file names before
  pointing `ciScopeFile` at it, and list the login triage posts as in
  `humanQaPolicy.trustedTriageAuthors` when it is not the automation
  identity.

## 2026-11-25 — Batch QA: a batch-check lane and `om-qa-batch`

Additive; nothing changes until a project opts in.

- `humanQaPolicy.batchCheckLabel` (default `null`) and `humanQaPolicy.batchPaths`
  (default `[]`) add a batch lane to `om-auto-review-pr` triage: work a human
  should look at after merge, in the next batch, gets the label next to
  `needs-qa` and is never held back from merging. With the label set, rules
  3.8 (hard-to-automate interactions) and 3.9 (UI file safety net) move from
  the human lane to the batch lane, and `whenUnsure: "batch"` becomes valid.
  Create the label in the tracker before enabling it.
- New skill `om-qa-batch` and optional config object `qaBatch` (batch branch
  prefix, verified-batch tag prefix, project smoke file, in-progress, bug and
  blocker labels, automatic QA evidence labels, trusted `testers` logins).
  Create the in-progress,
  bug and blocker labels you configure; the defaults are `qa-in-progress`,
  `bug` and `qa-blocker`.
- Batch write actions retain the collection's action-scoped atomic claim
  and one label-rationale comment. The tester's separate in-progress label
  remains while testing; disabled or unverifiable claim labels block writes.
  `--range` and `--since` stay read-only. Human verdict safeguards are unchanged.
- The classifier keeps unresolved failed QA and stale/unverified approvals in
  must-test. Its optional normalized `qaApproval` input carries the qualifying
  grant's tested head and whether it came from a human; an arbitrary comment
  containing a SHA never proves coverage. Malformed triage records are ignored.
- Consumers that parse the `qa-triage v1` block may now see `lane: "batch"`,
  which means the auto lane plus the batch-check label.

## 2026-11-23 — Preserve legacy Merge Buddy scheduler checkpoints

Update `om-auto-merge-buddy` through the normal shared-skill installer before
resuming older `.ai/meta/merge-buddy.json` checkpoints. Version-1 records accept
UTC `Z` and `+00:00` timestamps, including microseconds, without rewriting
process-start reservation identity. Known legacy plan/reason/scheduling fields
are recovered while attempts, findings, evidence and protected approvals remain
intact. Missing work times stay unknown; old object-valued readiness policies
are retained as history and require fresh gate verification.

The migration is idempotent and requires no reset or manual state deletion.
Unsupported parseable shapes stop with the original state preserved; malformed
reservations and foreign repository/user/version state still block recovery.
Keep the existing transaction lock, backup/quarantine and positive owner/delegated
process liveness checks. Historical plan completion never authorizes a merge.

## 2026-11-20 — Specs with UI get a mockup prototype by default

`om-spec-writing` now builds a clickable low-fi mockup with `om-mockup-prototype`
(new `--spec` mode) for every spec that adds or changes a user-facing UI and
links it as `Proposed prototype:`. `om-auto-write-spec` — and everything that
delegates spec authoring to it — inherits this and screenshots the prototype as
the proposed-UI evidence instead of authoring static HTML mockups. Prototypes
land under `paths.prototypes` (default `.ai/prototypes`) in `specs/<slug>/`.
Specs without UI are unaffected. Opt out per run with `--no-mockup` (alias
`--no-mockups`), by declining mockups in the request, or by supplying your own
mockups. `om-auto-write-spec` also posts the mockup's screens as inline
screenshots in one `📸 UI mockups` PR comment; a later post marks the earlier
one superseded. No config or descriptor migration; install `om-mockup-prototype`
to get the prototypes — without it specs record `Mockups: skipped` and continue.

## 2026-11-20 — Immediate automerge is label-driven

- Create `automerge-now` in the tracker and update both fixers and the merge buddy
  together. Replace uses of the removed `--automerge-force` flag with the
  `automerge-now` label on the issue or PR. Audit old PRs and issues carrying
  `automerge-force` before adding the new label, because the pair deliberately
  changes approval policy. A lone issue force label grants no authority.
- The buddy owns the merge. The label pair posts an audit notice and uses
  automated CR, real CI (local or hosted), and auto-QA when required. Explicit
  vetoes and prepare-only policy still apply. The fixers' `--automerge` flag
  still prepares and queues a PR.
- Keep `automerge-signal-3-passes-local-ci-checks` in `labels.meta`. A complete
  local `validation.commands` run can satisfy CI while host checks are pending.
  Current host failures invalidate it. Sync the SDLC and tracker documentation
  if locally installed copies describe the old direct merge route.
- A human QA verdict drops `needs-qa` while retaining its QA requirement
  and any explicit veto. Auto-QA findings return to review/autofix.

## 2026-11-19 — Opt-in release of held CI during review

`om-auto-review-pr` can now release CI that the code host holds for fork or
first-time contributors (GitHub `action_required` workflow runs), so a reviewed
PR gets CI results without a separate manual approval. It is **off by default**:
add `"approveHeldRunsOnReview": true` under `ci` in `.ai/agentic.config.json` to
enable it. With it on, the skill releases runs only after reviewing the diff, only
for that exact head SHA, and never when the diff touches CI, build, dependency or
tooling definitions; it uses the existing **approve-pending-runs** operation,
and only when the tracker descriptor declares that operation
`Reviewed-SHA binding: sha-bound`. The decision runs through the bundled
`om-auto-review-pr/scripts/held-ci-gate.mjs` helper. GitHub (and Jira/Linear,
which delegate to it) is `sha-bound`; GitLab's merge-request pipeline trigger
cannot be bound to a SHA and is `not-sha-bound`, and Forgejo is `unavailable`,
so both stay manual. Re-sync `.ai/trackers/*.md` to pick up the declarations —
an installed descriptor without one is treated as unbound and never released
automatically. The GitHub command now also re-checks each listed run's
`head_sha` before approving it. Repositories that leave the key unset see no
behavior change.

## 2026-11-19 — Optional narrower QA gate label

Two optional config keys let a repository keep `needs-qa` for automatic QA and
reserve the merge gate for changes that need a human tester:
`qaGateLabel` (default `"needs-qa"`, so nothing changes unless you set it) and
`qaReadyLabel` (default `null`). With `qaGateLabel` set to, for example,
`needs-human-qa`, `om-auto-merge-buddy` and `om-auto-review-pr` apply that
label to protected and human-only PRs, and the merge skills block only on it.
Create the labels before enabling the keys. `qaReadyLabel` is owned by the
repository, typically a workflow that adds it once a gated PR has an approving
review, green CI and no conflicts, and removes it on every push.

## 2026-11-09 — Serialize housekeeping writes per issue

Refresh `om-auto-manage-issues` to acquire a short per-issue ownership claim for
labels, body changes and comments. Scanning, analysis, dry runs and unchanged
issues remain read-only. Re-read the issue and every comment after acquisition,
then recompute the delta so a previous winner's changes are not repeated. Release
on every exit and before delegated spec authoring; linking its result takes a
fresh short claim. Existing assignees, human holds and foreign claims remain
protected. Use the atomic Git-host descriptors introduced with issue #127. Git-host writes
require authenticated repository-write transport and a verified `in-progress`
label; disabled/missing claim labels and permission/missing-operation failures
block writes instead of selecting fallback.
Linear/Jira issues retain explicit comment election and its documented visibility
limits. No new tracker operations or configuration keys are introduced.

## Merge queue startup recovery

Refresh `om-auto-merge-buddy` to enable a startup sweep of stalled claims,
including inspection of queued PRs absent from local scheduling state. Claims
without a matching reservation and authoritative owner/delegate evidence are
reported only, never automatically released. Two hours without
activity makes a claim a candidate; automatic release additionally requires
positive proof that its owner and all delegated work have stopped. Live, remote
or unknown owners remain protected. Exact-owner cleanup and expected-SHA lock
release prevent deleting a successor. No descriptor/schema migration, expiring
lock, new merge permission or claim-protocol downgrade is introduced.

## GitLab and Forgejo atomic claims (provider parity)

Refresh GitLab/Forgejo descriptors and all claim consumers together. Both now
implement **get-lock**, **acquire-lock** and **release-lock** using Git's explicit
empty-expected-value acquisition lease and expected-SHA release lease. GitLab
reserves `refs/heads/om-locks/{kind}-{number}` branches; Forgejo reserves
`refs/om-locks/{kind}-{number}`. Never change namespaces while claims are active.
Lock metadata has an empty tree and no parents; its API-verified base is only
a `baseSha` field, so ownership checks do not clone project history/content.
API reads resolve the target's canonical repository URL, including instance host;
Git transport must already be authenticated for that target. Repository push
permissions, protected refs, signing rules and hooks remain enforced; failures
block acquisition without falling back to comments or changing credentials.
Review namespace filtering for CI/webhooks; helpers do not disable pipelines.

Client-created Git metadata has no trusted server receipt time. `createdAt` is
`null`; optional `metadataCreatedAt` is diagnostic only. Do not use it for reset
cutoffs or time-based stale takeover. Until a server creation-time audit is
implemented, those recovery paths stop; explicit authorized force recovery still
requires verified stopped workers/local leases and deletes only the observed SHA.
Human `claim-reset` audit support remains GitHub-only. Linear/Jira issues retain
comment election; their GitHub PRs delegate atomic ownership to GitHub.


## Atomic GitHub claims and comment audit ids (issue #127)

Refresh every claiming skill and committed tracker descriptor together. GitHub
now uses `refs/om-locks/{kind}-{number}` with atomic create-only ownership and a
unique metadata commit binding owner/run/item. Comments keep their ids, legacy
prefixes and run/state fields, adding `Claim-Lock` and `Claim-Lock-SHA` for audit.
Verify `in-progress` as the mandatory second check; missing/disabled labels block
claims. Confirmed unassignable bots omit only assignment. Same login is never
proof of the same run.

Additive operations: **get-lock**, **acquire-lock**, **release-lock**, plus the
previous **get-claim-reset**, **claim-winner**, **withdraw-claim**. Split providers
route GitHub PR lock operations to the code-host companion; issue providers
explicitly lacking an atomic primitive retain comment election. GitHub older
custom descriptors must upgrade before acquisition. Permission/API/transport
failures never select fallback. Use `om-apply-upgrade-notes` to report gaps and
preserve customizations. Non-atomic older providers retain complete comment-list
and safe in-place-edit fallback.

GitHub requires contents-write and authenticated Git push transport. Lock commits
reuse the configured base tree and do not alter project branches. Release removes
owned labels, marks the comment released, then compare-and-deletes the exact ref
SHA using Git's explicit expected-SHA lease. Do not replace this with REST DELETE:
it has no generation guard and can erase a new owner after recovery. Never change
credentials, disable hooks or force-push project branches for lock maintenance.

Human UI recovery: stop the runner/workers, add `claim-reset` in GitHub Labels.
Audit that human event; retire only the exact older lock, then compete for a new
create-only lock. A successor SHA stops old cleanup. Historical reset cutoffs
survive label removal; remove/reapply to reset again. Other providers without
authenticated UI audits report unsupported recovery. Local leases, QA and merge
gates remain binding; no lock or label can cancel a command already running.

Normal GitHub acquisition is atomic. Comment fallback retains eventual-visibility
races; recovery still depends on correct stale/human liveness decisions. Old
installed claimers ignore refs, so mixed-version runs are not safe concurrency.

## 2026-11-03 — AI context rotation uses one archive per batch

- Refresh `om-ai-context-maintenance` to combine all eligible folders and plans
  from one invocation into a single `rotated-before-<cutoff>.tgz` archive, rather
  than leaving one archive per artifact. Later nonempty batches select an unused
  numeric suffix without replacing prior archives. Empty selections add none.
- Existing per-artifact archives remain readable and untouched. No installed
  descriptor or pipeline config change is required. If an unmerged rotation PR
  used per-artifact output, regenerate that PR from its original tracked sources
  with the updated helper; do not nest its archives into the new batch.
- All file hashes and metadata are verified before any source deletion. Restored
  sources or failed-deletion remnants already included in a recognized batch
  remain protected on reruns; unreadable/unsafe batches require recovery first.

## 2026-10-31 — Human-confirmed issue autofix triage

- Install `om-auto-issue-triage` to propose useful, still-relevant open issues with bounded work, then mark only human-confirmed issues. Dry runs never mutate the tracker. Active or uncertain claims and already queued issues are skipped; assignees alone are preserved. Scope may include bugs, maintenance and decided features. Existing issue implementation/spec/review/QA/CI gates remain unchanged.
- New additive config: `autofix.label` defaults to `cez-autofix`; `autofix.eligibility` defaults to `lookbackDays: 30`, `analyzeLimit: 100`, `limit: 20`, `excludeLabels: ["blocked", "do-not-fix"]`. Preserve explicit existing labels and eligibility values. No worker is installed or started.
- Re-sync tracker descriptors for `search-issues` empty-query enumeration and issue queue-label provisioning. GitHub caps enumeration at 1000 and discloses truncation; GitLab and Forgejo paginate; Linear/Jira omit the text filter for empty searches. Linear team labels require separate issue-tracker provisioning; the GitHub companion does not create them. Jira issue labels remain free-form.
## 2026-10-31 — `om-auto-merge-triage` and automerge eligibility

- **New skill `om-auto-merge-triage`** proposes which open PRs should get the `automerge` label, and labels only the ones a human confirms. A run without `--apply` is a dry run: it shows a ranked proposal and stops at `⚠ NEEDS HUMAN CONFIRMATION`, changing nothing in the tracker. It never reviews, fixes or merges; `om-auto-merge-buddy` still does that.
- **New config section `automerge.eligibility`**, set by re-running `/om-setup-agent-pipeline` (new interview question) or by hand. The section holds the ordered `tiers` (default `qa-approved`, then `ai-judgment`, then `security` or `small`, then `trusted-author`, then `fixes-issue`), `smallPrFileLimit` (`10`), `aiJudgment.staleAfterDays` (`7`), `securityLabels`, `trustedAuthors`, `excludeAuthorAssociations` (`first-time-contributor`, `outside-collaborator`, `none`), `excludeLabels`, `lookbackDays` (`30`), `analyzeLimit` (`100`) and the output `limit` (`20`). Configs without it use these defaults.
- **Windows and limits.** Each run looks at one window of open PRs: the last `lookbackDays` by default, or the oldest window with `--from-oldest`; `--window <n>` scrolls to the next one. At most `analyzeLimit` PRs are gated and ranked by label-based tiers, and only the top `limit` shortlist gets AI judgment. The proposal ends with commands to label all PRs, label selected ones, or scroll to the next window.
- **AI judgment** checks that a PR makes sense, fixes an important problem and is close to merge. It inspects the current diff, reviews, screenshots and test evidence, giving older PRs and bounded requested changes extra attention. The default exclusions are now `do-not-merge`, `blocked` and `qa-failed`. Requested changes require a positive judgment before any tier can propose a PR; review, QA and CI gates still apply. Explicit existing tiers and exclusions are preserved: add `ai-judgment` to the desired tier and remove `changes-requested` from exclusions to opt into rescue.
- **Tracker descriptors: re-sync `.ai/trackers/<tracker>.md`.** This adds the operation **get-pr-author-association**, which returns the PR author's normalized association. GitHub maps it from `author_association`, and GitLab and Forgejo derive it from membership and merge history. Jira and Linear delegate to GitHub. Without it, the triage rejects every PR whose author is not in `trustedAuthors`, with a re-sync hint. The `automerge` label description now reads "Human-confirmed".

## 2026-10-31 — `om-auto-merge-buddy`, the `automerge` label, and orchestrated mode

- **Label a PR `automerge`, and a scheduled `om-auto-merge-buddy` run brings it to three signals.** The run works the queue one PR at a time within a time window (default 2 hours). The signals are code review, QA, and CI, each recorded as a label: `automerge-signal-1-cr`, `automerge-signal-2-qa`, `automerge-signal-3-ci`. `prepare-to-merge` gives a PR with all three signals `merge-queue`. The missing-config default is now `prepare-and-merge`: it is squash-merged, guarded by the head SHA and bypassing other labels and host merge rules; the three signals are the gate. Slow CI is parked under `ci-monitoring`, and a PR that cannot be fixed is parked under `automerge-blocked` until a human removes that label. Due/owned actionable work takes priority; the current user is assigned and verified at the first actionable step. `om-merge-buddy` stays read-only, and `om-approve-merge-pr` is unchanged.
- **Signal records now include the target branch.** Legacy records without `base` are re-evaluated once. Every visit and final merge rechecks current approval/QA/CI evidence even on an unchanged head, so retargets and revoked approvals cannot reuse stale green signals. `--window 0` is one complete snapshot pass without a deadline reserve; waiting-human PRs notice fresh QA notes without requiring label changes. Fork carry-forward opens the replacement before updating its tracked handoff, then re-reviews the final metadata head.
- **Deferred findings are tracked automatically.** Refresh `om-auto-merge-buddy` and its three orchestrated stage skills together so explicitly deferred findings remain in their evidence reports. The buddy invokes `om-followup-issue-from-pr` with a stable specific comment URL, deduplicates open and closed issues, and preserves unresolved filing work across runs. Install that helper to enable filing; missing helper or incomplete search leaves the item pending rather than inventing an issue. Re-sync the GitHub descriptor so **search-issues** honors `open`, `closed` and `all`. Blocking findings still block their signals.
- **Optional `om-auto-merge-buddy --force` risk override.** It skips only the risk-high integration-evidence requirement and risk-high self-QA exclusion for the current invocation. Review, actual findings, configured validation, real required QA, CI and the head guard remain. The buddy uses the distinct orchestrated child flag `--skip-risk-checks`, never a child’s claim-takeover `--force`. Refresh all three stage skills together; override provenance is recorded in status/review/QA/run evidence, and a later non-force run rejects approval derived from the expired override. Existing behavior stays strict.
- **Every visit reconciles evidence at entry.** Signal labels and matching records no longer avoid scope analysis: compare each evidence revision with the current head, inspect real files/patches/commits and tested behavior, then record retention, reasoned carry-forward, delta review, QA or CI actions before stages. Clean automatic target merges are the only CR carry-forward; backend changes affecting a tested UI flow still require QA. Missing evidence, unknown scope or a manual/forged label never proves a signal.
- **Optional `--skip-pre-existing-ci-errors`.** The buddy and its orchestrated CI-fix stage can waive an individual completed failure only with actual matching workflow/job context, unchanged relevant CI definitions and identical diagnostic/root cause on the exact current target SHA. Unknown, pending, unreadable or new failures stay unsatisfied. The invocation-only policy and both runs’ proof are recorded; strict later runs reject waived CI records, and target advances/reruns force a fresh comparison. Refresh both skills together. No test or CI definition is weakened and configured local validation is unchanged.
- **Config-first merge and native-review policy.** Missing `automerge.mode` now defaults to `prepare-and-merge`; existing explicit `prepare-to-merge` stays honored. New boolean `automerge.requireIndependentReview` defaults false. CLI `--mode`, `--require-independent-review` and `--skip-independent-review` override current config; conflicting flags or invalid values stop. Native approval is optional by default after real automatic review resolves inherited findings; strict mode requires fresh current-head independent native approval without rerunning an already valid automated stage. Status/scheduler policy never grants a later strict pass. Standalone review/merge gates remain unchanged; no live merge is performed by installation.
- **Safe local dashboard controls and evidence detail.** PR title links, CR/QA/CI badges, checkpoint provenance, optional trusted GitHub QA thumbnails and UTC merge times expose actual recorded work. Trash/Undo publishes CSRF/identity/version-protected local inbox requests; only the scheduler consumes them under its lock and persists reversible dismissals. Pending removal is explicit, live/unknown work stays protected, GitHub is never changed, and concurrent startup reuses one exact-root/build listener.
- **Automatic QA is the default for missing approval.** New `automerge.defaultToHumanQa: false` routes required approval/testable gaps to real orchestrated QA/sign-off while reusing covered evidence; `--human-qa`/`--auto-qa` override config. Only verified actual blockers/ineligibility or explicit human preference require human action. No approval is fabricated and actual CI state is preserved.
- **Concrete status reasons and supported timing only.** Every buddy visit/transition rewrites the existing status comment with the specific gate/revision/failure, action owner, retry condition and evidence; structured reasons persist through local state, journals and dashboard detail. Changed facts advance semantic `updatedAt` even under an unchanged outcome; recheck time is separate. Dashboard unknown/empty timing placeholders are omitted, zero-known readiness cards hidden, and scheduled next checks never claimed as merge ETAs.
- **Local one-file React dashboard and measured readiness.** The buddy launches/reuses a read-only offline loopback dashboard on port `5050` by default; `--dashboard-port` changes it and `--no-dashboard` skips all startup/probing. Embedded pinned React/ReactDOM and logo need no runtime install/network. Active/queued and per-day merged data refresh every five seconds; errors retain the last good snapshot. Recorded first-start/current-head readiness/merge timestamps measure wall-clock durations including CI waits; unknown history stays unknown.
- **Daily confirmed-merge JSONL journal.** The primary root’s local `.ai/meta/merge-buddy-merged-YYYY-MM-DD.jsonl` stores exactly one latest final-status/plan/evidence record per repository/PR, dated by the tracker-confirmed UTC merge day. Atomic locked upsert makes retries and later updates idempotent; journal failure retains cleanup tracking, and ready/closed-unmerged PRs are excluded. Fencing tokens/process internals stay private.
- **Durable merge-buddy scheduling.** Active PR plans, progress and UTC next checks now persist in the primary working tree’s local `.ai/meta/merge-buddy.json`, shared across linked worktrees with an OS lock and atomic writes. Due tracked and owned actionable work precedes new queue admission; the first actionable step assigns/verifies the current user. Plan checkpoints update the existing status comment. `--reset` empties only local scheduling; `--fresh` changes only the run log. Neither clears tracker claims, evidence or invocation gate rules.
- **Reuse completed same-head auto-QA PASS before stage 2.** The buddy accepts trusted write-author starter/report/completion history, even when the author differs from the current automation account. Legacy `Verified` short SHAs must resolve uniquely to the full current head. This grants only the QA signal without `qa-approved`, self-sign-off or force, including evidence-only/risk-high reports with coverage notes; no new attempt is counted. Newer trusted FAIL, revocation, missing/deleted evidence or head changes invalidate it. Standalone QA and non-automerge manual-approval rules are unchanged.
- **New `--orchestrated` flag** on `om-auto-review-pr`, `om-auto-qa-pr` and `om-auto-fix-pr`. The orchestrator owns the claim and labels; the sub-skill does its core work, skips its own claim, label, handoff and CI-wait steps, and ends with a `RESULT:` line. Upgrade these three skills together with `om-auto-merge-buddy`. An older sub-skill without the flag parks only the PRs that need it, with an upgrade hint. Standalone behavior is unchanged.
- **Carry-forward PRs copy labels.** A fork carry-forward copies applicable source labels before the original closes, including custom labels and the automerge label. It does not copy QA approvals, `in-progress`, or `ci-monitoring`. Under `--orchestrated`, the replacement is reported as `replacement=<n>`, and the orchestrator continues on it in the same run.
- **Existing PRs use their own target branch.** `baseRefName` now drives base updates, required checks, review diffs, and plan lookup, including for release and feature branches. The configured `baseBranch` remains the default for new PRs.
- **New config keys** under `automerge`: `label` (default `automerge`), `mode` (`prepare-and-merge`), `requireIndependentReview` (`false`), `windowMinutes` (`120`), and `maxAttempts` (`3`). Configs without them keep these defaults.
- **Run log and resume.** Every `om-auto-merge-buddy` run writes `<paths.runs>/merge-buddy/<date>-<time>-<run id>/` with `RUN.md` (every executed step, UTC-dated), `HANDOFF.md` (step in flight, remaining queue, next action) and `NOTIFY.md`. When the window closes, the final handoff records the remaining queue and next action (`Status: window-ended`) and the next run continues from it; a run that dies leaves its handoff `open` and the next run resumes it. `--fresh` starts over instead. The folder stays local: add `<paths.runs>/merge-buddy/` to `.gitignore`, and persist it between CI jobs to resume across scheduled runs.
- **Tracker descriptors: re-sync `.ai/trackers/<tracker>.md`.** This adds the new operation `approve-pending-runs`. On GitHub it approves `action_required` workflow runs, on GitLab it starts the parent-project pipeline for a fork MR, and on Forgejo it answers `APPROVAL_UNAVAILABLE` (approve from the web UI). It also adds the head-SHA guard and the `bypass-protection` form of **merge-pr**: `--admin` on GitHub and `force_merge` on Forgejo; GitLab has no bypass form and refuses. Finally, it adds the new labels to **ensure-label-taxonomy**.
- **Create the labels** by re-running `/om-setup-agent-pipeline`, whose label step now includes `automerge.label`, the three signal labels, and `automerge-blocked`. You can also add them by hand.

## 2026-10-08 — Shipped Forgejo tracker provider

- **Forgejo repositories can run the whole pipeline**, self-hosted or on Codeberg. Select `forgejo` to run issues, pull requests, reviews, CI (commit statuses and Forgejo Actions), and labels through the Forgejo REST API. It is stand-alone, so no `.ai/trackers/github.md` companion is installed.
- **Setup:** have `curl` 7.76+, `jq`, and Forgejo 16+. Export a token for the host as `FORGEJO_TOKEN_<HOST>` (e.g. `FORGEJO_TOKEN_CODEBERG_ORG`) or `FORGEJO_TOKEN`, with the scopes `write:repository`, `write:issue`, and `read:user`. A service account is recommended. Then re-run `/om-setup-agent-pipeline` and pick `forgejo`; there is no host auto-detection.
- **What differs on Forgejo**, all inside the descriptor:
  - drafts are `WIP:` title prefixes;
  - CI checks are commit statuses, so any CI works;
  - run operations need Forgejo Actions and answer `RUNS_UNAVAILABLE` otherwise;
  - **rerun-failed** reports a re-run link (`RERUN_UNAVAILABLE`) by default, because the Forgejo 16 API cannot re-run a job. Switch it to `dispatch` in `.ai/trackers/forgejo.md` for unattended runs; that mode diagnoses but leaves the PR check red.
- **For every repository:** `om-auto-fix-pr` now treats `RERUN_UNAVAILABLE` as an unconfirmed flake, and the lint gate rejects Forgejo API helpers in skill content outside the tracker descriptors. No migration is needed: the config schema and operation names are unchanged.

## 2026-09-14: Detailed screen design with `om-ux-design`

`om-ux-design` creates detailed connected screens from a spec or selected backlog
scope. It reuses a repository's prototype runtime, components and design rules;
portable HTML is available when needed. Install it through the collection's usual
installer and add it to the delivery Designer role when updating an existing SDLC.
Existing setup files are not rewritten automatically.

Keep `om-mockup-prototype`: it is the neutral discovery skill from #107. The new
skill is based on the unreleased #106 import, not a rename of that released
capability. If you installed #106 directly, inspect your local override before
moving any specialized instructions into `.ai/skills/om-ux-design/`. Do not move
discovery output or rename existing prototype IDs/storage keys. Export browser
feedback before changing its host or port, retain operation IDs/tombstones, and
keep accepted source versions available.

No new setup questions are required. `paths.prototypes` keeps its existing value
or `.ai/prototypes` default. `designTokens` is optional and unset by default; the
portable helper uses `.uxproof/tokens.json` first, then that explicit path, the
conventional snapshot and its bundled default. The helper accepts both the flat
extraction format with themes and the old snapshot format. A malformed selected
source or missing explicit snapshot fails instead of silently using other colors.

Use a proposal link until a concrete version is accepted. Preserve accepted
`Prototype:` references when editing; new source changes require renewed visual
verification and the owner's acceptance before replacing that authoritative link.

## 2026-09-22 — Shipped GitLab tracker provider

- **GitLab repositories can run the whole pipeline.** Select `gitlab` to run issues, merge requests, reviews, CI pipelines, and labels on gitlab.com or a self-managed instance through `glab` (REST v4 via `glab api`). It is stand-alone: no `.ai/trackers/github.md` companion is installed.
- **Setup:** install and authenticate `glab` (`glab auth login`, with `--hostname` for self-managed) and have `jq`, then re-run `/om-setup-agent-pipeline`. It defaults to `gitlab` when `origin` is on a GitLab host, installs `.ai/trackers/gitlab.md`, and offers to create the label taxonomy as project labels (group labels with the same names also satisfy the guards).
- **What differs on GitLab**, all inside the descriptor: skills' "PR" is a merge request and `PR: #<n>` carries its iid; drafts are `Draft:` title prefixes; review verdicts are native approvals plus a marker note; comment ids are handles such as `merge_requests/12/345`; required checks are every non-`allow_failure` job of the head pipeline. `Closes #N` auto-closes only on merges into the default branch.
- **No migration for existing repositories.** The config schema and tracker operation names are unchanged. The lint gate now also rejects direct `glab` calls in skill content outside the tracker descriptors.

## 2026-09-19 — `set_pipeline_label` removes competing labels under zsh

`set_pipeline_label` in the GitHub tracker descriptor iterated the pipeline labels with
`for label in $PIPELINE_LABELS`. zsh does not word-split an unquoted parameter expansion,
so under zsh (the default login shell on macOS) the loop ran once with the whole string as
one label, removed nothing, and pipeline labels silently stopped being mutually exclusive.
The loop now splits on newlines through `read`, which behaves the same in sh, bash and zsh,
and `scripts/test-tracker-providers.mjs` runs the function under each available shell.

- **Migration:** re-sync `.ai/trackers/github.md` (and the companion copy installed next to
  `linear.md` or `jira.md`) from `om-setup-agent-pipeline`'s shipped descriptor, or replace
  the `set_pipeline_label` body by hand. A repository whose copy still contains
  `for label in $PIPELINE_LABELS` is affected whenever a skill runs under zsh.

## 2026-09-09 — New skill: om-mockup-prototype, neutral discovery flows

`om-mockup-prototype` creates a neutral clickable prototype after the first
synthetic panel, before `om-discover --refresh` and the backlog. Install it with:

```bash
npx skills add open-mercato/skills --skill om-mockup-prototype
```

It uses `paths.prototypes` (default `.ai/prototypes`) without setup questions and
writes a new revision under `discovery/<slug>/`. The output fields are
`Prototype:`, `Prototype context:`, `Verification:`, and `Next:`. Existing
`.uxproof/` files and application code stay unchanged. Moodboards and final
visual decisions belong to the later detailed design stage.

The former branch-local name was never released, so there is no migration or
compatibility alias. Existing prototype revisions are preserved on refresh.
Synthetic panel invocations now keep report, transcripts, screenshots and a
persona snapshot in separate session directories. Consumers follow the returned
`Walkthrough:` path; older flat reports remain readable.

Update local discovery overrides to offer the prototype before refreshing the
brief; a synthetic walkthrough or prototype approval does not satisfy readiness.


## 2026-09-08 — The generated SDLC.md names the QA and design skills it always had

The lifecycle table drove every stage with a skill except one: QA read `QA reviewer (manual)`, and no QA or design skill appeared anywhere in the document. `om-prepare-test-env`, `om-auto-qa-pr`, and `om-integration-tests` have shipped for months and are documented on the QA role page; a reader of `SDLC.md` alone would conclude QA is the stage the collection does not help with, and a role matrix drawn from this file says so in as many words. Four additive changes to `skills/om-setup-agent-pipeline/references/sdlc-template.md` and to this repository's own `SDLC.md`:

- **The QA row names its tools.** Boot the app once with `om-prepare-test-env`, walk the change with `om-auto-qa-pr` (screenshots and a pass/fail report, no labels touched by default), keep the flow worth keeping as `om-integration-tests` coverage. The "Done when" column follows the QA gate: a reviewer grants `qa-approved`, or the documented self-QA exception applies below `risk-high` with evidence pinned to the current head.
- **A Design row between Claim and Implement**, driven by `om-ux-shape` or a human designer, scoped to user-facing changes and skipped by every other ticket. Its "Done when" is the flow and its states being decided, not an artifact.
- **The Review loop row gains the design pass.** `om-ux-review-pr` walks a user-facing PR's screens; the row states that it is advisory and does not hold the merge, which is the behavior the skill already had.
- **A Designer role and a rewritten QA reviewer role.** "Manually exercises" became "manual means a person judges the result and owns `qa-approved`; it does not mean the work is unassisted" — the distinction the previous phrasing lost. `om-ux-setup` is named in *Amending this process* as one-time setup, next to `om-setup-agent-pipeline`, because a design contract is not a per-ticket stage.
- **Migration:** an existing `SDLC.md` is never regenerated, so copy the QA row, the Design row, the Review loop row, and the two role bullets from the template by hand. No skill behavior, label, or gate changes — this is the document catching up to what the skills already do, so a repository that skips the migration keeps working exactly as before.

## 2026-09-07 — New skill: om-setup-discovery-pipeline, and the product layer becomes optional

**New skill.** `om-setup-discovery-pipeline` adds the product layer to a repository `om-setup-agent-pipeline` already configured: a `discovery` block in the config (`enabled`, `roles.domainExpert`, `roles.designer`), and the product-layer blocks of the SDLC template inserted into the existing `SDLC.md` between `<!-- discovery:start -->` / `<!-- discovery:end -->` markers — the Product owner role (Domain expert and Designer when declared), the Discovery stage driven by `om-discover`, the Intake row that requires a ready ticket, the *Definition of Ready*, and *Product decisions as a protected contract*. It also creates `<paths.specs>/research/` and one routing row in `AGENTS.md`. Install it with:

```bash
npx skills add open-mercato/skills --skill om-setup-discovery-pipeline
```

- **The product layer is opt-in.** `om-setup-agent-pipeline` no longer renders the Discovery stage, the Definition of Ready, or the protected-decisions section: those blocks sit under `IF discovery` in the template and render only when the config carries `discovery.enabled`. A fresh delivery-only setup gets an `SDLC.md` that starts at a ticket that exists, with `om-brainstorm` as the pre-ticket step. Nothing changes for repositories generated before the blocks existed.
- **Readiness is checked only when `SDLC.md` carries a Definition of Ready.** `om-auto-manage-issues` records `READY_STATUS = n/a` and posts nothing, `om-auto-fix-issue`'s feature route skips the gate instead of stopping with `NOT_READY`, and `om-backlog` skips the readiness check and says so in the tree header. The previous fallback to the collection's own two-tier list is gone: a team that did not opt into the layer is not gated by it.
- **The product skills do not require the setup.** `om-discover`, `om-synthetic-users`, `om-backlog --dry-run`, and `om-mockup-prototype` run without discovery setup in a repository without the block; `om-discover`'s report and `om-backlog`'s tree header mention `om-setup-discovery-pipeline` once as the way to get the gates. `om-setup-discovery-pipeline` is the only product-layer skill that runs the delivery setup when it is missing.
- **Roles.** The generated Roles list gains, behind the flag, Product owner (always with the layer), Domain expert, and Designer — flags in the config, never names. The Reviewer line now says the reviewer is the second person a `risk-high` change needs and signs off specs (a tech lead or architect goes here); the Maintainer line owns the installed skills and their repo-local overrides and acts as release manager unless the team names one.
- **Migration:** a repository with an `SDLC.md` that already carries the three sections (generated from this branch before this change) keeps them as is — the skills read the section, not the markers. To bring it under `om-setup-discovery-pipeline`'s management, run `/om-setup-discovery-pipeline`: it detects the unmarked sections at their anchors, offers to wrap them, and writes the `discovery` block. `om-apply-upgrade-notes` reports `om-setup-discovery-pipeline --refresh` for the marked blocks instead of splicing them. The roster in `om-setup-agent-pipeline`'s coverage check gains `om-setup-discovery-pipeline`.
## 2026-09-07 — Discovery questions follow the kind of answer needed

`om-discover` no longer attaches a recommended answer to every question. It checks available facts against the current sources, asks about experiences without suggesting the result, and frames decisions as options with consequences. Recommendations are optional, state their basis and conditions, and carry a meaningful trade-off in every mode. Missing prerequisites remain questions; an example shows how to answer without inventing numbers, dates, or experiences. A batch confirmation covers stated choices, not the facts used to argue for them.

No marker or brief schema changes. Review local overrides that require `My suggestion` for every question or turn blanket agreement into sourced factual claims. Existing readiness gates are unchanged by this interview update.

## 2026-09-07 — Pre-intake review fixes: identity, routing, refresh, and browser hand-offs

- **Backlog identity.** Issues created by `om-backlog` now carry additive `Backlog source:` and `Backlog id:` body lines. A title prefix alone never authorizes an update. Existing ids survive reordering, new ids follow those already used (including closed issues), and `backlog.md` keeps one section per source. For legacy issues, the next filing run shows the source-to-issue mapping for confirmation before adding the lines; ambiguous mappings remain untouched. Existing `E00` research epics retain their ids, while new research epics use normal allocation. No manual renumbering is needed.
- **Protected brief fields.** Existing briefs need `Owner` on Business rules and `Review by` plus `Required path to change` on Non-goals, matching the protected-contract tables now shipped on the base branch. Add the fields from the template and confirm their values with the decision owner; do not invent them.
- **Discovery routing.** `om-discover` emits `Next: none` for completed or declined steps. An executable `Next:` names only an explicitly chosen, unexecuted invocation with all its arguments; child routing lines are not forwarded automatically. The existing parser shape is unchanged. Review local overrides that treated this line as a history field.
- **QA head lookup.** `om-approve-merge-pr` requests `headRefOid` explicitly, stops when it cannot obtain it, and requests `commits` when explaining a stale signature. These fields already belong to the tracker contract; no new operation or descriptor migration is required.
- **Browser ownership.** In `om-synthetic-users`, the main agent operates the browser and relays observations to each isolated persona context. Persona subagents retain their read-only file access and gain no browser or network permissions. Local overrides should preserve this division of work.

## 2026-09-02 — om-synthetic-users: panels, repeats, pressure, and a parity check

`om-synthetic-users` shipped earlier today as three personas and one walkthrough. It now runs the way the research on synthetic respondents says it must to mean anything:

- **A panel, resampled every run, one persona per fresh-context subagent.** New arguments `--panel <n>` (default 5) and `--runs <n>` (default 2, 3 for consequential decisions). Composition follows known proportions from the data and always includes a persona who barely cares. A panel that answers alike is flagged as homogeneous and resampled.
- **Only what repeats is a finding.** A barrier, missing case, or contradiction is reported when it survived every run; its weight and spread are in the report, ties are marked, single-run items sit under *Seen once*. Saturation (fewer than one new topic in twenty) is reported.
- **Interviews under pressure, never stated preference.** Questions ask about the last time; the decision is then simulated under the brief's pressures (deadline, budget, switching cost, who decides) and the record shows where the story collapses. Each answer carries the fast reaction with its feeling, then the considered one, and records the research passages that grounded it or that none did. A `--open` flag runs exploratory interviews that track topics instead of a flow.
- **A parity check against real interviews.** When notes tagged `[INTERVIEW]` exist for the same questions, the panel runs the same script and the report lists themes in both, real-only (the panel's blind spots, and the material to gather), and panel-only (questions for the next interview). The overlap is logged in `${research}/calibration.md` as a trend, never published as a score.
- **Acquiescence is measured and assumptions stay out of the persona.** The quality gate counts the panel's yes share on yes/no questions and excludes unsupported agreement; the brief's `A0n` assumptions and expected answers shape the script and the pressures but never enter a persona's context.
- **The parity check scores only held-out notes.** A note that built a persona never scores the panel (the overlap would be the persona reading its own source); `--hold-out` names the notes to keep aside, the newest note per flow is held out by default when two or more exist, and with a single note the check is skipped with the reason stated. Defaults are `--panel 3` and `--runs 2` — six subagent runs — and transcripts are budgeted, because an unbounded run took over half an hour on a narrative subject.
- **One confirmation stop, a defined subagent hand-off, and an operational acquiescence measure.** The panel composition, flow mapping, and stance are confirmed once before any subagent runs; each persona subagent receives its persona block with tags stripped, a subject excerpt that excludes the brief's assumptions and goals, and the script with passages attached per question; four balanced past-behaviour yes/no questions feed the acquiescence count; saturation is measured over the last three interviews; tie rule uses the larger spread; transcript files are named `{date}-{slug}-transcripts/run-{n}-P{nn}.md`.
- **New output-contract lines** `Runs:` and `Parity:`; the persona template gains state of mind at entry, salience, and sourced traits only. `references/research-basis.md` lists what the design rests on and what was left out (survey prediction, eye-tracking, personality inventories, model routing). Nothing to migrate: existing `personas.md` files are read and extended.

## 2026-09-02 — The accepted prototype is an acceptance artifact

A spec's `## 📝 UI/UX` section may carry a `Prototype: <path>` line — the mockups `om-auto-write-spec` renders under the specs assets directory today, or an interactive prototype directory. `om-ux-review-pr` reads the PR's `Source doc:` spec, opens the linked prototype through the browser provider beside the running screens, and reports a deviation the spec does not explain as a `[PRODUCT]` finding with evidence of both, and a deliberate improvement as a deviation for the author to confirm. Its review comment gains a `Prototype:` line. `om-synthetic-users` already walks prototypes. Nothing to migrate: specs without the line behave as before; add it to existing specs whose mockups were accepted.

## 2026-09-02 — QA gate hardening: QA head, self-QA below risk-high, states in pass/fail, risk-high evidence

Four changes to the QA and merge gates, each a small behavior change in one or two skills and a matching paragraph in the generated `SDLC.md`:

- **`qa-approved` is pinned to a commit.** The comment that grants it carries `QA head: <sha>`; `om-auto-qa-pr --self-qa-signoff` writes it, QA reviewers are asked to. `om-approve-merge-pr` reads it back (**list-issue-comments** added to its operations) and asks for confirmation when the head moved; `om-merge-buddy` (which now requests `headRefOid` from **list-prs**) reports "QA evidence older than head". A sign-off without the line is treated as pre-dating the rule. Custom tracker descriptors must return `headRefOid` from **list-prs** for the merge-buddy check to work.
- **Self-QA only below `risk-high`.** `om-auto-qa-pr --self-qa-signoff` withholds the sign-off on a `risk-high` PR (labeled, or inferred from the diff) and posts the evidence only. The generated `SDLC.md` now states the one truth: automation applies `qa-approved` only through this exception, always with `qa-self-verified`, never on `risk-high`. The self-QA evidence list is spelled out (scenario, environment, test data, result, negative cases, head).
- **The state matrix and contract conformance are part of QA pass/fail.** For UI surfaces `om-auto-qa-pr`'s scenario carries one required step per state (default, empty, loading, error, no-permission, long content, narrow viewport) and, when `.uxproof/` exists, a contract-conformance step. Expect more FAIL verdicts on UI PRs that skip states; that is the point.
- **`risk-high` triggers gates.** `om-code-review` blocks a `risk-high` change without integration-level evidence for its area (denied path and wrong-scope read; failure, retry, idempotency; migration up and down; the consuming side of a contract) unless a maintainer waives it on the PR. The generated `SDLC.md` carries the area-to-evidence table; `om-auto-review-pr`'s label rules say the rating is not advisory.
- **Migration:** an existing `SDLC.md` is never regenerated — copy the four paragraphs (QA head, self-QA exception, UI QA, the risk table) from the template by hand; they are delivery-layer text and stay outside the `discovery` markers. No label or marker changed.

## 2026-09-02 — New skill: om-backlog, epics and stories from a brief or a spec

**New skill.** `om-backlog` drafts a tree of epics, stories with acceptance criteria, and tasks from `product-brief.md` (Scope, Key flows, Goals, Business rules) or a spec's Phasing, shows it, and files it through `om-prepare-issue` after the user's yes. Install it with:

```bash
npx skills add open-mercato/skills --skill om-backlog
```

- **Tree conventions in plain issues.** Ids open titles (`E01`, `E01-S02`, `E01-S02-T01`), stories carry an `Epic: #<n>` line, tasks a `Story: #<n>` line, epics a `## 📋 Stories` checklist rewritten on every run. No tracker feature beyond issues, bodies, comments, and labels is assumed, so any descriptor works. Existing issues that cover a story are adopted with a comment, never recreated.
- **Readiness is enforced here too.** A brief whose Problems or Target group rest on `[SYNTHETIC]` or `[ASSUMPTION]` claims is not filed; the skill offers the research backlog (the collection plan's interviews and data requests as tasks) instead.
- **A new local record**, `${SPECS_DIR}/backlog.md`, maps ids to issue numbers; the ids in titles are the durable link on re-runs. New output-contract lines: `Backlog:`, `Issues:`, `Next:` (a dry run or a readiness stop emits `Next:` only). The roster gains `om-backlog`. Nothing to migrate.
- **Three new optional arguments on `om-prepare-issue`**, additive and off by default: `--title "<exact title>"` (verbatim title instead of the `Implement:` / `Fix:` convention), `--no-spec` (never author a spec; link the document the brief names as the authority), `--skip-dedupe` (the caller already deduplicated; reuse only an exact-title match). `om-backlog` passes all three. `om-prepare-issue` also gains a greenfield exception to its "real paths" rule: in a repository with no product code, guidance references the brief's ids and the acceptance criteria and says so. Existing invocations behave exactly as before.


## 2026-09-02 — Discovery voice and hand-offs

- **Discovery asks in plain words.** `om-discover`'s rounds and its skeptic now follow one voice (`references/voice.md`): the user's language, no skill vocabulary in a question, one concrete thing per question with an example answer, the reason it is asked, and what happens on "we don't know". Skeptic findings return as questions in that shape; severity labels stay internal.
- **Discovery hands off.** After writing the brief, `om-discover` offers the next step one yes/no at a time — an optional synthetic panel on the first key flow (then its own `--refresh`), and the backlog dry run when the ticket-level Definition of Ready is met, or one more decision round when it is not. Nothing runs without a yes. Housekeeping (the brief's path, its owner, a missing founder name) is settled in one line before the round; with no config the brief lands in `.ai/specs` without a question. Reports gain a **🔁 Next step** paragraph.

## 2026-09-02 — New skill: om-synthetic-users, and personas that om-ux-review-pr walks with

**New skill.** `om-synthetic-users` builds personas from the material the repository already holds, runs simulated interviews, and walks a flow through their eyes — on the brief or spec as a narrative, on a static prototype through the browser provider, or on the running app through `om-prepare-test-env`. Install it with:

```bash
npx skills add open-mercato/skills --skill om-synthetic-users
```

- **Two new research files.** `${SPECS_DIR}/research/personas.md` (stable `P0n` ids, every line tagged with its source) and walkthrough reports under `${SPECS_DIR}/research/walkthroughs/`. `om-ux-review-pr` now enters screens as those personas when the file exists and cites the persona id in findings; `om-spec-writing` reads the walkthrough reports as `[SYNTHETIC]` hypotheses for its Edge Cases; `om-discover --refresh` pulls them into the brief's Hypotheses section. Repositories without the files behave exactly as before.
- **A strict label.** Everything the skill produces is `[SYNTHETIC]` and never satisfies the Definition of Ready; the report says "would", never "validated". Three stances (`validate`, `simulate`, `adversary`) default from the brief's mode.
- **New output-contract lines** — `Personas:`, `Walkthrough:`, `Hypotheses:`, `Next:` — follow the line-anchored marker rules. The roster in `om-setup-agent-pipeline`'s coverage check gains `om-synthetic-users`.

## 2026-09-04 — New skill: om-discover, and a product-brief.md the other skills read

**New skill.** `om-discover` runs the product-level discovery and define session before `om-brainstorm` has anything to route, in three modes (existing product, client idea, own idea). Its primary artifact is `${SPECS_DIR}/product-brief.md`: the problem and who has it, stakeholders, business rules, key flows, a benchmark, success criteria, scope (now, later, not doing), non-goals, decisions with owners, the riskiest assumptions with their tests, and open questions marked blocking or not.

```bash
npx skills add open-mercato/skills --skill om-discover
```

- **A new file other skills read.** When `product-brief.md` exists, `om-brainstorm` treats its Vision, Scope, Non-goals, and Decisions as settled context in its Frame step; `om-spec-writing` seeds its Problem Statement and Edge Cases from the brief and turns its blocking open questions into spec Open Questions; `om-prepare-issue` fills the ticket-level tier of the Definition of Ready from it and cites the brief's ids. A repository without the file behaves exactly as before.
- **Evidence rules that are new to the collection.** Every claim in the brief carries a tier (`[INTERVIEW]`, `[DATA]`, `[DOCUMENT]`, `[PRODUCT]`, `[BENCHMARK]`, `[SYNTHETIC]`, `[ASSUMPTION]`) and points at its source file; a coverage line at the top counts how many claims rest on each. A section with no material behind it is handed back as a collection plan with capture templates, never written as prose.
- **A `--quick` pass and bounded rounds.** A full run asks at most eight questions per round and two rounds as the norm; `--quick` runs one round, an inline skeptic, and the critical gate items only. Reports carry `Elapsed:` per step.
- **New output-contract lines** — `Product brief:`, `Coverage:`, `Collection plan:`, and this skill's `Next:` — follow the same line-anchored rules as `PR:`/`Issue:`/`Spec:`. The roster in `om-setup-agent-pipeline`'s coverage check gains `om-discover`.
- **Migration:** nothing to do. The skill is interactive, writes only the brief, its decision records, and the capture templates, and reads the tracker read-only.

## 2026-09-04 — Definition of Ready: the generated SDLC.md gains a Discovery row, a readiness gate, and two enforcing skills

The generated `SDLC.md` started at Intake with a ticket that had "enough detail to act on" — a phrase nothing checked. Three additive changes to `skills/om-setup-agent-pipeline/references/sdlc-template.md` and to this repository's own `SDLC.md`:

- **A Discovery row above Intake.** `om-discover` establishes the product context and `om-brainstorm` routes a single idea, both before any artifact exists. A "before intake" paragraph names them and the spec skills as the steps that feed the table. The "after merge" paragraph defines the boundary: deployment, smoke tests, monitoring, and rollback belong to the repository's release process.
- **A Definition of Ready section** with two tiers. *Ticket-level* items only a human can supply (the problem and who has it, the expected outcome and how it is checked, what is out of scope, blocking questions answered, confirmed assumptions); *spec-level* items a covering spec supplies, which `om-auto-write-spec` authors when they are missing.
- **Two skills enforce it.** `om-auto-manage-issues` records `READY_STATUS` per issue and posts one idempotent `` 🤖 `om-auto-manage-issues` — not ready `` comment naming the missing ticket-level items; `om-auto-fix-issue`'s feature route stops with `NOT_READY` instead of speccing around the gap. A spec-level gap is never a stop.
- **Migration:** an existing `SDLC.md` is never regenerated by `om-setup-agent-pipeline`; run `/om-setup-discovery-pipeline` to add the Discovery row and the Definition of Ready section between markers (see the 2026-09-07 entry above). The skills read the section from the repository's own file and run no readiness check when it has none.

## 2026-09-04 — Product decisions become a protected contract, like BACKWARD_COMPATIBILITY.md

When `product-brief.md` exists, its Non-goals, Business rules, and Decisions tables (stable ids, owner, status, review-by date, required path to change) are enforced the way `BACKWARD_COMPATIBILITY.md` protects contract surfaces.

- **`om-code-review` gains a product-decision gate** next to its breaking-change gate: a change that builds what a non-goal excludes, or contradicts an active rule or decision, without a superseding entry for that id in the same diff, is a blocker quoting the id. An entry past its review-by date that the change touches is a minor finding, never a blocker.
- **`om-ux-review-pr` applies the same tables** as part of the design contract it already checks: a screen that ships what a non-goal excludes, or lets a user do what a business rule forbids, is a `[PRODUCT]` finding.
- **Decisions are surfaced where people work.** `om-auto-manage-issues` ends its implementation-notes comment with *Decisions in play*; `om-spec-writing`'s core sections gain `## 📝 Decisions in play`; the PR body templates gain a conditional *Decisions touched* section.
- **Confirmed assumptions become decisions.** `om-discover --refresh` reads the resolved-assumptions comments on spec PRs (read-only, via **search-prs** and **list-issue-comments**) and records each human-confirmed assumption as a Decision row with the confirmer as owner.
- **Migration:** nothing to do in a repository without `product-brief.md`. A generated `SDLC.md` gains the section *Product decisions as a protected contract* when the product layer is on; `/om-setup-discovery-pipeline` adds it to an existing one.

## 2026-08-25 — CI verdicts need a completeness guard: re-sync `.ai/trackers/<tracker>.md`

The tracker descriptor stated that "CI status truth comes from **get-pr-checks**", and the skills reading it concluded green whenever that surface reported nothing failing and nothing pending. But the check surface reports *jobs*: a workflow run the tracker has already created contributes **no rows at all** until its jobs register, so on a head pushed seconds ago the list is legitimately partial and the missing jobs are neither passing nor pending but absent. The test passed vacuously, and a run reported "CI green" off a workflow that had not started — observed on a real PR as green read from 4 of an eventual 14 check runs.

- **The descriptor now carries the guard.** `get-pr-checks` is still the check-level truth; a green verdict additionally requires the run level to agree — **list-runs** on the PR head branch, filtered to the runs whose `headSha` is the PR head SHA, with any run whose `status` is not `completed` counted as pending. The two readings must agree, and the run level wins when they disagree. No operation was added, renamed, or changed: `list-runs` has always been part of the CI-runs contract.
- **Skills affected:** `om-auto-fix-pr` (the CI baseline in `references/stabilize-ci.md`), `om-merge-buddy` (the CI gate behind its merge-ready rows), and the shared `references/ci-followup.md` bounded wait carried by `om-auto-fix-pr`, `om-auto-review-pr`, and `om-pr-autopilot`. Each now also reports which reading its verdict rests on, so a green claim is auditable.
- **Migration:** re-sync your committed `.ai/trackers/<tracker>.md` — `/om-apply-upgrade-notes` does it while preserving local edits, or copy the CI bullet from `skills/om-setup-agent-pipeline/references/trackers/github.md` by hand. An un-synced descriptor is not broken; its skills simply keep the old, vacuously-green reading, which is exactly the bug. Custom descriptors for other trackers should document whether their own check surface can under-report while CI starts up, per the note now in `TEMPLATE.md`.
- **No merge gate moved.** `om-approve-merge-pr` never enumerated checks — it merges on the tracker's own mergeability plus branch protection, so a vacuous green could misreport and could let the fix loop exit early, but it could not merge a red PR. That boundary is unchanged.

## 2026-08-25 — Shipped Linear and Atlassian split tracker providers

- **Two provider descriptors are now ready to install.** Select `linear` to run issue operations through `schpet/linear-cli`, or `jira` to run Jira Cloud work-item operations through Atlassian CLI (`acli`). Both keep repository, pull-request, review, CI, and PR-label operations on GitHub.
- **Setup installs a companion descriptor.** Re-run `/om-setup-agent-pipeline` and choose the provider; it installs `.ai/trackers/linear.md` or `.ai/trackers/jira.md` plus the required `.ai/trackers/github.md`, while leaving the selected issue provider in the config's `tracker` field. Existing descriptor copies are never overwritten without a diff/refresh/merge/keep decision.
- **Provider prerequisites stay outside shared config.** Linear uses its authenticated workspace plus `LINEAR_TEAM_ID` or `.linear.toml`. Atlassian uses authenticated `acli` plus `ATLASSIAN_SITE`, `ATLASSIAN_PROJECT`, and the non-secret `ATLASSIAN_ACCOUNT_ID`; optional environment values map issue type and terminal workflow statuses. Tokens remain in the CLIs' credential stores or CI secrets, never in `.ai/agentic.config.json`.
- **No migration for GitHub-only repositories.** The config schema and tracker operation names are unchanged. Custom providers can continue from `TEMPLATE.md`; the shipped split descriptors are reference implementations for explicit code-host delegation and native issue-label semantics.

## 2026-08-13 — test-env credentials become references: new `credentialsFile` + `passwordEnv`

The environment descriptor recorded demo login values inline (`"password": "<demo>"`), and the QA/test skills read them into the agent's context to sign in — so even demo-grade secrets flowed through model output into commands, and anything that ended up in the descriptor was one quote away from a report. Security audits flagged exactly this path on `om-integration-tests`.

- **The descriptor now carries references.** Each `credentials` entry names its password variable (`passwordEnv`, convention `TEST_<ROLE>_PASSWORD`); values live in `credentialsFile` — a gitignored `KEY=value` env file (default `<paths.qa>/test-env.env`) the generated environment script writes alongside the descriptor. Consumers load the file into the shell (`set -a; . "$CREDENTIALS_FILE"; set +a`) and write `"$TEST_ADMIN_PASSWORD"` literally in login/API commands; the shell expands the value, the agent never reads the file and never learns it. Affected skills: `om-prepare-test-env` (writer), `om-integration-tests` and `om-auto-qa-pr` (consumers), `om-setup-agent-pipeline` (gitignore line).
- **Legacy descriptors keep working.** An older `test-env.json` with inline `"password"` values is still consumed — values pass through the runner's environment, never quoted back — and the next `om-prepare-test-env` run or descriptor repair migrates it to references. New writers never emit inline passwords.
- **Migration:** regenerate the environment scripts by re-running `/om-prepare-test-env` (the old `test-env.json` is per-run state; it is rewritten on the next successful run), and add `<paths.qa>/test-env.env` to `.gitignore` — re-running `/om-setup-agent-pipeline` adds it, and the generated script re-adds the entry when missing.

## 2026-08-11 — Close-keyword matching is configurable: new `closeKeywords` config key

`om-close-fixed-issues` decided which issues a merged PR closes from two signals that are both English-only — the tracker's `closingIssuesReferences` parse, and a hard-coded `fix|fixes|fixed|close|closes|closed|resolve|resolves|resolved` regex. A repository whose PR bodies are written in another language (`Zamyka #88.`, `Naprawia #62.`) matched neither, so every run reported a clean `closed 0` and the issues stayed open until somebody noticed by hand.

- **New optional config key `closeKeywords` (default `[]`).** A list of extra words that mark a PR as closing an issue. Configured words **extend** the built-in English list rather than replacing it, are matched case-insensitively and literally (each entry is regex-escaped), and only count immediately before a `#N` token — so `["zamyka", "naprawia"]` closes on `Zamyka #88` while leaving every existing English match untouched. Add the key to `.ai/agentic.config.json` by hand, or re-run `/om-setup-agent-pipeline`, which now writes it.
- **Unmatched mentions are reported instead of dropped.** When a PR in the window mentions `#N` but carries no recognized close signal, the run lists it in a new ⚠️ section of the final report, names how many `closeKeywords` were in effect, and shows the config snippet that would fix it. The counts line gains `unmatched-mentions U`. Nothing about that section mutates the tracker — it is diagnosis only.
- **Nothing to migrate on an English repository.** The key is additive and the built-in keywords are unchanged, so a config without it behaves exactly as before, minus the silence: a run that closes nothing now says whether the window was genuinely quiet or merely unparseable. No tracker operation, label, or parsed output format changed, and the "never close on a bare `#N` mention" rule still holds for every language.

## 2026-08-04 — Reporting no longer waits for CI: new `ci-monitoring` label and `ci.maxWaitMinutes`

Skills used to treat "required checks green" as a precondition for posting the review, applying the labels, or marking a PR ready. On a repository whose CI runs 20 minutes to several hours that cost twice: the agent idled instead of finishing, and a monitoring process that died mid-wait left the PR **stranded** — still a draft, no labels, no review, no comment recording that any work had happened. All three pieces below fix that, and none of them relaxes a merge gate.

- **Labels, reviews, and comments are posted the moment the work is done.** A review submitted while checks are still running carries a disclosure paragraph saying so — branch protection plus the QA-approval gate hold the actual merge, and the verdict covers the code, not a green run. The CI outcome arrives afterwards as a follow-up comment, which also corrects the pipeline label when the result changes the verdict. Affected skills: `om-auto-review-pr`, `om-auto-fix-pr`, `om-pr-autopilot`, `om-auto-fix-issue`, plus the `om-auto-create-pr` / `om-auto-continue-pr` families.
- **New meta label `ci-monitoring` — create it, or re-run `/om-setup-agent-pipeline`.** It means work complete and fully reported, agent watching CI: **not** a claim, so another agent or a human may act on the PR freely. `in-progress` now means *actively working* only. Claim detection must never read `ci-monitoring` as a lock — a PR carrying it (and no `in-progress`, no foreign assignee, no fresh claim comment) is free to claim. Create it by hand with

  ```bash
  gh label create ci-monitoring --color d4c5f9 --description "Work complete and reported; agent is watching CI results"
  ```

  and add `"ci-monitoring"` to `labels.meta` in `.ai/agentic.config.json`. Skipping this is safe but lossy: every application degrades to a logged skip through the `apply_label` guard, so the watch phase simply goes unlabeled. Re-sync `.ai/trackers/<tracker>.md` to pick up the descriptor's claim-signal note and the label in **ensure-label-taxonomy**.
- **New config key `ci.maxWaitMinutes` (default 40).** Every CI wait is now bounded. When the budget expires with checks still running, the skill stops waiting, runs your `validation.commands` gate locally as its own completion evidence, posts that together with the still-pending check names and an explicit statement that no further follow-up is coming, drops `ci-monitoring`, and exits cleanly instead of hanging. Configs without the key behave as `40`; set `0` to skip CI follow-up entirely. **That local gate is the agent's own evidence, never a substitute for branch protection** — `om-approve-merge-pr` and `om-merge-buddy` still require genuinely green required checks, and the QA-approval gate is untouched.
- **Autofix work order is now explicit: conflicts, then findings, then CI.** `om-auto-review-pr --autofix` resolves merge conflicts against the latest base *first* rather than deferring them to a second pass, because a conflicted branch makes every downstream signal unreliable — the diff under review is not the diff that will merge. `om-auto-fix-pr` and `om-auto-fix-issue` delegate both stages to that one engine and reach CI stabilization only once neither conflicts nor actionable findings remain.
- **A red signal no longer short-circuits the review.** `om-auto-review-pr` used to stop before the review when a required check was already failing, or (on a pure review pass) when the head was conflicted, and post a verdict that said only that. It now collects both as **blocker findings** and runs the full review anyway, so a single cycle hands the author the failing check, the conflict, *and* everything the code review found — instead of the cheapest red flag first and another whole cycle to discover the rest. Where the local `validation.commands` gate reproduces a failing check, the review reports the actual cause (`file:line`, the failing test) rather than repeating the check name; where the local gate is green while CI is red, it says so, which is a different message to the author. The verdict itself is unchanged: red CI and unresolved conflicts each still force `changes-requested` on their own, and a pure review pass still never touches another author's branch. The one remaining pre-review stop is duplicate/already-merged work, where none of the author's changes are left to review.
- **Nothing else to migrate.** No tracker operation, parsed output format, or pipeline-label rule changed. `ci-monitoring` is additive and meta, so pipeline-label exclusivity, the one-priority/one-risk rule, and the "skills never set `qa` and never apply `qa-approved` from a diff" rules are all unchanged.

## 2026-08-01 — New skill: om-pipeline-retro, and four fields added to the tracker contract

**New skill.** `om-pipeline-retro` classifies finished pipeline runs from the tracker and ranks what second passes cost in wall-clock hours. Read-only. Install it with:

```bash
npx skills add open-mercato/skills --skill om-pipeline-retro
```

**Tracker descriptor re-sync required.** The `get-pr` field set now documents `createdAt`, `closedAt`, `additions`, and `changedFiles`, and the merged and closed `list-prs` queries return `createdAt`. Custom descriptors under `.ai/trackers/` must add the same fields, or `om-pipeline-retro` reports every hour figure as null and says so in its coverage note. `om-apply-upgrade-notes` re-syncs the shipped GitHub descriptor; a hand-written provider needs the fields added by hand.

## 2026-07-28 — New skill: om-pr-autopilot (the "just finish this PR" entry point)

- **New skill:** `om-pr-autopilot` — hand it one open PR number and it diagnoses the PR's actual state (plan progress, diff scope, review decision, unresolved conversations, CI against the required checks, mergeability, labels, QA evidence, claim state), maps that onto an ordered chain of the skills you already have, and runs the chain, re-diagnosing between steps. It dispatches only: every fix, review, CI repair, QA capture, and merge stays with the delegated skill.
- **Nothing to migrate.** It adds no tracker operation, no label, and no new parsed output — it reports the existing `PR:` / `Issue:` chaining lines. It never merges without `--allow-merge`, and `--dry-run` diagnoses while mutating nothing, which is the recommended first call on an unfamiliar PR.
- Install via `npx skills add open-mercato/skills --skill om-pr-autopilot` (or `--skill '*'`).

## 2026-08-03 — `om-auto-continue-pr` finishes PRs that were never planned

- **A PR with no execution plan is no longer a dead end.** `om-auto-continue-pr` used to stop when it could not resolve a `Tracking plan:` line (and again when a plan's `## Progress` section would not parse), which put every human-authored PR, every PR from another tool, and every run that crashed before committing its plan out of reach. It now **adopts** such a PR: it reconstructs the goal from the PR description and its task lists, the conversation and unresolved review feedback, failing checks, linked issues, matching specs, and the code already landed; writes a real execution plan with the canonical Progress checklist under `paths.runs`; commits it on the PR branch; adds the `Tracking plan:` / `Status:` lines to the PR body (the author's own description is left untouched); and posts a `📋 adoption plan` comment stating the inferred goal, the evidence, and the assumptions it invites you to correct. Every later resume then finds the plan through the ordinary path. This is what makes the chains that hand over an arbitrary PR (`om-auto-fix-issue`, `om-auto-implement-spec`) able to finish it.
- **Two new optional arguments.** `--adopt <ask|auto|off>` decides whether the reconstructed plan is confirmed before implementation — `ask` (default when a user is in the loop) lands the plan and stops for confirmation, `auto` (default for chain steps, schedules, and CI) documents it on the PR and executes it, `off` restores the previous hard stop for anyone who depends on it. `--goal "<text>"` states the goal for a PR whose description does not.
- **`om-auto-continue-pr-loop` no longer errors on a PR with no run folder** either — it keeps the lock, posts the chained hand-off comment, and delegates to `om-auto-continue-pr`; an adopted plan longer than `engine.loopStepThreshold` Steps comes straight back to the loop engine, which migrates the flat plan into a run folder through its existing legacy path.
- **Nothing to migrate.** No config key, tracker operation, label, or file format changed — the `## Progress` format is *produced* by adoption, not extended. Adoption reads through operations your descriptor already has; when your `.ai/trackers/<tracker>.md` copy predates **list-review-comments**, it falls back to review bodies plus conversation comments and says so in the adoption comment (re-sync via `/om-apply-upgrade-notes` to include inline review feedback in reconstructed plans).
- **Behavior to be aware of:** an adopted PR is driven under the same rules as a pipeline PR — commits are pushed to its head branch, missing labels are inferred (stated as inferred in the label-rationale comment), and a PR that its author opened ready for review is never demoted to draft. A cross-repository PR whose author did not enable maintainer edits cannot be pushed to; the plan is then delivered as a PR comment and the blocker reported.

## 2026-07-27 — reviews now pick up the feedback already posted on the PR
## 2026-07-30 — GitHub descriptor: label, assignee, and body edits move to REST

Labels stopped landing on PRs in some installations, with the run reporting a Projects (classic) deprecation error. The cause is the `gh` client, not your repository: GitHub retired the Projects (classic) GraphQL fields, and `gh pr edit` / `gh issue edit` on clients older than **2.82.1** request `projectCards` unconditionally, so `gh` aborts the whole edit *before* applying the label and exits non-zero printing only the deprecation notice.

- The shipped `github.md` descriptor now performs every label, assignee, and title/body mutation through the REST API (`gh api`), which never touches those fields — so labels apply on any client version. The guard names and argument order (`apply_label "<label>" <n>`, `apply_issue_label`, `remove_issue_label`, `set_pipeline_label <n> "<label>"`) are unchanged, so no skill changes; a new additive `remove_label "<label>" <n>` helper replaces the inline `gh pr edit --remove-label` that `label-pr` used to document, and `tracker_repo` resolves cross-repo targets inside the guards.
- **auth-check** additionally warns when `gh` is older than 2.82.1, and Prerequisites now carry the recognition rule (this error always means a stale client), the upgrade commands, and the upstream references.
- `label_exists` / **list-labels** now page through the REST labels endpoint instead of `gh label list --limit 200`, so repos with more than 200 labels stop silently missing some.
- **Re-sync `.ai/trackers/github.md`** to pick this up — see *Notable upgrades* below for the symptom and the merge instructions. Custom providers: `TEMPLATE.md` gained the general rule (mutate through the narrowest API surface; never depend on fields you do not change) and the widened **auth-check** contract.
- Independently of the descriptor, **upgrade `gh` to ≥ 2.82.1**. Read paths keep the coupling — `gh issue view` / `gh pr view` without `--json` still render the classic project column. Distro packages lag badly (Debian bookworm 2.23, Ubuntu 2.45, Alpine stable 2.72, all affected); install from GitHub's own package repositories or Homebrew.

## 2026-07-25 — New skill: om-brainstorm (the conversation before the pipeline)

- **New skill:** `om-brainstorm` — interactive, read-only divergent conversation for a vague idea or plain question, converging on a user-confirmed routing decision into the pipeline (park as issue, autonomous spec, interactive spec, direct PR, or an existing issue) plus a handoff brief under `${SPECS_DIR}/briefs/`.
- **New additive marker lines** at the end of its final report: `Next: none` | `Next: om-<skill> <args>` and `Brief: <repo-relative path>` — parsed by session orchestrators to route the follow-up run. No existing consumer changes; nothing to migrate.
- Install via `npx skills add open-mercato/skills --skill om-brainstorm` (or `--skill '*'`).

## 2026-07-24 — configurable review granularity in the loop engines (`engine.stepReview`)

- New optional config key `engine.stepReview`: `final` (default — only the authoritative end-of-run review, today's behavior), `checkpoint` (review the diff landed since the previous checkpoint at every checkpoint pass), `per-step` (review each Step's commit range as it lands). Mid-run blocker/major findings are fixed immediately as `X.Y-review-fix` Steps in a bounded loop; minors defer to the final review, which runs in every mode and remains the only review posted to the PR.
- Additive — existing configs keep `final` and their exact current behavior and cost. `per-step` multiplies review cost by the Step count; `checkpoint` is the middle ground.

## 2026-07-24 — Tasks table gains an `Exec` column (executor placement + model tier)

- `om-auto-create-pr-loop` now writes a sixth Tasks-table column: `| Phase | Step | Title | Exec | Status | Commit |`. `Exec` fixes, per Step and at planning time, whether it runs inline, is dispatched to an executor subagent, or is grouped with adjacent coupled Steps — optionally suffixed with an abstract model tier (`:cheap` / `:standard` / `:capable`).
- **Committed old plans keep working.** `om-auto-continue-pr-loop` parses five-column tables exactly as before, applies the legacy dispatch heuristic, and never rewrites a committed table to add the column.
- **Old installed skills against new plans:** resume-point parsing keys on the `Status`/`Step` columns and still resolves; a pre-upgrade skill copy simply ignores the placement data. Re-run `npx skills add open-mercato/skills --skill '*'` to get plan-driven dispatch.
- New optional config key `engine.executorTier` (default `standard`) sets the tier when a dispatched Step's cell names none. Additive — existing `.ai/agentic.config.json` files need no change; tiers are ignored entirely on harnesses without subagent model selection.
- A problematic executor result now gets **one rescue attempt** — a fresh executor one tier above, carrying the failure report — before the safety stops halt the run. Runs that previously parked on a single failed executor may now finish; the halt behavior is unchanged when the rescue also fails, the Step already ran at `capable`, or two consecutive Steps needed rescuing.

## 2026-07-24 — plain create-PR runs self-escalate to the loop engine

`om-auto-create-pr` now routes itself: with `--loop`, or when its drafted plan exceeds `engine.loopStepThreshold` Steps (new optional config key, default 20 — the previously hard-coded rule), it hands the run to `om-auto-create-pr-loop`. Briefs that used to run plain past 20 Steps now produce a run folder with per-step commits; raise `engine.loopStepThreshold` in `.ai/agentic.config.json` to keep more runs plain. Existing configs need no migration — the missing key defaults to the old threshold.

## 2026-07-23 — review autofix opt-in, atomic spec PRs, templated reporting

- **`om-auto-review-pr` no longer autofixes other authors' PRs by default.** The autofix loop runs only when the PR author is the automation identity or `--autofix` was passed; otherwise the run ends with the review, labels, and author handoff. Chains that exist to fix (`om-auto-fix-pr`, `om-auto-fix-issue`) now pass `--autofix` explicitly; `om-review-prs` sweeps review-only. If your flow relied on the old always-autofix behavior, add `--autofix`.
- **Spec PRs stay design-only.** The spec→feature "reframe" is gone: implementing a spec that lives on a spec PR now opens a **separate implementation PR** carrying `Refs #{specPr}` + `Source doc:` (`om-auto-implement-spec`; the continue skills refuse to grow implementation on a spec-only branch and hand off instead).
- **New tracker operation `update-comment`** (edit a conversation comment in place) powers marker-idempotent comments — re-sync your tracker descriptor; without it, skills degrade to posting superseding comments.
- **Label rationale is one idempotent comment** per skill per PR/issue: one label per line with its emoji and a full-sentence reason, rewritten in place on every label change — the per-change one-liner comments and the `·`-concatenated rationale are gone.
- **Reporting is template-based.** Every skill's user-facing report/comment shapes live in `references/report-templates.md` (or the template file its steps name), emoji-structured with full sentences — aligned so output quality no longer depends on the agent runtime (Claude vs Codex). `mark-pr-ready` is now also exercised by `om-auto-fix-pr` / `om-auto-review-pr` (draft promotion when a PR reaches merge-ready).

- **PRs open ready-for-review by default.** `om-open-pr` (and every skill delegating to it) no longer opens drafts; draft is reserved for explicitly incomplete states (`--draft`: spec-only design PRs, interrupted hand-offs, `⚠ NEEDS HUMAN CONFIRMATION` autonomous defaults). If your process relied on agent PRs arriving as drafts, gate on the `review` pipeline label / QA gate instead.
- **`om-open-pr` now applies the full SDLC label set** (pipeline `review` + category + QA meta + one priority + one risk) with rationale comments — previously it applied only a subset, so chains like issue → PR could end up missing the pipeline label.
- **New skills:** `om-auto-write-spec` (brief/issue → autonomous spec PR with mockups/screenshots) and `om-auto-implement-spec` (spec → implemented, reviewed, UI-verified PR). `om-auto-implement-issue` is now a router over `om-auto-fix-issue` / these two.
- **`om-spec-writing` gains `--autonomous`**; the Open Questions gate stays a hard stop in interactive runs.
- Re-sync your tracker descriptor if it predates the `mark-pr-ready` / `attach-image-evidence` operations — several skills now depend on them.

## 2026-07-18 — `om-gap-analysis` and `om-app-spec-writing` moved out

These two skills were engagement/project-oriented rather than pipeline-agnostic and now live in
[open-mercato/open-mercato](https://github.com/open-mercato/open-mercato) under `.ai/skills/`
(opt-in `analysis` tier; see open-mercato/open-mercato#4276). Re-running
`npx skills add open-mercato/skills --skill '*'` no longer installs them — remove stale copies
from your agents' skill directories if you had them, and install them from that repository instead.

**The `om-apply-upgrade-notes` skill automates this document**: run `/om-apply-upgrade-notes` in the consuming repository and it re-syncs the tracker descriptor (preserving local edits), checks the config, and walks the notable-upgrades log below. The rest of this file is the manual path and the reference for what the skill does.

**After every skills upgrade, re-sync your tracker and browser descriptors.** A stale descriptor fails
gracefully but silently: a skill that names a tracker operation your installed descriptor does not
define will degrade (or skip the step) instead of erroring, so you may not notice you are missing
new behavior.

## Re-syncing the tracker descriptor

The shipped descriptors live in `skills/om-setup-agent-pipeline/references/trackers/`
(`github.md`, `gitlab.md`, `linear.md`, `jira.md`, plus `TEMPLATE.md` for custom providers). Your installed copy is
`.ai/trackers/<tracker>.md` in the consuming repository.

```bash
# 1. See what changed (installed vs shipped)
diff .ai/trackers/github.md <path-to-skills>/om-setup-agent-pipeline/references/trackers/github.md

# 2a. No local edits (the diff shows only additions from the template): just copy
cp <path-to-skills>/om-setup-agent-pipeline/references/trackers/github.md .ai/trackers/github.md

# 2b. Local edits present: merge the new operation sections into your copy,
#     keeping your customized commands — the operation headings (#### <name>)
#     are the merge units.
```

`<path-to-skills>` is wherever the skills are installed for your agent, e.g.
`~/.claude/skills`, `~/.codex/skills`, or a vendored checkout inside your repo.
Re-running `/om-setup-agent-pipeline` also refreshes the descriptor, but plain-copies it —
prefer the diff-and-merge route when you have customized operations.

For the shipped `gitlab` provider, substitute `gitlab.md` in the commands above; it has no companion. For the shipped `linear` or `jira` split provider, substitute its filename in the commands
above and repeat the diff for the companion `.ai/trackers/github.md`. The primary descriptor owns
issues; the companion owns repository, PR, review, CI, and PR-label operations, so both copies must
stay current.

For a **custom tracker** (`.ai/trackers/<name>.md` written from `TEMPLATE.md`): diff the new
`TEMPLATE.md` against the version you built from, and implement any newly added operations for
your tracker.

Browser descriptors use the same process. Shipped copies live under
`skills/om-setup-agent-pipeline/references/browsers/`; installed copies live at
`.ai/browsers/<provider>.md`. Diff and merge by `### <operation>` section, or
re-run `/om-setup-agent-pipeline` to choose and install a provider while
preserving the rest of the config.

## Notable upgrades

Newest first. Each entry lists the symptom you will see with a stale installation and the fix.

### 2026-07 — Strict councils: reviewer retries + all-required policy + restructured reviewer prompt

Reviewer invocations that fail (timeout, provider 5xx/network error, invalid
JSON, ref-mutation rejection) are now retried automatically with exponential
backoff and per-attempt timeout escalation (`agentHarness.retry`, per-profile
override). The shipped `multi`, `multi-optimized`, and `high-assurance`
profiles switched from `quorum` to **`all-required`**: every selected reviewer
must complete, and a council still missing one after retries emits **no
verdict** (`verdict: null`, exit 2) instead of a partial result — the wrapper
re-runs the review, repairs the binding, or stops for the user. The reviewer
prompt was also restructured per the current prompt-engineering guidance
(long data first inside XML tags, instructions and a strict machine-readable
output contract with an example at the end, split-part context note).

**Symptom with a stale installed config:** your `.ai/agentic.config.json`
still carries `"mode": "quorum"` on the multi profiles, so failed reviewers
are silently tolerated. **Fix:** re-run `/om-setup-agent-harness` (it preserves
custom models) or hand-edit the profiles to
`{"mode": "all-required", "requiredReviewers": [<your reviewer ids>]}` and add
a top-level `"retry"` block (see `om-harness/references/configuration.md`).

### 2026-07 — Additive staged-only multi-model harness

The collection now ships a separate staged-only path: `om-fix-issue` and
`om-implement-feature` wrap existing lower-level skills, while `om-harness`
provides configurable command/HTTP adapters, review councils, deterministic
model matrices, and an unchanged-ref/reflog staging gate. The existing autonomous PR
skills are unchanged.

Fresh harness setup offers a bundled selectable jury: Codex (default
`gpt-5.6-sol` at `xhigh`), DeepSeek V4 Pro,
managed-subscription Kimi K3 (`kimi-code/k3`, thinking — `max` is its only
effort level today), OpenCode Zen GLM 5.2, and OpenCode Zen MiMo 2.5 Free.
Users may keep any subset or add custom command/OpenAI-compatible models. Setup
probes credentials without printing them and smoke-tests every selected model.
Setup also installs optional prevention hooks (`.claude/hooks/om-harness/`):
a PreToolUse guard that denies `git push`/PR creation during staged-only runs
and a test-freeze guard driven by the `.om-freeze-tests` sentinel. Profile
`concurrency` now accepts only the `reviewers` key — remove the old
`workers`/`fixers`/`heavyValidation` keys from any pre-release config before
re-running `validate-config`.

The same preset now includes an opt-in `high-assurance` profile with bounded
packet manifests, path leases, risk-scaled blind reviewers, fresh finding
verification, separate fixer invocations, model budgets, and deterministic
acceptance evidence bound to the exact reviewed diff. Existing `standard`,
`optimized`, `multi`, and `multi-optimized` configuration shapes remain
compatible.

Bound wrapper councils now prepare a version 1 `om-code-review` packet for the
exact diagnosis/spec/diff. Claude must review it in a new context without the
implementation transcript, and every configured advisor receives the same full
installed rubric in a fresh invocation. The runtime validates the Claude,
packet, subject, and rubric hashes before fan-out and renders all reviewers in
one matrix; provider quorum does not count the mandatory Claude pass.

A fresh repository needs no provider setup for the default path: `standard`
runs use only the Claude host (fresh `om-code-review` pass plus the
`capture`/`stage` runtime) and work without an `agentHarness` section. The
`-multi`/`-optimized` wrappers reroute to `/om-setup-agent-harness` when their
profile is missing or unready; that setup can bind any OpenAI-compatible
endpoint or local CLI as a reviewer, not just the bundled jury.

- **Symptom of a stale installation:** staged wrapper names are unavailable, or
  a wrapper reports that `agentHarness` is missing.
- **Fix:** reinstall the skill collection, run `/om-setup-agent-harness`, review
  and commit the staged config, then rerun the wrapper. Keep credentials in
  environment variables or user-local configuration; never add them to the
  repository config.

### 2026-07 — GitHub descriptor: REST-based label/assignee/body mutations + a `gh` version floor

The shipped `github.md` moved every label, assignee, and title/body mutation off `gh pr edit` / `gh issue edit` and onto the REST API (`gh api`), because GitHub's Projects (classic) sunset makes those two commands abort on clients older than `gh` 2.82.1. **auth-check** now also warns about a stale client, and the guards resolve cross-repo targets themselves via `tracker_repo`.

- **Symptom of a stale descriptor:** a run reports it applied the pipeline labels, but the PR stays unlabeled (or keeps the previous pipeline label), and the log carries `GraphQL: Projects (classic) is being deprecated … (repository.pullRequest.projectCards)`. Depending on how the run handles the non-zero exit, it either stops mid-way through the label set — leaving a PR with, say, a category label but no pipeline label — or continues and reports success it did not achieve. The same error on `assign-pr` breaks the claim protocol, so concurrent automation no longer backs off; on **update-pr** / **update-issue** it silently leaves the old body in place.
- **Fix:** re-sync `.ai/trackers/github.md` as described above. The merge units are the `## Label guards` block (take the new REST guards wholesale — the guard names and argument order are unchanged, so local callers keep working) and the `#### auth-check`, `#### update-issue`, `#### assign-issue / unassign-issue`, `#### update-pr`, `#### assign-pr / unassign-pr`, `#### label-pr / unlabel-pr`, and `#### list-labels` sections. If your copy has local edits inside the guards, port them onto the REST bodies rather than keeping the `gh pr edit` forms. Custom providers: apply the new `TEMPLATE.md` rule — mutate through the narrowest API surface the tracker offers, and treat **auth-check** as covering client-version compatibility, not just credentials.
- **Also upgrade `gh` itself to ≥ 2.82.1** on every machine and CI runner that runs these skills. The descriptor change keeps mutations working on old clients, but read paths (`gh issue view` / `gh pr view` without `--json`) still fail, and `projectCards` must never appear in a `--json` field list on any version.

### 2026-07 — `update-pr` tracker operation + spec→feature PR reframe (PR #46)

`om-auto-continue-pr` and `om-auto-continue-pr-loop` now reframe a doc-originated
spec PR (opened by `om-auto-write-spec`, continued by `om-auto-implement-spec`)
into a feature PR once a resume lands implementation code: title, body, and
`documentation`/`skip-qa`/`risk-low` labels are rewritten to describe the shipped
work, with the original spec description preserved verbatim in a collapsed
`Original spec-PR description (for the record)` section. The rewrite goes through
a new tracker operation **update-pr** (for GitHub: `gh pr edit --title --body-file`,
with a `gh api` PATCH fallback), which the descriptor now defines.

- **Symptom of a stale descriptor:** a spec PR that grew an implementation keeps
  shipping under its `docs(specs):` title with a `Breaking Changes: None — design
  only` body — the reframe step degrades or is skipped because the installed
  descriptor has no `#### update-pr` section.
- **Fix:** re-sync `.ai/trackers/github.md` as above (the new `#### update-pr`
  section is the relevant addition). Custom providers: implement **update-pr**
  per the updated `TEMPLATE.md` contract (rewrite the PR's own title/body in
  place — not a comment; labels and assignees have their own operations).

### 2026-07 — skill consolidation and renames

The collection consolidated to thirty skills. Two skills were renamed and two were absorbed into the driver that already invoked them:

- `om-auto-verify-pr-ui` → `om-auto-qa-pr` (and it now runs `om-auto-review-pr` first when the PR is still unreviewed, then the browser UI QA).
- `om-sync-merged-pr-issues` → `om-close-fixed-issues` (rename only; same behavior).
- `om-stabilize-ci` → **absorbed into `om-auto-fix-pr`**; its standalone use is now `om-auto-fix-pr --ci-only [--branch <name>]`.
- `om-auto-implement-issue` → **absorbed into `om-auto-fix-issue`**, now the single issue-to-PR entry point (it classifies, then routes bugs to the fix chain and features to spec-then-build).

- **Symptom of a stale installation:** the old skill directories (`om-auto-verify-pr-ui`, `om-sync-merged-pr-issues`, `om-stabilize-ci`, `om-auto-implement-issue`) linger in your agents' skill directories, so `/om-…` still resolves to a removed skill; and any repo-local override kept under an old name (`.ai/skills/<old-name>/SKILL.md`) is silently ignored, because the installed skill it shadowed no longer exists.
- **Fix:** reinstall the collection (`npx skills add open-mercato/skills --skill '*'`), then delete the four old skill directories from each agent's skill directory — they are not removed automatically. Rename any repo-local overrides to the new names: `.ai/skills/om-auto-verify-pr-ui/` → `.ai/skills/om-auto-qa-pr/`, and `.ai/skills/om-sync-merged-pr-issues/` → `.ai/skills/om-close-fixed-issues/`. For the two absorbed skills, fold the override into the absorbing skill's override: `.ai/skills/om-stabilize-ci/` into `.ai/skills/om-auto-fix-pr/`, and `.ai/skills/om-auto-implement-issue/` into `.ai/skills/om-auto-fix-issue/`.

### 2026-07 — Cross-skill coverage check in `om-setup-agent-pipeline`

Skills delegate to each other, so a cherry-picked `npx skills add … --skill <name>` install can
leave dangling references (e.g. `om-auto-fix-issue` installed without `om-root-cause`). Setup now
verifies coverage: it scans every installed skill for references to collection skills — by name and
via `om-<skill>/references/<file>` pointers — and prints a paste-ready
`npx skills add open-mercato/skills --skill <missing-1> --skill <missing-2> …` command for anything
missing (roster + detection script: `skills/om-setup-agent-pipeline/references/skill-coverage.md`).

- **Symptom of a stale installation:** a partial install only fails mid-pipeline, when a skill
  names a next step that is not installed — nothing warns at setup time.
- **Fix:** refresh the `om-setup-agent-pipeline` skill and re-run `/om-setup-agent-pipeline`
  (step "Verify cross-skill coverage") — it lists what is missing and the exact install command.

### 2026-07 — `update-issue` tracker operation + new `om-auto-manage-issues`

`om-prepare-issue` kept its name and create role, and gained a sibling —
`om-auto-manage-issues` — for existing issues: apply missing SDLC labels, clarify a
laconic issue's wording from its screenshot + terse text, and post an understanding
comment. The enrichment rewrites the issue body through a new tracker operation
**update-issue** (for GitHub: `gh issue edit --title --body-file`), which the
descriptor now defines.

- **Symptom of a stale descriptor:** `om-auto-manage-issues` can apply labels and
  post comments but cannot rewrite a laconic issue's body — the wording-clarify
  step degrades or is skipped because the installed descriptor has no
  `#### update-issue` section.
- **Fix:** re-sync `.ai/trackers/github.md` as above (the new `#### update-issue`
  section is the relevant addition). Custom providers: implement **update-issue**
  per the updated `TEMPLATE.md` contract (edit the issue's own title/body; do not
  touch labels or assignees — those have their own operations).

### 2026-07 — Browser providers and first-class agent-browser

Browser-capable skills now read `browser.provider` from
`.ai/agentic.config.json` and execute named operations from
`.ai/browsers/<provider>.md`. Fresh setups choose `agent-browser`, whose shipped
descriptor installs its native CLI, Chrome for Testing, and available OS
libraries autonomously on macOS, Linux, WSL2, Git Bash, and native Windows.
Playwright remains available as a provider and as the implicit fallback for
older configs.

- **Symptom of a stale installation:** QA skills continue using their embedded
  Playwright flow, or an explicit `browser.provider` cannot be resolved because
  `.ai/browsers/<provider>.md` is missing.
- **Fix:** run `/om-apply-upgrade-notes --yes` to add
  `browser.provider: "playwright"` (behavior-preserving for an existing repo)
  and install `.ai/browsers/playwright.md`; then change the provider to
  `agent-browser` and install its descriptor when the team wants the new
  default. A fresh `/om-setup-agent-pipeline` run may select agent-browser
  directly. Custom providers must implement the operations in
  `references/browsers/TEMPLATE.md`.

### 2026-07 — `attach-image-evidence` tracker operation (PR #14)

QA skills no longer embed host-specific screenshot-upload logic. `om-auto-verify-pr-ui` now hands
its screenshots to the tracker operation **attach-image-evidence**, which the descriptor
implements (for GitHub: upload to a slash-free `qa-evidence-<slug>` branch via the Contents API
and embed `raw.githubusercontent.com` URLs that render inline on public repos).

- **Symptom of a stale descriptor:** UI QA evidence comments list screenshot filenames and local
  artifact paths instead of rendering the images inline, with a note that inline rendering is
  unavailable.
- **Fix:** re-sync `.ai/trackers/github.md` as above (the new `#### attach-image-evidence`
  section is the relevant addition). Custom providers: implement **attach-image-evidence** per
  the updated `TEMPLATE.md` contract — never store evidence on the change's own branch, and
  degrade to posting links when the tracker cannot render uploaded images.

### 2026-07 — `om-prepare-test-env` + environment descriptor (PR #13, #15)

QA and integration-test skills now boot the app only through `om-prepare-test-env`, which writes
a shared environment descriptor at `<paths.qa>/test-env.json` (default `.ai/qa/test-env.json`)
that other skills attach to.

- **Symptom of a stale installation:** `om-auto-verify-pr-ui` or `om-integration-tests` cannot
  find a running instance, or boots a second app instead of reusing the one already started.
- **Fix:** install/refresh the `om-prepare-test-env` skill; no descriptor change required. If your
  repo ships its own ephemeral-env tooling, the skill discovers and reuses it — document specifics
  in a repo-local `.ai/skills/om-prepare-test-env/SKILL.md` override.

### Staged harness review hardening

The command environment retains non-secret `USER` and `LOGNAME` identity
variables. This fixes managed Claude authentication on macOS, where removing
them can hide a valid login or select stale credentials. Tokens and other
unapproved secret variables remain excluded.

The bundled Codex reviewer now receives a temporary strict Structured Outputs
schema. This fixes API rejection of the public schema's optional `version`
property. Refresh the runtime; no configuration migration is required, and
legacy unversioned output from other adapters remains supported.

Refresh the harness runtime and both installed hook commands together through
`/om-setup-agent-harness`. Publication hooks now activate only after `capture`
and deactivate on successful `stage` or explicit `end-run --worktree <path>
--start-state <original artifact> --reason <text>`. Stop owning processes before
ending an aborted or crashed run. The original artifact identifies its guard;
other linked worktrees and ordinary publication remain unaffected. Both hook
paths are quoted for repositories containing spaces. Legacy start-state files
remain readable. Repeated finding fingerprints retain the strongest severity,
including verifier escalation, and staging supports Unicode filenames.

The harness now checks reviewer content/index changes, all non-remote ref
namespaces, and exact reviewed content at staging. Stage commands require the
final implementation packet and approved host attestation; regenerate old
unreviewed handoffs instead of bypassing this check. Legacy raw provider JSON
remains accepted. Hooks are supplemental and require Bash/Node on macOS, Linux,
or WSL; host permissions must independently deny publication. Recover crashed
packet leases explicitly after verifying the owning worker stopped.
Command adapters require macOS, Linux, or WSL for process-group cleanup; native
Windows supports HTTP reviewers and artifact-only operations. Successful command
evidence must include exit code zero; failed packet or fresh-host validation
blocks staging regardless of the model verdict.

## Merge buddy — obsolete closure and worker concurrency

`om-auto-merge-buddy` accepts `--concurrency <n>` (positive integer, default `1`).
Parallel PR workers use separate worktrees and sequential inline stages;
requested/effective capacity is invocation-local and bounded by runtime support.
Queued dependency bumps and bug fixes may now close without merging when fresh
whole-diff evidence proves their entire value is already present on the actual
target. Both merge modes permit that evidence-backed closure. No merge/QA
signals are fabricated, and partially useful or uncertain PRs stay open.

Sync the additive **close-pr** operation from the shipped tracker descriptor
into the committed local descriptor, preserving customizations. Older copies
without it keep obsolete PRs open with a visible upgrade requirement. Update the
buddy skill and its references together. The status template omits dashboard
URLs/startup details, including inside JSON; existing own comments drop the
legacy Dashboard line on their next safe update. Dashboard access remains local.
