# Software delivery process

## Purpose

This file documents how work flows from ticket to merged PR in this repository. The agent skills configured in `.ai/agentic.config.json` enforce the process; humans read it here. PRs target `main`; issues and PRs live in github, with every tracker operation the skills run defined in `.ai/trackers/github.md` (edit that file to extend or override tracker behavior).

Work enters through two paths: a free-form task brief handed to an agent, or a filed ticket. Both converge on the same review loop, the same validation gate, and the same merge gates.

Before intake, the work is shaped: `om-discover` establishes the product context every later decision reads (`.ai/specs/product-brief.md` — who the users are, what hurts, what the product is not, which rules and decisions bind the work), `om-brainstorm` turns a single idea or question into a routing decision and a brief, and the spec skills (`om-spec-writing`, `om-auto-write-spec`) turn a feature into a design document before anything is built. Those steps feed the table below; they are not the ticket flow itself, and the Definition of Ready is the contract between them and Intake.

## Roles

- **Author** — the human or agent who writes the change. Owns the ticket from claim to a merge-ready PR.
- **Reviewer** — reads the diff and approves or requests changes. May be a human or the `om-auto-review-pr` skill; the `om-code-review` checklist applies either way.
- **Designer** — owns the flow and its states before the code exists, and the design contract the UI review reads back. May be a human, `om-ux-shape` for the shaping, `om-ux-review-pr` for the pass over a PR's screens.
- **QA reviewer** — exercises user-facing changes before they merge, with `om-prepare-test-env` to boot the app once and `om-auto-qa-pr` to walk it in a real browser. Manual means a person judges the result and owns `qa-approved`; it does not mean the work is unassisted. Always referenced by role, never by name or handle: assignments change.
- **Maintainer** — owns branch protection, the label taxonomy, the config, and this document; arbitrates when gates conflict.

## Ticket lifecycle

| Stage | What happens | Driven by | Done when |
|---|---|---|---|
| Discovery | The product context is established before any idea is weighed — problem and who has it, stakeholders, rules, flows, success criteria, scope — from material that exists, with every claim tagged by its evidence and every decision owned by a person. Then an idea, question, or itch is talked through: the problem is questioned, alternatives (including building nothing) are weighed, and the conversation ends in a routing decision. | `om-discover` (product level) and `om-brainstorm` (one idea), or a human | A product brief, or a routed conversation with a brief when the work continues |
| Intake | A ticket or task brief is filed in github and meets the Definition of Ready below. `om-prepare-issue` files it with SDLC labels and the ready sections; `om-auto-manage-issues` reports what an existing ticket still lacks. | Anyone, `om-prepare-issue`, `om-auto-manage-issues` | Ticket exists and is ready, or its gaps are named on the ticket |
| Triage | Confirm the issue is real, still unfixed on `main`, and not already claimed or covered by an open PR. Read-only; stops the chain cleanly when there is nothing to do. | `om-verify-in-repo` or a human | Confirmed actionable, or closed as no-action |
| Claim | The author claims the ticket so concurrent agents back off. See the claim protocol below. | `om-fix` / `om-auto-create-pr`, or a human | Claim visible on the ticket |
| Design | For a user-facing change, the flow and its states are settled before the code exists: what the screen does when empty, loading, in error, and without permission, and what the change deliberately does not do. A ticket that touches no UI skips this stage. | `om-ux-shape`, or a human designer | The flow and its states are decided, or the ticket is not user-facing |
| Implement | Locate the minimal change surface (`om-root-cause`, read-only), then implement the change with regression tests and run the validation gate. Task briefs without a ticket go through `om-auto-create-pr`, which plans, implements phase by phase in an isolated worktree, and runs the same gate. | `om-root-cause` + `om-fix`, `om-auto-create-pr`, or a human author | Change complete, validation gate green |
| PR | Commit, push, and open a PR against `main` with normalized labels. On a hand-worked branch, `om-check-and-commit` runs the gate, fixes obvious drift, and pushes when green. | `om-open-pr`, `om-auto-create-pr`, or `om-check-and-commit` | Open, labeled PR |
| Review loop | The reviewer reads the diff against the `om-code-review` checklist and approves or requests changes. Requested changes are addressed (`om-auto-continue-pr` resumes agent PRs from the tracking plan) and the PR is re-reviewed until approved. A user-facing change also gets a design pass: `om-ux-review-pr` walks the changed screens and reports findings ranked by user impact. That pass is advisory — it informs the review, it does not hold the merge. | `om-auto-review-pr` (single PR), `om-review-prs` (sweep), `om-ux-review-pr` (design pass), or a human | Approving review submitted |
| QA | A PR carrying `needs-qa` waits for QA. The reviewer boots the app once with `om-prepare-test-env`, walks the change in a real browser with `om-auto-qa-pr` — which attaches screenshots and a pass/fail report and touches no labels by default — and records the outcome. A flow worth keeping becomes `om-integration-tests` coverage. See the QA gate below. | QA reviewer, with `om-prepare-test-env`, `om-auto-qa-pr`, `om-integration-tests` | `qa-approved` applied by a QA reviewer or the permitted self-QA exception; `qa-failed` routes it back |
| Merge | `om-merge-buddy` reports, read-only, which PRs can merge now and which are close but blocked. `om-approve-merge-pr` re-checks every gate, approves, and squash-merges. `om-auto-merge-triage` proposes candidates for `automerge`, and labels those a human confirms. `om-auto-merge-buddy` works the PRs a human labeled `automerge` unattended until the three automerge signals hold, then marks them ready or squash-merges them. | `om-merge-buddy` + `om-approve-merge-pr`, `om-auto-merge-triage` + `om-auto-merge-buddy`, or a human | PR squash-merged into its current target branch |
| Post-merge housekeeping | Close issues the merged PR fixes; comment on issues whose PRs were closed without merging; turn leftover asks or review comments into tracked follow-up issues. | `om-close-fixed-issues`, `om-followup-issue-from-pr` | Tracker reconciled, follow-ups filed |

After merge, this process stops. Deployment, smoke tests, monitoring, and rollback belong to the repository's release process, not to this document: the Maintainer — or a release manager, when the team names one — drafts the changelog with `om-auto-update-changelog` and reconciles the tracker with `om-close-fixed-issues`, and `om-pipeline-retro` reads finished runs to rank what second passes cost. Merge is where this document ends; delivering the change to users is a separate process the team owns.

## Definition of Ready

A ticket is ready for implementation when the answers below are on the ticket or in a spec it links. They come in two tiers, because a spec can supply the second but never the first.

**Ticket-level — only a human can supply these:**

- the problem or need, and who has it (a user or a role);
- the expected outcome, and how it will be checked;
- what is out of scope;
- open questions, each marked blocking or non-blocking — no blocking question left unanswered;
- any autonomous assumption confirmed by a human (the resolved-assumptions comment on a spec PR).

**Spec-level — a covering spec supplies these, and `om-auto-write-spec` writes them when they are missing:**

- acceptance criteria;
- business rules;
- the happy path and the main unhappy paths;
- impact on data and permissions;
- dependencies;
- a link to the prototype or mockups when the change is user-facing.

For a bug, ready means reproducible: `om-verify-in-repo` is that gate, and the list above applies only to its ticket-level items. Enforcement: `om-prepare-issue` files tickets with these sections; `om-auto-manage-issues` records `READY_STATUS` per issue and posts a not-ready comment naming what is missing; `om-auto-fix-issue`'s feature route stops on a ticket that fails the ticket-level tier instead of speccing around the gap, the way `om-verify-in-repo` stops on a bug that is not real. Spec-level gaps are not a stop — the spec is authored. A maintainer may waive an item by saying so on the ticket.

## Product decisions as a protected contract

When `om-discover` has written `.ai/specs/product-brief.md`, its **Non-goals**, **Business rules**, and **Decisions** tables are protected the way `BACKWARD_COMPATIBILITY.md` protects contract surfaces. Each entry carries a stable id (`N01`, `R03`, `D07`), an owner, a status (`active` or `superseded`), a review-by date, and a required path for changing it. The rules:

- A PR that builds something a non-goal excludes, or contradicts a business rule or a decision, without a superseding entry in the same PR is a **blocker** in review, quoting the entry and its id. The way out is never "delete the code": it is "change the decision explicitly" — a superseding row approved by the entry's owner, with the maintainer arbitrating a dispute, as in Roles.
- The decisions in play are surfaced where people work, not remembered: `om-auto-manage-issues` lists them in its implementation-notes comment, `om-spec-writing` carries a *Decisions in play* section, and every PR body carries *Decisions touched*. A newcomer or a new agent reads them at the issue, the spec, or the PR, not in a chat history.
- An autonomous assumption a human confirmed on a spec PR (the resolved-assumptions comment) is recorded as a decision on the next `om-discover --refresh`, with the confirmer as owner, so the reason a thing is the way it is survives the people who decided it.
- Decisions age: an entry past its review-by date is flagged in review as due for a look, not enforced blindly. Which entries block more than they protect is a retro question.

## Optional staged handoff path

The additive agent harness stops between Implement and PR when a human wants to
review the exact index first. `om-fix-issue` and `om-implement-feature` reuse the
same specification, validation, integration-test, UI, and code-review gates,
optionally adding configured implementation workers and independent review
advisors. A successful run must leave the starting commit unchanged and all
intended files staged in an isolated worktree. It prepares a PR body but does
not commit, push, or create a PR.

The `multi` profile adds root-cause/spec and final-diff review councils. The
`optimized` profile adds bounded implementation workers. The
`multi-optimized` profile combines them while treating review from the worker's
model family as a self-check rather than independent confirmation. The optional
`agentHarness` configuration lives in `.ai/agentic.config.json` and is managed
separately by `om-setup-agent-harness`.

This repository uses a low-cost harness configuration: Codex `gpt-6-luna` at
`low` reasoning for implementation and review, plus `claude-haiku-5-5` at
`low` effort as a tool-free advisor. Both selected advisors are required in
`multi` and `multi-optimized`; use the same Haiku model and low effort for the
mandatory genuinely fresh Claude host review. Codex review is marked as a
self-check when Codex also implemented the change. The reduced model set does
not enable `high-assurance`; its independent-family requirements remain intact.

Every reviewer selected by a `multi` profile is invoked; quorum is a provider
readiness threshold, not a fan-out limit. For both the spec/diagnosis checkpoint
and final diff, the wrapper freezes one `om-code-review` packet, then starts a
new Claude context and every configured advisor concurrently. All six receive
the same complete rubric, packet, and subject without inherited implementation
context or peer findings. The bundled matrix therefore contains fresh Claude,
Codex, DeepSeek, Kimi, GLM, and MiMo review passes, with Codex marked as a
same-family self-check when Codex also implemented the change. The runtime
rejects stale hashes or a non-fresh Claude attestation instead of emitting a
final council result.

The opt-in `high-assurance` profile further divides implementation into
manifest-defined, file-disjoint packets. Each packet holds path leases, receives
risk-scaled blind review and fresh finding verification, uses a separate fixer
context when needed, and can advance only when trusted acceptance evidence is
bound to the exact reviewed diff. All packet ledgers must be `gated` before the
normal final review and staged handoff.
Fresh setup offers Codex, DeepSeek, Kimi, GLM, and MiMo as independently
selectable advisors, then permits custom model bindings. Availability and
subscription health are proven by per-model smoke reviews rather than inferred
from an installed executable alone.

## Label state machine

Pipeline labels are mutually exclusive: a PR carries at most one, and it names where the PR sits in the flow.

- A ready, non-draft PR carries `review`.
- The reviewer moves it: request changes → `changes-requested`; after fixes it returns to `review`; approval → `merge-queue`.
- `merge-queue` is routing, not proof of QA: a `needs-qa` PR legitimately sits there until QA signs off.
- Only a QA reviewer sets the `qa` pipeline label. They move a queued `needs-qa` PR from `merge-queue` to `qa` while testing, then back to `merge-queue` with `qa-approved` on pass, or to `qa-failed` on failure. Automated skills request QA with `needs-qa`; they never set `qa`.
- `blocked` and `do-not-merge` are set and cleared by humans and stop the flow wherever it is.

| Group | Labels | Exclusivity | Meaning |
|---|---|---|---|
| Pipeline | `review`, `changes-requested`, `qa`, `qa-failed`, `merge-queue`, `blocked`, `do-not-merge` | one at a time | Workflow state |
| Category | `bug`, `feature`, `refactor`, `security`, `dependencies`, `documentation` | additive | Kind of change |
| Meta | `needs-qa`, `skip-qa`, `qa-approved`, `qa-self-verified`, `in-progress`, `claim-reset`, `ci-monitoring` | additive | Process signals |
| Priority | `priority-low`, `priority-medium`, `priority-high`, `priority-extreme` | one at a time; unset = medium | Urgency of the work |
| Risk | `risk-low`, `risk-medium`, `risk-high` | one at a time; unset = medium | Blast radius of the change |

Category labels feed the changelog (`om-auto-update-changelog`) and any generated release notes, which group a PR by its category and print its title — so every PR carries at least one category and a title that reads as a release-note line (a conventional title stating the user-visible effect: `fix(checkout): keep the total after a discount edit`). Pick the category from what the PR changes for users, starting from its conventional-commit type:

| Change | Category |
|---|---|
| fixes a vulnerability, an auth or data-scoping flaw, or a vulnerable dependency | `security` |
| `feat` — new capability or public API | `feature` |
| `fix` — incorrect behavior corrected | `bug` |
| `refactor`, `perf`, `test`, `ci`, `build`, `chore` with no user-visible behavior change | `refactor` |
| `deps` / `chore(deps)` — dependency bumps | `dependencies` |
| `docs` only | `documentation` |

One category is the norm; add `security` next to `bug` or `dependencies` when the change closes a vulnerability (it then files under Security). PR-opening skills set the category; the review step verifies it and, with label permission, corrects a missing or wrong one itself — a label fix is never a finding and never changes the verdict. Fork authors usually cannot set labels, so their PRs get theirs from review.

Priority is how urgent the work is; risk is how dangerous the change is to ship. A one-line fix for an outage can be `priority-extreme` and `risk-low`; a large auth refactor that can wait can be `priority-low` and `risk-high`. A PR inherits both from its source issue unless the scope clearly changed. When an automated skill adds or changes a pipeline or meta label, it leaves a short comment explaining why.

When no priority label is set, infer one:

- `priority-extreme` — production outage, data loss, or an active security incident.
- `priority-high` — security hardening or a release-blocking regression.
- `priority-medium` — ordinary bug fixes and net-new features (also the default reading of unset).
- `priority-low` — cosmetic, docs-only, dependency bumps, follow-up cleanup.

When no risk label is set, infer one:

- `risk-high` — authentication and login sessions, data scoping, money, schema migrations, shared contract surfaces, or broad cross-cutting edits.
- `risk-medium` — an ordinary single-area change that ships with tests (also the default reading of unset).
- `risk-low` — docs-only, test-only, typo, or isolated cosmetic changes.

When signals conflict, pick the higher label and say why in the label comment. A `risk-high` PR is not merely advised to get more scrutiny; it triggers gates:

| Area behind `risk-high` | What the PR must carry |
|---|---|
| Auth, sessions, permissions | an integration test for the denied path and the wrong-scope read; a second person's review |
| Data scoping | an isolation test proving one scope cannot read another |
| Money | tests for the failure, retry, and idempotency paths; a second person's review |
| Schema migrations | a migration test up and down, and a rollback plan in the PR body |
| Shared contract surfaces | the consuming side exercised, per `BACKWARD_COMPATIBILITY.md` |
| Any `risk-high` | `needs-qa` when user-facing; no self-QA unless the base-branch config sets `qaSelfSignoffRiskHigh: true`; `om-code-review` blocks without the evidence above unless a maintainer waives it on the PR |

For existing PRs, the PR's `baseRefName` is authoritative for base updates, review diffs, required-check lookups, and the merge destination. The configured `baseBranch` supplies the default for new PRs; release and feature branch targets are preserved. Re-read the target after retargeting or a fork replacement before evaluating merge readiness.

Operators control these labels outside the pipeline taxonomy:

- `do-not-close` protects an issue from automated housekeeping closure.
- `automerge` enrolls a PR in `om-auto-merge-buddy`. An operator can apply it to
  a PR or issue, use either fixer's `--automerge` flag, or confirm the
  `om-auto-merge-triage` proposal.
- `automerge-now` also enrolls a PR and tells either fixer to hand off to the
  buddy for one immediate visit. On an issue, the fixer copies the current
  request to the implementation PR. It copies `automerge-force` from that
  issue only when both labels are present at handoff.
- `automerge-force` is a risk-only modifier on an authorized PR. With
  `automerge-now` it selects the automation-only approval policy below. It
  never authorizes queue intake by itself.
- `automerge-prepare` restricts an authorized PR to preparation.

The buddy is the automated merge owner. It tracks three evidence-backed
signals. The fixers may seed those signals with fresh review, QA and local
CI in ordinary queue preparation. The buddy revalidates the evidence:

  - `automerge-signal-1-cr` — `om-auto-review-pr` approved the current head; independent native approval is additional only when the resolved policy requires it.
  - `automerge-signal-2-qa` — QA is not required (`skip-qa`, or no `needs-qa`), or `qa-approved` is pinned to the current head by its `QA head:` line. Only `om-auto-qa-pr` may apply it through self-QA, on `risk-high` only under the explicit invocation-scoped risk override below or the `qaSelfSignoffRiskHigh` opt-in.
  - `automerge-signal-3-ci` — every check on the current head finished green, with no conflicts.
  - `automerge-signal-3-passes-local-ci-checks` — the alternative CI signal, produced in ordinary fixer queue preparation or an immediate buddy visit: every configured validation command passed locally on the current head, no host check has failed, and there are no conflicts. Pending host checks do not block it, and they are never reported as green.

  On its first visit to a PR, when no signal is recorded yet, the buddy derives the initial signals from the PR's real state: its labels, reviews and comments, and its CI checks on the current head. It then starts from the first signal still missing, so review, QA or CI work already done is not repeated. A missing signal is produced by `om-auto-review-pr --autofix`, `om-auto-qa-pr`, or `om-auto-fix-pr`, each run with `--orchestrated` so the buddy alone owns the claim and the labels. CI that is still running is parked under `ci-monitoring` and checked again later. A PR that cannot be fixed within the attempt limit is parked under `automerge-blocked`; remove that label to retry. A fork PR is carried forward to a credited replacement that keeps the label. In `prepare-to-merge` mode, a PR with all three signals gets `merge-queue`. In `prepare-and-merge` mode (the missing-config default) it is squash-merged, bypassing other labels and host merge rules, because the three signals are the gate. Removing both `automerge` and `automerge-now` stops the automation.

Mode and independent review come from `.ai/agentic.config.json`:
`automerge.mode` defaults to `prepare-and-merge`, and
`automerge.requireIndependentReview` defaults to `false`. Explicit `--mode`,
`--require-independent-review` or `--skip-independent-review` override current
config; conflicting review flags/invalid values stop. Automatic code review and
actionable inherited objections remain required. Default mode does not wait
for native approval or a stale requested-changes state after objections are
resolved. Strict policy needs fresh nonauthor/nonautomation human native
approval on the current head before either prepare mode finishes, with no
newer standing requested-changes verdict; missing approval waits without
repeating automated stages or consuming attempts. Recheck policy/evidence at
every entrance and final guard; saved status/scheduler policy is never authority.
Standalone skills keep their existing review gates. `automerge.defaultToHumanQa`
defaults false: missing mandatory local QA approval/testable gaps schedule real
`om-auto-qa-pr --orchestrated` for coverage/legitimate self-sign-off, reusing
current covered evidence. True prefers human approval; explicit `--human-qa` or
`--auto-qa` overrides config. Only verified ineligibility/blockers or explicit
human routing wait for a human; no preference fabricates approval labels.

### Immediate automation-only approval

When an authorized PR carries both `automerge-now` and `automerge-force`,
the buddy posts a PR comment stating that it skipped the protected-area
check and let automatic QA satisfy `needs-qa`. The merge requires automated code review with actionable
findings resolved, a real host CI pass or a complete local CI mirror, and
current-head auto-QA PASS with coverage when QA applies. This policy skips
ordinary human sign-offs, including separate native approval, except an
active narrower human-QA gate label, which still needs a human sign-off. A covered
current-head auto-QA PASS satisfies `needs-qa` without `qa-approved` when the
QA gate applies. Active `qa` stops preparation and merge under either policy
until the QA reviewer removes it. Unresolved workflow approval holds block
both CI pass paths, and completed host failures block the local CI alternative.
Explicit vetoes and blocks still stop the run. The active finish mode and `automerge-prepare` still control
whether the buddy prepares or merges. Removing either label restores the
ordinary approval rules before the next merge decision.

### Explicit automerge risk override

`om-auto-merge-buddy --force` records the operator’s explicit exception on the
PR and run for this invocation only. It waives the risk-high integration-evidence
requirement and risk-high self-QA exclusion; the QA skill must still complete
real verification, attach screenshots and pin its sign-off to the tested head.
Full review, actual correctness/security findings, the configured validation
gate, required QA, CI, conflicts and the merge head guard remain. It does not
change risk labels or authorize claim takeover. The buddy passes the separate
`--skip-risk-checks` flag to orchestrated stages. Without `--force`, even on
resume, strict gates apply and override-derived review/QA approvals cannot be
reused as ordinary approvals. Standalone skill defaults are unchanged.

The independent `--skip-pre-existing-ci-errors` flag permits only an individual
completed CI failure proved identical on the exact current target SHA, using
matching workflow/job context, unchanged relevant CI definitions and actual
matching diagnostic/root cause. Record both runs, SHAs and the proof; pending,
new, unreadable or unknown failures are not waived. The flag is invocation-only,
never enabled by `--force`; later strict runs and target advances/reruns require
fresh CI evaluation. A waived failure stays visibly failed, not green. Local
validation and all other gates remain unchanged.

For human-authorized automerge PRs, signal 2 also accepts a trusted completed
`om-auto-qa-pr` PASS on the unchanged head, independently of manual-approval
labels or self-QA eligibility, including evidence-only and risk-high reports
with disclosed coverage limitations. Trust requires same-author starter,
report and completion history from an account with write access; resolve legacy
short `Verified` SHAs uniquely to the exact current head. Keep limitations
visible, add no `qa-approved`/`qa-self-verified`, and skip duplicate QA attempts.
Newer trusted FAIL, revocation/deletion or head changes invalidate this evidence.
This automerge signal exception leaves standalone QA and other merge skills'
manual-approval gates unchanged.

## The QA gate

Under ordinary policy, **a PR carrying `needs-qa` requires `qa-approved` to merge**, even when every other check is green. `om-merge-buddy` classifies such a PR as blocked and `om-approve-merge-pr` refuses to merge it. Only the immediate two-label policy in `om-auto-merge-buddy` can satisfy this requirement with a covered current-head auto-QA PASS. Active `qa` blocks both policies.

- Apply `needs-qa` to UI changes, new features, and other user-facing behavior that needs manual exercise.
- For a UI change, QA covers more than "it works": the state matrix (default, empty, loading, error, no-permission, long content, narrow viewport) is part of the pass/fail, and so is conformance to the design contract in `.uxproof/` when the repository has one. A missing state fails QA. `om-ux-review-pr` remains the advisory design review; its objective checks are the ones QA runs.
- `skip-qa` is the explicit opt-out for docs-only, dependency-only, CI-only, test-only, and similarly low-risk non-user-facing changes. Never combine it with `needs-qa`.
- `qa-failed`, `do-not-merge`, and `blocked` are hard blocks regardless of every other signal. An active `qa` pipeline label means a tester is on the PR right now — never merge under an active tester.
- Under ordinary policy, a QA reviewer satisfies the gate by testing the PR and applying `qa-approved`. The immediate two-label policy uses the automated evidence described above.
- **A human verdict answers the request.** When a human applies `qa-approved` or `qa-failed`, the automation removes `needs-qa` (`om-auto-review-pr`, `om-auto-fix-pr`, `om-auto-merge-buddy`). QA stays required: `qa-approved` stays pinned by `QA head:`, and `qa-failed` stays a hard block until a human removes it. Autofix runs fix QA findings, from human QA notes and from `om-auto-qa-pr` FAIL reports, like review findings. After a fix they re-apply `needs-qa` to request a re-test; they never clear `qa-failed`.
- **`qa-approved` is pinned to a commit.** The comment that grants it — the QA reviewer's note, or the self-QA evidence comment — carries the line `QA head: <sha>` for the head that was tested. A push after that line leaves the label in place but stales it: `om-merge-buddy` reports "QA evidence older than head", and `om-approve-merge-pr` asks for confirmation before merging. The way back is a QA reviewer re-testing, or stating on the PR that the new commits do not touch the tested scope, with a fresh `QA head:` line.
- **Self-QA exception**: when no QA reviewer has capacity in time, any engineer — or `om-auto-qa-pr --self-qa-signoff` — may sign off instead, on a `risk-low` or `risk-medium` PR, or on any risk level when `qaSelfSignoffRiskHigh` is on (next bullet). The evidence attached to the PR names the scenario exercised, the environment, the test data, the observed result, the negative cases tried, and the `QA head:` line. Then apply both `qa-approved` (so the gate passes) and `qa-self-verified` (so the exception is auditable). No evidence, no `qa-approved`.
- **No self-QA on `risk-high` by default.** Unless the opt-in below is on, a PR labeled `risk-high`, or one whose diff touches auth, sessions, data scoping, money, schema migrations, or shared contracts (the `risk-high` inference above), needs a QA reviewer, or a maintainer's explicit exception stated on the PR; `om-auto-qa-pr` withholds the sign-off on such a PR and posts the evidence only. A change to auth or money also needs a second person's review regardless of the QA path. **Opt-in:** a repository that has another human QA backstop may set `"qaSelfSignoffRiskHigh": true` in `.ai/agentic.config.json`. Self-QA then covers `risk-high` PRs too. The key is read from the PR's base branch only, and it never covers a narrower `qaGateLabel` such as `needs-human-qa`. This repository sets it.

## The claim protocol

Before mutating an issue or PR, read **get-lock** as well as assignees, `in-progress` and live claim comments. GitHub, GitLab and Forgejo use atomic **acquire-lock**: create the descriptor's reserved ref exactly once, pointing to a unique metadata commit carrying the owner/run/item. Only that creator proceeds. Same-login bots still compete; an existing ref blocks even before comments or labels exist. The winner retains a claim comment with legacy prefix plus `Claim-Run`, `Claim-Actor`, `Claim-State`, `Claim-Lock` and `Claim-Lock-SHA`. Claim/comment ids are additional audit evidence. Assign when supported, then verify `in-progress` as the mandatory second check; confirmed unassignable bots omit only assignment.

Only trackers explicitly lacking an atomic primitive use comment-first election: fresh complete reads select the lowest live creation-order candidate, and losers withdraw their own candidate without labels or work. Git-host permissions, API or transport failures and missing operations block acquisition; never silently downgrade GitHub/GitLab/Forgejo to comment mode. Linear/Jira issues retain comment election; their GitHub PRs delegate atomic operations. Upgrade installed claimers/descriptors together. Non-atomic providers retain safe complete-list/edit fallback for older descriptors.

Chains pass the same run id, comment id and exact lock SHA and retain ownership through handoffs. Before each phase/mutation/publication re-read ownership and reset history. At completion, clean only owned labels/assignments, mark the original comment released, then **release-lock** last. Git hosts delete through an explicit expected-SHA Git lease, so delayed cleanup cannot delete a successor. This is metadata housekeeping, not publication of staged project work.

**Recover in the GitHub UI:** stop the stalled runner and delegated workers, then add the human-only `claim-reset` label. The next invocation audits the human label event and conditionally retires only the exact old lock whose server creation time predates it. Recovery still competes for a new create-only lock; a changed SHA stops recovery. Removing `in-progress` alone does not clear a lock. The label may remain as a breadcrumb; remove/reapply for a later reset. Historical resets survive label removal. Reset/stale/force recovery never waives live local leases, QA or merge gates and cannot cancel a command already executing. Non-GitHub issue providers without an audit report unsupported UI recovery.

GitHub/Forgejo reserve `refs/om-locks/{kind}-{number}`; GitLab reserves `refs/heads/om-locks/{kind}-{number}`. GitLab/Forgejo have no authenticated ref-creation timestamp (`createdAt: null`); client `metadataCreatedAt` never authorizes time-based/UI recovery. Those paths block without a server audit; explicit force still requires stopped workers and exact-SHA deletion. Lock pushes may trigger CI/hooks; reserve/filter their namespaces through reviewed repository policy.

Normal Git-host acquisition is atomic; recovery relies on correct liveness decisions and cooperative boundary checks. Comment fallback retains an eventual-visibility race that can duplicate work. See the tracker contracts for **get-lock**, **acquire-lock**, **release-lock**, **get-claim-reset**, **claim-winner** and **withdraw-claim**.

`in-progress` means **actively working**. Once an agent's work is finished and fully reported — labels applied, review submitted, comments posted — it swaps `in-progress` for `ci-monitoring` if it still intends to report the CI outcome. `ci-monitoring` is **not** a claim and blocks nobody: it says only that the CI-result follow-up comment is still owed, so another agent or a human may act on the PR freely. That distinction matters because CI runs long: an agent that reported its work and then died while watching a run leaves an honest, self-describing state instead of a lock nobody holds. The label comes off when the follow-up lands, or when the agent gives up waiting at `ci.maxWaitMinutes` and says so.

The normal PR flow releases the claim when work finishes, on success and failure alike. A successful staged-only issue handoff instead retains its claim while the human reviews the index; publishing or the wrapper's explicit abort path releases it. A stale `in-progress` with no recent activity may be cleared by the maintainer.

### Reporting is decoupled from CI

Agents apply labels, submit reviews, and post comments **as soon as their work is done**, without waiting for CI to go green. A review submitted while checks are still running says so in its body: branch protection plus the QA-approval gate hold the actual merge, and the approval covers the code, not a green run. The CI outcome arrives afterwards as a follow-up comment, which also corrects the pipeline label if the result changes the verdict.

The wait for that outcome is bounded by `ci.maxWaitMinutes` (default 40). When it expires with checks still running, the agent stops waiting, runs the local validation gate as its own evidence, posts that together with the still-pending check names and an explicit statement that no further follow-up is coming, drops `ci-monitoring`, and finishes.

A red signal does not short-circuit the review either. A failing required check or a conflicted head is collected as a **blocker finding** and reported together with the full code review, never instead of it: one review cycle gives the author the failing check, the conflict, and every code finding at once, rather than the cheapest red flag first and another cycle to discover the rest. Such a verdict is still `changes-requested` — completeness changed, the gate did not.

None of this touches the merge gates. Reporting early is safe; merging early is not — required checks still gate every merge (the one opt-in exception is the local-CI automerge signal, where no host check may have failed), and the merge tooling refuses until they are genuinely green.


## The automation contract

The `om-auto-*` skills run this process unattended and are chainable: each accepts the artifact the previous one produced (an issue id, a spec path, or a PR number from the `PR: #<number> (link: <url>)` reference line every PR-producing skill emits), and each detects work already started — an open PR referencing the issue or plan — and continues on it rather than opening a duplicate. A completed autonomous run leaves a **ready** (non-draft), fully labeled PR — one pipeline label, category, QA meta, one priority, one risk — with a run-summary comment and, for user-facing changes, screenshots from the working app attached as PR evidence. Draft PRs are reserved for explicitly incomplete states: spec-only design PRs, interrupted hand-offs, or autonomous defaults flagged for human confirmation. Automation applies `qa-approved` only through the self-QA exception (`om-auto-qa-pr --self-qa-signoff`, always paired with `qa-self-verified`, on `risk-high` only under the explicit invocation-scoped risk override below or the `qaSelfSignoffRiskHigh` opt-in); no authoring, review, or merge skill ever applies it.

## Validation gate

Every PR passes the full validation gate before review sign-off, in this order:

- `bash scripts/lint.sh`
- `node scripts/test-browser-providers.mjs`
- `node scripts/test-tracker-providers.mjs`
- `node scripts/test-classify-runs.mjs`
- `node scripts/test-close-keywords.mjs`
- `node --test scripts/test-ux-design.mjs scripts/test-ux-design-comments.mjs`
- `node scripts/test-agent-harness.mjs`
- `node scripts/test-agent-harness-security.mjs`
- `node scripts/test-review-sweep.mjs`
- `node scripts/test-issue-triage.mjs`
- `node scripts/test-spec-delta.mjs`
- `node scripts/test-qa-triage.mjs`
- `node scripts/test-qa-batch.mjs`
- `node scripts/test-pr-triage.mjs`

Any non-zero exit fails the gate and blocks the PR. The implementing skills run the gate before opening a PR, and `om-check-and-commit` runs it before pushing a hand-worked branch. The command list lives in `.ai/agentic.config.json`; when it changes, update it there and in this section together.

## Amending this process

This document and `.ai/agentic.config.json` describe the same process: change them together, and re-run the `om-setup-agent-pipeline` skill when the toolchain or label taxonomy changes. The design contract the Design and Review stages read is set up the same way, once rather than per ticket: `om-ux-setup` extracts it from the repository, and is re-run when the design system changes. Per-skill deviations — extra review rules, a different PR body template, an added gate step — belong in a repo-local skill of the same name at `.ai/skills/<skill-name>/SKILL.md`, which takes precedence over the installed skill (and can `@`-import or reference it to extend rather than replace it); local rules win, but a repo-local skill cannot grant what the installed skill's safety rules forbid.

## Human-confirmed issue autofix queue

`om-auto-issue-triage` proposes useful open issues with decided scope and bounded
work. It applies `autofix.label` (default `cez-autofix`) only to issues a human
confirms after seeing evidence. It skips active/uncertain claims, preserves
assignees, rechecks current state and verifies label read-back. The label may
trigger the repository's existing worker; this skill does not install or invoke
one. Implementation remains `om-auto-fix-issue` or the existing worker, with all
normal specification, code-review, QA and CI gates unchanged.

## QA triage policy

`om-auto-review-pr` evaluates QA lanes on every invocation, including unchanged
heads; `--triage-only` updates classification without a review verdict.
The optional `humanQaPolicy` config adds path rules, a UI threshold, design
evidence and human-verdict preservation. Its absence retains documented defaults.
Human QA verdicts and existing requests take precedence over `skip-qa`.
This additive triage does not waive the risk-high evidence or self-QA restrictions
above; changes to downstream merge/QA routing require a coordinated follow-up.


## Optional batch QA

With `humanQaPolicy.batchCheckLabel` configured, triage can request a human
check after merge alongside automatic QA. The extra label does not waive
`needs-qa`, the configured human gate, or any existing merge requirement.
Without the optional label, the previous triage rules remain in force.

`om-qa-batch --cut` opens a batch: one open batch at a time (detected by
`qaBatch.batchBranchPrefix`), range from the last green tag, a committed
batch record and a batch PR with a deterministic QA package. Source PRs are
never merged into a batch; blockers are fixed by commits on the batch
branch; a stable batch is tagged green and merged back with a merge commit.
`om-qa-batch` builds a checklist from the exact batch range. Its explicit
write actions use the normal action-scoped claim and consolidated label
rationale. The separate `qaBatch.inProgressLabel` freezes refresh while a
human tests. Only that human may record the batch verdict; a stable verdict
requires the tested head to match the batch and no open blockers. Optional
`qaBatch` settings and their defaults are owned by the pipeline setup skill.
