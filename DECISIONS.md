# Decisions

Engineering decisions behind this repository. Read this before proposing structural changes.

## Why a separate repository

These skills were authored and battle-tested inside the [Open Mercato](https://github.com/open-mercato/open-mercato) monorepo, where they live under `.ai/skills/` and are distributed to standalone apps by the monorepo's own tooling. An earlier internal design (spec `2026-04-24-mercato-cli-skills-sync` in the monorepo) explicitly rejected a separate skills repository — correctly, for the problem it was solving: internal distribution to scaffolded apps.

This repository solves a different problem: public adoption outside the Open Mercato ecosystem. The PR pipeline the skills implement is not product-specific; any team with a GitHub repo can run it. A separate repo lets the skills be installed with one command into any project, keeps them free of monorepo assumptions, and replaces nothing internal — the monorepo remains the source of truth for its own `.ai/skills/`, and no sync tooling between the two exists in v1. Divergence is expected and acceptable: this repo generalizes, the monorepo specializes.

## Layout

`skills/<name>/SKILL.md`, with optional `references/` and `scripts/` per skill. This is the layout the [skills.sh](https://skills.sh) CLI (`npx skills add open-mercato/skills`) scans and installs into `.claude/skills/` and the equivalent directories of other coding agents. No registry submission is required. Frontmatter contract: `name` must equal the directory name, `description` must be present — enforced by `scripts/lint.sh` in CI.

## Naming

The skills keep their upstream `om-*` names (`om-auto-create-pr`, `om-fix`, …). An earlier revision dropped the prefix; it came back deliberately, for drop-in compatibility with the upstream monorepo: with identical names, a repo that already keeps specialized versions under `.ai/skills/om-*` shadows the installed skills automatically via the repo-local override convention (see Project fit below), and existing slash-command muscle memory keeps working. The one skill with no upstream counterpart, `om-setup-agent-pipeline`, takes the prefix for consistency. One deliberate divergence from upstream naming: upstream `om-auto-fix-github` is `om-auto-fix-issue` here — with the tracker provider layer the skill fixes issues from any configured tracker, so the GitHub-specific name would misdescribe it. In a drop-in install the upstream monorepo keeps its own `om-auto-fix-github` alongside; the two do not shadow each other.

## Configuration

All skills read a single per-repo config file, `.ai/agentic.config.json`, written once by the `om-setup-agent-pipeline` skill. This mirrors the config-file design merged upstream (Open Mercato PR #3686, which replaces per-skill override documents with a wizard-generated config). Base branch, validation commands, label taxonomy, QA gate, and working paths all come from that file; nothing is hard-coded. A skill invoked in a repo without the config runs `om-setup-agent-pipeline` itself before continuing — interactively when a user is present to answer the setup questions, with `--defaults` when running unattended — so the pipeline self-configures on first use instead of bouncing the user.

## Additive staged-only agent harness

The configurable multi-model harness is a separate execution layer, not a
refactor of the existing PR pipeline. `om-harness` owns shared runtime contracts;
`om-fix-issue` and `om-implement-feature` wrap lower-level analysis,
implementation, testing, and review skills; thin `multi`, `optimized`, and
`multi-optimized` aliases select profiles. Existing `om-auto-*`, publication,
and review skills remain unchanged and keep their current behavior.

Harness runs have a structural delivery boundary: work occurs in an isolated
worktree, the starting refs and reflogs are recorded, no intermediate commit is
allowed, and the run succeeds only when that Git state is unchanged and all
intended files are staged from an explicit allowlist. Commit, push, and PR
creation remain a later explicit user decision. Issue runs keep their claim on
a successful staged handoff and expose an abort path that releases it.

Harness policy is an optional `agentHarness` object in the existing
`.ai/agentic.config.json`; it is configured independently by
`om-setup-agent-harness` so users can rerun model setup without regenerating the
general pipeline. Executable provider commands, endpoints, and credential
environment-variable names come only from a trusted base-revision snapshot plus
an optional user-local overlay, never from the task branch. Reviewers emit a
versioned JSON result; host-facing Markdown, including the model-by-finding
matrix, is rendered deterministically from that artifact.

Profile reviewer lists define fan-out: every selected reviewer is invoked.
Quorum fields define the minimum successful evidence required when a provider
is unavailable; they never sample or cap that list. Wrapper-level review starts
in a new host context with no inherited implementation transcript. The
runtime prepares the exact subject, validation evidence, repository rules, and
installed `om-code-review` rubric as one SHA-256-bound packet. Fresh host and
the provider council start concurrently; the runtime waits for and validates
the host's matching artifact before it emits the final result. Every advisor
receives the same full rubric and packet in a fresh process or API invocation.
The bundled `multi` result therefore contains
the host plus all five configured model passes in one matrix, while provider
quorum remains separate from the mandatory host pass.

The bundled jury also exposes an opt-in `high-assurance` profile without
changing the four original profiles. It adds a versioned packet manifest and
ledger, path leases, risk-scaled blind reviewer assignments, fresh finding
verification, a separate fixer context, explicit model budgets, and an
exact-diff deterministic evidence gate. Gate commands remain host-run trusted
operations; the runtime records their evidence but never executes commands from
model-authored artifacts. This keeps orchestration policy separate from the
existing skills and preserves the stage-only boundary.

The setup skill ships a selectable cross-model jury matching the reference
deployment: Codex, DeepSeek through its API, Kimi through its managed
subscription, and GLM plus MiMo through OpenCode Zen. These are defaults rather
than a closed list. Users may enable any subset or add generic command and
OpenAI-compatible bindings. Provider authentication remains local: environment
variables, managed CLI login, or official local provider auth stores; secrets
are never copied into repository configuration or reports.

### Codex host extension

Setup records the selected conducting agent, Codex or Claude, as repository host policy. Explicit `--host` must agree with that configured host; a repository without a host retains the runtime legacy default Claude. Switching a mixed-client team requires a deliberate shared configuration change, not a user-local provider overlay. The mandatory fresh reviewer uses that same host in a new context; installation of another CLI never selects the conductor. Codex must not depend on Claude styles, hooks, executables, or artifacts. Setup exercises host-bound review/staging in an isolated fixture before reporting readiness.

Strict version 1 readers reject additional contract keys, so Codex uses version 2 packet and attestation envelopes with a hash-bound host identity. Legacy Claude envelopes and omitted-host configuration keep their existing behavior. Capture binds the host before edits; review and stage reject mismatched host/family, inherited context, stale hashes, and unsuccessful evidence.

## Product-agnosticism gate

CI greps `skills/**` for tokens that would betray monorepo leakage: Open Mercato product references, a hard-coded base branch name, a hard-coded package manager, and upstream-only file conventions. The `om-` prefix itself is not banned — it is the naming convention (see Naming); agnosticism is about behavior, not the name. The gate is scoped to `skills/**`; README, LICENSE, and this file may reference the upstream project.

Several tokens were initially banned and later deliberately unbanned as they turned from upstream leakage into generic, configurable conventions: `AGENTS.md` (an open standard — reading it is exactly how the skills pick up project specifics), `.ai/specs` (now the default value of the `paths.specs` config key, not a hard-coded upstream path), `BACKWARD_COMPATIBILITY.md` and the task-routing concept (now project-doc generators in `om-setup-agent-pipeline` that derive their content from the target repository, not from the upstream monorepo). The gate still bans what is genuinely product-specific: Open Mercato references, a hard-coded base branch or package manager, and upstream helper names.

## Project fit: AGENTS.md, SDLC.md, overrides

Project-specific knowledge lives in three places, none of them inside the installed skills. Machine-readable settings go in `.ai/agentic.config.json`. Prose specifics (coding standards, architecture, conventions) go in the repo's own `AGENTS.md`/`CLAUDE.md`, which every skill reads before working; `om-setup-agent-pipeline` scaffolds a starter when none exists. Per-skill behavior changes go in a repo-local skill of the same name at `.ai/skills/<skill-name>/SKILL.md`, which every installed skill checks for right after loading the config and follows when present — local rules win, but a local skill can never relax the installed skill's safety rules. A local skill that only extends the installed one `@`-imports or references it and adds rules on top; where a coding agent does not expand `@`-imports natively, "read the referenced skill and honor it" works the same. This replaced the earlier `.ai/agentic-overrides/<skill-name>.md` convention: the local variant now lives where the upstream monorepo already keeps its own skills, and is itself a complete skill — so a repo can move from extending a skill to fully owning it without changing paths, and installing this collection into the upstream monorepo makes the installed skills defer to the specialized `om-*` versions automatically. `om-setup-agent-pipeline` also generates `SDLC.md`, a human-readable description of the ticket flow the skills automate (stages, label state machine, QA gate, claim protocol), so the process is documented for people, not only encoded in skills. The same setup generates — each only when missing, always derived from the target repository rather than copied from upstream — `CODE_REVIEW.md` (repo review rules, auto-applied by om-code-review), `BACKWARD_COMPATIBILITY.md` (protected contract surfaces; review skills flag violations as Critical and implementation skills warn the user), and an `AGENTS.md` with a task-routing table built by scanning the repo layout.

## Test environment: agnostic, not stripped

An earlier revision (see Deferred) removed the upstream ephemeral-environment machinery from `om-integration-tests` entirely, leaving each skill to rediscover how to run the app. That under-served the QA path: `om-auto-verify-pr-ui` needs a *running* app to drive a browser against, and re-deriving the boot on every run is slow and non-deterministic. The resolution is a dedicated, product-agnostic skill — `om-prepare-test-env` — that owns "get the app running and make it reusable" without assuming a stack. It does one of three things, chosen from what the repo actually contains: reuse the repo's own ephemeral/test environment when it ships one (open-mercato's is exactly this case); generate Docker/testcontainers-style bring-up scripts for the project's detected backing services when a disposable environment is wanted and none exists; or run the app directly (docker/dev/production build) for apps that need no services (a static/SSR site is exactly this case). It writes a shared environment descriptor (`<paths.qa>/test-env.json`) so `om-auto-verify-pr-ui` and `om-integration-tests` attach to one booted instance instead of each booting their own. This keeps the collection agnostic — the machinery is discovered or generated per repo, never copied from upstream — while restoring the boot-once/attach-many property the upstream ephemeral env provided. Two config keys back it: `paths.scripts` (default `.ai/scripts`, generated launchers — committed, reproducible) and `paths.qa` (default `.ai/qa`, running-state descriptor + per-run QA artifacts — gitignored).

`om-auto-verify-pr-ui` is migrated from upstream but generalized on two axes beyond stack-agnosticism: it is **tracker-optional** (with a tracker + PR number it claims the PR and posts evidence as a comment; without one it verifies the local worktree and writes a JSON+Markdown report plus screenshots to `<paths.qa>/artifacts_<runId>/`), and it delegates the boot to `om-prepare-test-env` rather than hard-coding an ephemeral command. The upstream name is kept per the naming policy (drop-in compatibility with the monorepo's own `.ai/skills/om-auto-verify-pr-ui`).

## Tracker abstraction

No skill calls a tracker CLI or API directly. Skills name **tracker operations** (**get-issue**, **create-pr**, **comment-pr**, **merge-pr**, …) and a single committed descriptor file, `.ai/trackers/<tracker>.md` — selected by the config's `tracker` field and installed by `om-setup-agent-pipeline` — defines how each operation executes. The collection ships GitHub and GitLab end-to-end plus Linear/GitHub and Jira Cloud/GitHub split descriptors, alongside `TEMPLATE.md` for new providers. The descriptor is a markdown instruction layer rather than code on purpose: it is read by the agent at runtime, so it works identically across coding agents, and the repo's committed copy is the override point — teams edit it to extend or replace any operation, the same "local file wins" model as repo-local skills. Split setups implement issue operations against the issue tracker and delegate repository, PR, review, CI, and PR-label sections to the companion GitHub descriptor. An earlier design kept `gh` calls inline in the skills and deferred extraction until a second provider existed; the extraction was pulled forward because inline calls made every skill GitHub-shaped and blocked the drop-in/override story. CI now enforces the layer: the lint gate rejects `gh` and `glab` commands inside `skills/**` outside the shipped tracker descriptors.

## Browser-provider abstraction

Browser automation uses the same committed markdown-descriptor pattern as
trackers, under `.ai/browsers/<provider>.md` and selected by
`browser.provider`. The shared operation contract separates agent-driven
exploration, assertions, screenshots, and autonomous tool provisioning from the
skills that consume them. Fresh setups select agent-browser; Playwright remains
shipped as a compatibility provider, and absent config keys/legacy
`test-env.json` files continue to mean Playwright. Repository-native E2E suites
stay authoritative regardless of the exploration provider. This boundary avoids
hard-wiring every QA skill to a single CLI while keeping the repo's committed
descriptor as the customization point.

## Feature-request path: spec-then-implement

Bugs and feature requests need different triage. The autofix chain's gate
(`om-verify-in-repo`) proves a defect is real and still unfixed — the wrong
question for a feature, which has no bug to reproduce and would be wrongly stopped
with `NO_ACTION_NEEDED`. So the issue entry path now classifies first:
`om-auto-fix-issue` routes a feature request to the new `om-auto-implement-issue`,
which composes `om-spec-writing` and `om-auto-create-pr` — it confirms the feature
is unbuilt, lands a spec on the PR as the first commit (design visible before
implementation), then implements the spec phase-by-phase through the existing
worktree/validation/label/review machinery. The new skill is a thin router that
delegates to those two skills rather than duplicating their protocols. In the same
spirit, `om-prepare-issue` stops merely recommending a spec for substantial
features: when none exists in the repo or an open PR, it authors one via the same
`--spec-only` spec PR and links it on the issue — its one exception to being
tracker-only, and design-only (never implementation).

`om-spec-writing`'s Open Questions gate is a hard human stop, which is correct when
a person is driving but would strand an `om-auto-*` run (e.g. `om-auto-fix-issue`
routing a feature request, or `om-prepare-issue` authoring a required spec). Since
the `om-auto-*` family is autonomous by definition, `om-auto-implement-issue` runs
**autonomous by default**: instead of stopping at the gate it resolves each open
question with a conservative, reversible default, records the assumptions in the
spec, and posts the questions + applied defaults as an issue/PR comment for a human
to override before merge — keeping the PR draft/`needs-qa` when any default is
high-stakes. A `--interactive` flag opts back into the human stop for the cases
where a person wants to make the design calls. Progress beats stalling, as long as
every assumption is surfaced and reversible and nothing merges on assumptions
alone.

A user-facing FR also ends with UI proof: `om-auto-implement-issue` runs
`om-auto-verify-pr-ui` (evidence-only) after implementation, so a real-browser
pass/fail report and screenshots land as a PR comment via `attach-image-evidence`.
It stays evidence-only — screenshots for the reviewer, `needs-qa` kept, never a
self-granted `qa-approved` — and is skipped for non-UI FRs, `--no-ui`, or when no
runnable UI surface exists. A UI-verify that cannot run is noted, not fatal: the PR
is still implemented and reviewed.

## Issue skills split: create vs manage

`om-prepare-issue` conflated two jobs — filing a *new* issue and improving
*existing* ones — so the second job was split out. `om-prepare-issue` keeps its
name and owns the create path (dedupe, spec-linking, codebase analysis, the
step-2b spec PR) and now also applies the SDLC labels (category + inferred priority
+ risk) on creation. A new sibling, `om-auto-manage-issues`, owns existing issues,
single or in bulk: it applies missing SDLC labels and, for a laconic issue (a
one-line body or just a title and a screenshot), analyzes the screenshot with the
terse text, clarifies the wording non-destructively (the reporter's original is
preserved) via the new **update-issue** tracker operation, and posts the agent's
understanding as a comment to confirm. It is idempotent (adds only missing labels,
posts the understanding once) and claim-aware (skips issues another actor is
working), so it is safe to sweep the backlog — default scope is the last ~25 open
issues, worst-described first, narrowable by state/label/author/limit.

## One PR opener, reused: pr-open-reuse + implement-by-continuation

Several skills open or update PRs, and `om-auto-implement-issue` opens a spec-first
PR and then needs to implement it — which naively means running `om-auto-create-pr`,
which opens *its own* PR. That second PR is a collision. Two decisions resolve it:

- **`om-auto-implement-issue` implements by continuation, not by create.** After it
  opens the one spec PR (with a tracking plan), implementation is handed to
  `om-auto-continue-pr` (or `om-auto-continue-pr-loop` for a large, many-step spec —
  the skill chooses per the plan size, which also dictates the plan format it
  writes). The continue skills resume from the plan **on the existing PR** and reuse
  the identical implement/validate/review/label/summary machinery without opening
  anything new. So there is exactly one PR.
- **PR opening + labeling is one reusable procedure**, documented once in
  `om-auto-create-pr/references/pr-open-reuse.md` and pointed at by the create,
  continue, and implement skills: **prefer the `om-open-pr` skill when it is
  installed** (it already implements commit → push → open draft PR → normalize
  labels, so reuse it instead of duplicating), and **fall back to the inline
  `create-pr` + label path when it is not** — `om-open-pr` is an optional
  enhancement that removes duplication without changing behavior, so a repo that
  installs `om-auto-create-pr` alone still works. The invariant across all of them:
  never open a second PR for work that already has one.

`om-auto-manage-issues` also gained a read-only implementation-prep pass: it can run
a root-cause/impact analysis (delegating to `om-root-cause` for bugs when installed)
and post it as an "implementation notes" comment so an existing issue is ready to
fix — autonomously, never interactively, and defaulting off for batches because it
reads code per issue.

## PR-side driver: om-auto-fix-pr

The issue side had a single-command end-to-end driver (`om-auto-fix-issue`); the PR
side did not — getting a PR merge-ready meant running `om-auto-review-pr`,
`om-stabilize-ci`, and `om-auto-verify-pr-ui` by hand and remembering to update the
branch first. `om-auto-fix-pr` is that missing driver: it merges the latest base in
first, then loops review-autofix → CI-stabilize → UI-verify (re-merging base when it
advances) until the PR is approvable, green, and QA-evidenced. It is a pure
orchestrator — it delegates every hard step to the existing skills rather than
duplicating their logic — and it deliberately stops short of merging: it leaves the
PR merge-ready and hands off to `om-approve-merge-pr`/`om-merge-buddy` so the QA gate
stays the single enforcement point. Two behaviors are explicit: non-blocking review
findings (nits/low/out-of-scope) become follow-up issues via
`om-followup-issue-from-pr` instead of blocking or bloating the PR, and fork PRs keep
the carry-forward supersede/credit rules from `om-auto-review-pr`'s fork flow.

## 2026-07-20 — Skill consolidation: four fewer skills, standard step files per skill

Four changes reduced the collection to thirty skills without losing behavior:

- **`om-auto-verify-pr-ui` → `om-auto-qa-pr`**, and it now checks the PR's review state first: on an unreviewed PR it runs `om-auto-review-pr` before the browser UI QA, so a code review always precedes the UI pass. The rename also drops the "verify" framing for the plainer "QA".
- **`om-sync-merged-pr-issues` → `om-close-fixed-issues`** — a plain rename to name the skill after what it does (close the issues a merged PR authoritatively fixes); behavior is unchanged.
- **`om-stabilize-ci` absorbed into `om-auto-fix-pr`.** CI stabilization was only ever invoked from the PR driver, so a standalone skill meant a second thing to install and keep in sync. Its procedure is now `om-auto-fix-pr`'s own step, and a new `--ci-only [--branch <name>]` mode covers the standalone use it previously served — a plain branch or no-PR change driven to green CI.
- **`om-auto-implement-issue` absorbed into `om-auto-fix-issue`.** The router was a thin dispatcher over the bug and feature routes; folding it in makes `om-auto-fix-issue` the single issue-to-PR entry point. It classifies the issue, sends bugs down the fix chain, and takes features through the feature route — claim, spec resolution (author via `om-auto-write-spec` when none exists, implement via `om-auto-implement-spec`), and contract verification — on one PR. `--spec-only` still stops after the spec PR.

Alongside the consolidation, every skill's repeatable procedures now live in per-skill `references/<step>.md` files under standard names (`agentic-setup.md`, `worktree-setup.md`, `claim-pr.md`, `pr-finalize.md`, `review-report.md`, `rules.md`); `SKILL.md` keeps the numbered main algorithm, and `om-auto-create-pr` holds the canonical copy. These standard files are **deliberately duplicated in each skill that uses them** rather than shared through cross-skill file pointers. The decision is standalone installability over DRY: a skill cherry-picked with `npx skills add … --skill <one>` must run without depending on a file that lives inside a sibling skill. The cost is that a standard step file edited in one skill can drift from the others, so the contributor rule (now recorded in AGENTS.md) is: when you change a standard file in one skill, ask whether to sync the others.

## 2026-07-21 — Chain locks are handed off, never dropped and re-acquired

The autofix chain's original contract released the issue lock in `om-open-pr` and let `om-auto-review-pr` "claim the PR fresh." That left a window — observed on a production PR (open-mercato/skills#39) and reproduced deterministically on the skills-evaluation mock repo — where the PR under active review carried **no** lock signal at all: a concurrent actor's three-signal check read "not in progress" and could legitimately start duplicate work, and humans watching the tracker saw no owner and no state. Worse, because the parent skill framed the chained review as an embedded engine run, the descriptive "it will claim fresh" re-claim was skippable in practice — the production round-1 review ran with no claim comment ever posted.

The contract is now transfer-based. `om-open-pr --handoff <next-skill>` claims the PR for the chain (assignee + `in-progress` + hand-off comment) *before* releasing the issue lock; every downstream skill treats an inherited same-user lock as re-entry, posts a take-over comment naming itself **before any work product**, and never releases a lock its run did not open — the chain's driving skill releases exactly once, at the end of its run or on its failure path. The generic contract lives in every skill's `references/claim-pr.md` under "Chained hand-off" (synced across all copies per the standard-file rule); `om-auto-fix-pr`'s pre-existing outer-lock pattern is the same idea and is unchanged.

In the same change, `om-auto-fix-issue`'s bug route gained a UI-verification step: a fix whose diff touches a user-facing surface gets `om-auto-qa-pr` evidence whether or not a spec exists (previously UI QA only ran on the spec-driven routes), skippable with `--no-ui`.

## 2026-07-23 — Atomic spec PRs, autofix opt-in, one label-rationale comment, templated reporting

Four related course-corrections from production use (open-mercato/cezar#621, #624):

- **Atomic spec PRs — implement-by-continuation reversed.** The earlier decision ("One PR opener, reused" above) had `om-auto-implement-spec` grow the implementation on the spec PR's branch and "reframe" the PR (title/body/label rewrite) once code landed. In practice that mixed two review lifecycles in one diff and broke the atomic-PR principle. Now the spec PR is a design deliverable that stays design-only; implementation always ships on its **own PR** carrying `Refs #{specPr}` + `Source doc:`, the continue skills refuse to land implementation on a spec-only branch (they hand off to `om-auto-implement-spec`), and the whole reframe machinery is deleted. "Never a second PR" still holds where it matters: one **implementation** PR per spec, resumed rather than duplicated.
- **Review autofix is opt-in on foreign PRs.** `om-auto-review-pr` pushed fixes to any PR it reviewed — including other people's. Now one flag decides (`AUTOFIX_ELIGIBLE`, set in its step 2): the loop runs only when the PR author is the automation identity or `--autofix` was passed; otherwise the run ends with review + labels + author handoff. The fixing chains (`om-auto-fix-pr`, `om-auto-fix-issue`) pass `--autofix` explicitly; `om-review-prs` sweeps review-only.
- **One label-rationale comment, updated in place.** Per-change one-sentence label comments plus a `·`-concatenated consolidated comment produced duplicate, hard-to-read timelines (and Codex runs dropped the emojis entirely). The contract is now a single marker-idempotent `🏷️ label rationale` comment per skill per PR/issue — one label per line with its emoji and a full-sentence reason — rewritten via the new **update-comment** tracker operation on every label change. `mark-pr-ready` is exercised wherever a run makes a draft PR merge-ready.
- **Reporting is template-based and deliberately un-laconic.** Output quality diverged by runtime (rich on Claude, terse on Codex) because most report shapes were inline prose with "concise" wording. Every skill's user-facing report/comment shapes now live in `references/report-templates.md` (or the template file its steps name, e.g. `om-code-review`'s `output-format.md`), emoji-structured with full-sentence guidance, and every `rules.md` copy carries binding "Label commentary" and "Reporting style" rules. Machine-parsed chain contracts (`om-root-cause` brief, `om-fix`/`om-open-pr` output contracts, chaining reference lines) deliberately stay plain. **Amended on 2026-08-13 below:** completeness remains mandatory, but a human-facing channel may use a bounded projection of a fuller agent artifact.

## 2026-08-13 — Review reports split the agent and PR audiences

The 2026-07-23 decision correctly made templates, complete sentences, and the
reason behind every verdict/finding mandatory, but it used output volume as a
proxy for completeness. PR #80 approved a narrower rule: `om-code-review`
keeps an exhaustive agent/chain artifact, while the PR review body is a bounded
projection with mandatory title/mode, verdict and counts, validation outcome,
every blocker and major with its fix, lower-severity counts, test gaps, and any
compatibility marker. Mandatory safety content may exceed the limit; it is
never omitted. Lower-severity detail renders only while budget remains, with an
exact omitted count pointing to the full run report.

This is a channel contract, not permission for terse improvisation. Templates,
full sentences, concrete rationale, deterministic fallback to the full report,
and machine-parsed chaining/CEZ markers remain binding. To avoid contradictory
installed skills, the implementation updates all 34 `references/rules.md`
copies and affected report-template preambles in one PR; the user explicitly
selected the collection-wide sync during PR #80's review.

## 2026-07-24 — Executor placement is plan-time data; abstract model tiers per executor

The loop skills' executor-dispatch trigger ("many Steps SHOULD dispatch") was a run-time judgment call, re-made on every resume with less context than the planner had. Placement now lives in a new `Exec` column of PLAN.md's Tasks table (`inline` / `dispatch` / `group:<id>`, optional `:cheap|:standard|:capable` tier suffix), filled once at planning time and followed mechanically by the dispatcher — decided with full context, committed, auditable, stable across resumes. Tiers are abstract, never vendor model names (the collection installs into arbitrary harnesses): harnesses with subagent model selection map them best-effort, others ignore them — and since mechanical complete-spec Steps are transcription work, the cheap tier removes the cost reason to keep small independent Steps inline. Grouped Steps still land one commit per Step (bisect-by-Step is untouched), and plans without the column keep today's run-time heuristic exactly. Tiers also work ex post: a problematic executor result gets one rescue attempt on a fresh executor one tier above (bounded — one rescue per Step, never above `capable`) before the safety stops halt the run, so a transient capability shortfall self-heals instead of parking the whole run for the user.

## 2026-07-24 — Engine self-routing: om-auto-create-pr owns plain-vs-loop

The plain-vs-loop decision moved from `om-auto-implement-spec` into `om-auto-create-pr` itself: the engine drafts its execution plan, counts the Steps, and hands off to `om-auto-create-pr-loop` when `--loop` was passed or the count exceeds the new `engine.loopStepThreshold` config key (default 20, previously hard-coded). A bare brief now escalates exactly like a spec run, and the orchestrators only forward `--loop` and pick create-vs-continue — on resume the run's artifact format (`Tracking plan:` file vs `Tracking run folder:`) selects the continue engine, never a re-applied count, since the plan format is fixed at creation. The canonical rule moved to `om-auto-create-pr/references/engine-selection.md`, owned by the skill that executes it.

## 2026-07-24 — Review granularity is a config decision (engine.stepReview)

The loop engines code-reviewed once, at the end of the run — so on a long run an early defect survives until the final review while later Steps build on it, and unwinding it then costs more than catching it near the Step that introduced it. `engine.stepReview` makes the detection latency a team decision: `final` (default — exactly today's behavior and cost), `checkpoint` (review the diff at every checkpoint pass, detection within ~5 Steps), `per-step` (review each Step's commit as it lands, for high-risk work). Mid-run reviews are scoped diffs judged against the `om-code-review` checklist without its full validation gate (scoped validation already ran; the full gate stays at checkpoints and the final gate); blocker/major findings are fixed immediately as `X.Y-review-fix` Steps in a bounded 2-round loop, minors defer. The authoritative end-of-run review pass is unchanged in every mode — step review is an internal gate that posts nothing to the tracker, so the PR review surface stays single-sourced.

## 2026-07-25 — om-brainstorm: a pre-artifact entry point that ends in a routing decision

Every entry point into the collection consumed an artifact — a brief, an issue, a spec, or a PR — so the divergent phase that produces the brief (question the problem, weigh alternatives, decide whether to build at all) happened outside the pipeline, and orchestrators had no conversation-shaped run to offer. `om-brainstorm` is that phase as a skill: interactive-only per the naming contract (no `auto` prefix, no autonomous mode — an unattended invocation stops and reports), read-only on the repository except one user-confirmed handoff brief under `${SPECS_DIR}/briefs/`. Its machinery is the generalized core of the removed `om-app-spec-writing` (challenger subagent, HARD-GATE, ask-the-user-only-what-has-no-other-source), inverted from batched gate questions to open questions one at a time. The conclusion is a machine-parsed routing contract — `Next: none` | `Next: om-<skill> <args>` plus `Brief: <path>` — so the human phase ends in exactly one place and the autonomous pipeline takes over from there. Base ramps route only to collection skills; repo-specific ramps (e.g. an app-spec authoring skill) belong in the repo-local `.ai/skills/om-brainstorm` extension, which may add ramps but never remove the confirmation gate or widen the write surface. The tracker check is deliberately optional and read-only (search-issues / search-prs / get-issue, never auto-running setup): a brainstorm must run in a repo with no pipeline configured at all.

## 2026-07-28 — om-pr-autopilot: a dispatcher above the engines, not a wider engine

Every execution step for an open PR already existed — `om-auto-continue-pr` finishes a planned implementation, `om-auto-fix-pr` drives base merge plus review plus CI plus UI QA, `om-auto-qa-pr` captures evidence, `om-approve-merge-pr` merges — but choosing between them required the operator to already know what state the PR was in, which is the one thing they usually do not. `om-pr-autopilot` makes that routing decision explicit and reviewable: ten read-only signals produce a `PR State Report`, an ordered state matrix maps the report onto a chain, and the chain runs with a re-diagnosis between steps.

The obvious alternative — fold the diagnosis into `om-auto-fix-pr`, since it already contains most of the chain — was rejected. It would give one engine two jobs (decide and execute), and the rows the dispatcher skips are not `om-auto-fix-pr`'s to skip: the plan-continuation rows belong to a different engine entirely, and the merge row is deliberately outside every engine. Keeping the router thin is what lets the overlap be resolved by *skipping matrix rows after re-diagnosis* rather than by an engine detecting its own redundancy from the inside. The dispatcher therefore re-implements nothing: it diagnoses, sequences, and reports.

Two consequences worth recording, because both look like defects until the reasoning is visible. First, the fork split is on `PUSHABLE` (same repo, or your own fork) rather than on `isCrossRepository`, since contributors commonly work from their own fork where push access does exist; routing those into the carry-forward flow would abandon the branch and open a duplicate PR crediting its own author. `PUSHABLE` governs the *mechanism* only — *authorship* independently governs permission, so a colleague's PR on a same-repo branch is pushable and still limited to review plus handoff. Second, `om-merge-buddy` is not a companion of this skill: it is a read-only scan of the whole open queue, not a step that drives one PR, so it appears in no matrix row and its absence never stops a run.

**Naming carve-out.** The skill is autonomous by default yet carries no `om-auto-` prefix, which `README.md` states as a convention. The prefix marks skills that take a *brief* and run end-to-end unsupervised; this one takes a PR number and dispatches, and naming it `om-auto-pr-autopilot` would stutter while `om-auto-pilot` would misdescribe it. The convention was already loose in exactly this direction (`om-review-prs` and `om-close-fixed-issues` are autonomous without the prefix), so the carve-out is recorded here rather than re-litigated per PR — and recorded *before* release, since `BACKWARD_COMPATIBILITY.md` §1 protects skill names and a later rename would require a deprecated alias kept for a release cycle.

## 2026-08-01 — A retro skill reads the pipeline's own history, and ships the first executable

`om-pipeline-retro` classifies finished runs rather than open ones, so the collection can measure what its own second passes cost instead of arguing about it. Read-only by construction: it never claims, mutates, or files anything, and hands a cause to `om-prepare-issue` only when the user asks.

Two choices worth recording. The deterministic classifier ships as a shell script under `references/` rather than under a per-skill `scripts/` directory, because `scripts/lint.sh` resolves every `references/…` pointer and would catch a broken one in CI, where a `scripts/` path is unchecked; it is the collection's first shipped executable, and the skill body carries an inline fallback so a harness that cannot spawn a shell still reaches the same classes. Run counting keys on the claim boilerplate's opening comments ("started by", "taking over") rather than on marker density, because a single run posts several marker comments and time-clustering alone reported ordinary runs as rework.

## 2026-08-25 — Linear and Atlassian ship as split tracker providers

The provider seam now has its first non-GitHub implementations: `linear.md` uses the community-maintained `schpet/linear-cli` for Linear issues, and `jira.md` uses Atlassian's official `acli` for Jira Cloud work items. Neither CLI owns the repository's pull requests, reviews, merge state, or CI runs, so both are deliberately split providers rather than incomplete stand-alone trackers. Setup installs `github.md` beside the selected issue descriptor and keeps the selected provider in the config; repository and PR operations delegate to that companion.

Three boundaries keep the split predictable. Issue identifiers remain native (`ENG-123`) and are cross-linked visibly rather than pretending GitHub close keywords will transition them. Claims use the issue tracker's assignee/label/comment signals, while PR claims use GitHub identity and labels. Finally, provider-specific label behavior stays honest: Linear guards only labels already defined in its workspace/team, Jira's ordinary Labels field is free-form, and the GitHub companion owns the provisioned PR taxonomy. This resolves the earlier deferred item for popular contributed descriptors without changing the tracker operation contract or config schema.

## 2026-09-02 — om-synthetic-users believes only what repeats, and never a stated preference

The first version of the skill built three personas, interviewed them once, and reported what they said. The published work on synthetic respondents — silicon sampling (Argyle et al. 2022), interview-grounded agents (Park et al. 2024), the diversity loss of aligned models (Mohammadi 2024), silicon-crowd ensembles (Schoenegger et al. 2024), and the practitioner reports of a commercial synthetic-users platform that publishes its methods — agrees on the failure modes: a single run is noise, a panel from one context converges on one voice, stated preferences are compliments, and a plausible individual persona says nothing about the distribution. The skill now samples a fresh panel per run in separate subagent contexts, runs at least twice, reports only what survived every run with its spread as the error bar, asks only about the past and then simulates the decision under pressure, records the fast reaction before the considered one, and — when real interview notes exist — runs the same script on the panel and treats the deviation as the finding and the calibration loop. Three things the same sources do that this skill will not: predict survey numbers (the sources themselves document that different populations produce identical marginals), generate personality profiles without a source, and read a parity number as permission to skip real people. The `[SYNTHETIC]` label, the no-numbers rule, and the real-user check on every finding stand.

## 2026-09-02 — The QA gate binds to a commit, a risk level, and a state matrix

Four gaps between what `SDLC.md` promised and what the skills enforced, closed in the skills rather than the prose. `qa-approved` was a label with no relation to what QA tested, so a push after sign-off merged on stale evidence; the fix is a `QA head: <sha>` line in the granting comment, read back at merge — a new label or a dismiss-on-push automation was rejected because both add state and neither tells the merger what was tested. The self-QA exception was written three different ways (the process said automation never applies `qa-approved`, the decisions log said never self-granted, the skill had a flag that did); the resolution keeps the flag, because a green browser run with screenshots is honest evidence on a low-risk change, and forbids it on `risk-high`, because on auth and money a second person is the point. QA meant "exercise the flow", which passes a screen with no empty or error state; the state matrix and contract conformance move from `om-ux-review-pr`'s advisory findings into `om-auto-qa-pr`'s pass/fail, leaving the design review advisory for the parts that are opinion. And `risk-high` "strengthened the case" for scrutiny without triggering anything; it now blocks review without integration evidence for the area, with a maintainer's waiver as the escape hatch. The 2026-07-23 decision's phrase "never a self-granted `qa-approved`" is superseded by this entry for `risk-low` and `risk-medium` changes and stands for `risk-high`.

## 2026-09-02 — om-backlog: a tree on top of om-prepare-issue, never a second issue writer

Between a brief and Intake somebody typed epics and stories into the tracker by hand, and the dedupe, the labels, and the rationale comment that `om-prepare-issue` guarantees for one issue were skipped for thirty. `om-backlog` drafts the tree and files it through `om-prepare-issue` one issue at a time, adding only what a tree needs — ids in titles, `Epic:` and `Story:` lines, acceptance criteria, an epic checklist — through **update-issue**. A second creation path was rejected outright (it would fork the label and dedupe logic), and so was any tracker-specific hierarchy object: an epic is an issue with a checklist, which every descriptor can express. Two more choices. **Readiness gates the backlog, not just the ticket**: a brief that rests on synthetic or assumed problems produces only the research backlog, because thirty well-formed stories about an unverified problem are the most expensive form of slop. **Ids are stable and live in titles**, because a tracker's own numbering says nothing about structure and a local file can be lost; the title is the one field every tracker keeps and every human reads.

## 2026-09-09 — Separate discovery prototypes from detailed design

The discovery stage needs a flow that people can click before the brief refresh
and backlog. The unreleased `om-ux-style` name becomes `om-mockup-prototype`, and
its output is a neutral low-fi prototype with source context, visible assumptions
and browser checks. It does not author a design contract or tokens. Each refresh
writes a new revision so previous decisions and manual changes remain available.

Detailed design belongs to the specification stage on the repository's design
system. PR #106 will provide that stage under `om-ux-design`; #107 introduces no
invocation of that unshipped skill. A prototype approval chooses a flow; it does
not validate demand or satisfy the Definition of Ready. The old branch-local
name never reached a release, so no alias or migration is needed.

## 2026-09-02 — Product decisions are a protected contract; drift is superseded, never silent

Everything settled before Intake — non-goals, business rules, decisions — used to live wherever the conversation happened, so a new contributor or a new agent shipped a PR against it and nobody noticed until the retro. The code already had a mechanism for exactly this failure: `BACKWARD_COMPATIBILITY.md` lists protected surfaces with a required path, and `om-code-review` blocks a change that crosses one without that path. The same mechanism now applies to the brief's three tables, on the same terms: a contradiction without a superseding entry in the same diff is a blocker that quotes the id, and the accepted fix is an explicit, owner-approved supersede — never deleting the code quietly, never editing the old row. The alternative of enforcing decisions blindly was rejected together with the alternative of not enforcing them: entries carry a review-by date, a touched entry past it is a minor "due for review", and which entries block more than they protect is left to `om-pipeline-retro` as a follow-up. A `decisions-pending` label was rejected for the reason recorded under #64 — new cleared-state with schema blast radius — so the surfacing is done in the artifacts people already read: the implementation-notes comment, the spec's *Decisions in play*, and the PR body's *Decisions touched*.

## 2026-09-02 — om-synthetic-users: a hypothesis generator with a label it cannot take off

Persona walkthroughs are the cheapest way to find what a flow forgets, and the easiest way to manufacture validation: a language model playing a user agrees with whoever wrote the brief. The skill exists because the first use is worth having and the second is a real failure mode. Three choices follow from that. **Everything it emits is `[SYNTHETIC]`** on its own line and the report is forbidden the words "validated", "confirmed", and "users want"; a finding without the real-user check that would settle it is dropped by the quality gate, so the deliverable is an interview plan as much as a list of barriers. **Three stances instead of one behaviour**, defaulting from the brief's mode: on an existing product the persona reports friction on real screens; for a client whose users are unreachable every answer is "to confirm"; for the team's own idea the persona is an adversary and a walkthrough that agrees is discarded, because in that mode agreement carries no information. **No demographics** — a persona is a role in a situation with goals, constraints, vocabulary, objections, and refusals, each line tagged with its source — because a name and an age are the first thing an invented persona acquires and the last thing anyone checks. The skill writes only under the research directory; the brief and the spec pull its output in through their own steps, so a synthetic finding can never land in a requirement without a human choosing it.

## 2026-09-02 — om-discover: product context is a file, and evidence is tagged before anything is built

`om-brainstorm` decides about one idea and reads the repository for context; nothing in the collection established the product-level context — who the users are, what hurts, what the product is and is not, which rules and decisions bind the work — so every brainstorm, spec, and ticket re-derived it, and an autonomous run could invent it. `om-discover` writes that context once, as `product-brief.md`, and the three entry skills read it when it exists.

Three choices worth recording. **One skill with three modes** (existing product, client idea, own idea) rather than three skills: the brief's structure is one, so every consumer reads the same file; only the question ladder, the mandatory sections, and who signs the Definition of Ready differ, and a repo-local override can add a ladder without touching the contract. **Evidence tiers for discovery** rather than reusing `om-ux-shape`'s: those tiers rank sources a reviewer can cite (a design contract, a standard, a heuristic); before Intake the sources are interviews, data extracts, documents, benchmarks, and the team's own beliefs, and the two that must never count as evidence — synthetic walkthroughs and assumptions — needed their own tags so the coverage line can say how much of a brief is fiction. **The collection plan as a first-class outcome**: a section with no material is handed back as who-to-ask, what-to-ask, and a capture template instead of being written, because before Intake there is no repository to check a claim against and a plausible paragraph is the failure this skill exists to prevent. Frontier-style question rounds (the whole frontier at once, each with a recommended answer and the tier it would carry) were adopted for speed over `om-brainstorm`'s one-at-a-time discipline; in `own` mode every recommendation carries a counter-argument, because rounds with recommendations anchor.

## 2026-09-02 — Definition of Ready is a gate at Intake, in two tiers

The lifecycle started at a ticket with "enough detail to act on", which nothing checked, so an autonomous feature run could spec and implement around a ticket that never said who has the problem or what outcome is expected — the assumptions comment (#64) surfaces such defaults at merge, but by then the code exists. The generated `SDLC.md` now carries a Definition of Ready, and two skills enforce it: `om-auto-manage-issues` reports `READY_STATUS`, and `om-auto-fix-issue`'s feature route stops with `NOT_READY`.

The list is split in two tiers on purpose. *Ticket-level* items (problem, user or role, expected outcome and its check, out of scope, blocking questions, confirmed assumptions) are the ones a spec cannot supply without inventing them, so a gap there is a clean stop that names the gap on the ticket. *Spec-level* items (acceptance criteria, business rules, paths, data and permissions, dependencies, prototype link) are exactly what `om-auto-write-spec` produces, so a gap there authors the spec as before. A single flat checklist was rejected: it would either stop every feature that lacks a spec (undoing the autonomous feature route) or let a guessed problem statement through (undoing the gate). A new label (`needs-definition`) was rejected for the same reason as in #64 — a cleared-state that blocks other automation; the idempotent not-ready comment carries the same information with no schema change. The Discovery row (#59) and the before-intake / after-merge paragraphs landed in the same change so the document's scope matches what the collection does.

## 2026-09-03 — Discovery questions are written for the person answering

The first team session produced rounds nobody in the room could answer: "the primary metric: baseline, threshold, date, own mode requires one", "who signs the own-mode Definition of Ready", tier names and ids in every line. The questions were correct and useless: the skill was talking to itself in front of the user. `om-discover` now has one voice for the interviewer and the skeptic (`references/voice.md`): the user's language, no skill vocabulary, one concrete thing per question (a number, a name, a choice), an example of a good answer, the reason the question is asked pointing at the material, and what happens on "we don't know". The skeptic keeps CRITICAL / WARNING internally, because routing needs it, and returns each finding as a plain question with the sentence and the file. A separate "friendly mode" flag was rejected: there is no situation in which a question the user cannot understand is the right output.

## 2026-09-03 — Discovery hands off to the next step instead of listing commands

A first test with the team showed the seam between the pre-Intake skills: after `om-discover` wrote the brief, the user had to know that the panel comes next, that its result only enters the brief through `--refresh`, and that the backlog refuses until the Definition of Ready is met. Run one by one, the skills made no sense to someone who had not written them. `om-discover` now ends with a hand-off: one yes/no at a time, the synthetic panel optional, the backlog only when the brief is ready, one more decision round when it is not. Each step still runs the named skill verbatim with its own confirmation stop, so nothing became autonomous. A separate orchestrator skill was rejected: it would duplicate the readiness logic that already lives in `om-backlog` and the refresh logic in `om-discover`, and it would be one more name to learn. In the same change, housekeeping questions (where the brief lands, who owns it, a missing founder's name) left the eight-question round: the first run in a repository without a config spent a round seat proposing a path from a neighbouring folder, and another asking the person running the session who owns the brief.

## 2026-09-07 — Backlog ids identify a source's items; routing describes work still to run

PR #107's review found that title-only backlog ids collide when two specs start at `E01`. Issues now carry an explicit source path and full item id, and updates require both. New numbers follow used numbers while existing mappings survive insertion, reordering, and moves; the local record retains every source. A global renumbering was rejected because it would break references to issues already filed. Legacy mappings instead pass through the existing adoption confirmation.

The same review found three hand-off ambiguities and a missing read field. `om-discover` keeps executing accepted follow-ups, but its `Next:` line returns to the collection's existing meaning: a chosen action still to execute, never one completed or declined. `om-mockup-prototype --refresh` preserves earlier prototype revisions and their decisions. For screen walks, the main agent operates the browser and feeds observations to isolated persona subagents; expanding the personas' tool access was unnecessary. `om-approve-merge-pr` explicitly fetches the SHA it compares and the commit history it reports on a mismatch.

Only the affected skills' specific instructions and templates change; shared reference boilerplate and unrelated skills keep their existing behavior. Companion references and docs for each corrected workflow are updated together.

## 2026-09-07 — The product layer is a second setup, and the Definition of Ready belongs to it

Every skill's step 0 names one setup authority, and the first version of the pre-intake work put its process text — the Discovery stage, the Definition of Ready, protected product decisions — unconditionally into the SDLC template, with three "add by hand" migration notes for repositories that already had an `SDLC.md`. Two things were wrong with that. The generated document now assumed roles the Roles list did not declare (a decision owner, a designer behind `.uxproof/`, a release manager, a second reviewer), so a solo developer got a process that named people they did not have. And a team that wants the delivery pipeline only — ticket to merged PR — was gated by a readiness check it never asked for, because the intake skills fell back to the collection's own two-tier list when the section was absent.

The layer is now opt-in through one skill, `om-setup-discovery-pipeline`, modeled on `om-ux-setup`: one config key (`discovery.enabled`, with role flags), the same template with the product blocks under `IF discovery`, and the blocks inserted into an existing `SDLC.md` between markers so a re-run is idempotent and a later template change is a `--refresh`, not a hand merge. `om-setup-agent-pipeline` does not ask about the layer at all, so the delivery setup stays what it was. The readiness fallback is gone with it: a repository whose `SDLC.md` has no Definition of Ready gets no readiness check, in all three intake skills. Two alternatives were rejected. Asking about product roles inside `om-setup-agent-pipeline` would have put product questions in front of every team, including the ones that only want the pipeline. Making the product skills require the layer (auto-running the setup the way delivery skills do) would have contradicted the 2026-09-02 decision that a discovery session must run in a repository with no pipeline at all; instead, the product skills mention the setup once in their reports, and only `om-setup-discovery-pipeline` pulls in the delivery setup when it is missing.

Roles were settled at the same time, against the roles teams know from the market. Product owner is the one role the layer always has (the maintainer plays it when nobody else does); Domain expert and Designer are flags. Tech lead is not a new role: the Reviewer line says it is the second person on `risk-high` and the spec sign-off. Release manager is the Maintainer unless a team names one. Security is not a role or a gate: the `risk-high` evidence table and the second review are what a security review would give a small team, and a team with a security engineer declares them as that second person. A delivery manager is absent on purpose — the process is a flow with gates, not sprints, and plans no capacity.
## 2026-09-07 — Discovery recommends decisions only when their premises are known

A session using `om-discover` grouped factual corrections, terminology, acceptance policy, and review responsibilities into yes/no questions with a preferred answer and one blanket confirmation. The wording was readable, but the required recommendation on every question encouraged the agent to fill missing context and anchor the answer. The rule now follows the information needed: verify accessible facts, ask neutrally about experience, and offer alternatives with consequences for decisions. Recommendations remain useful when their premises are known, so they are optional and conditional, with a meaningful trade-off in every mode. A dependency is asked first, and approval of a policy records that choice without upgrading its unsupported premises into evidence.

The entrypoint, interviewer and skeptic instructions, evidence gate, and skill card use the same distinction. Batch confirmation still works for explicit independent choices with their consequences shown; it does not resolve missing facts or dependent questions. This changes interview behavior only; opting repositories into the Definition of Ready is a separate process decision.

## 2026-09-10: Discovery follows the current decision

The review of `om-discover` and an existing product brief found that required recommendations were leading research answers, rounds were chosen to fill sections, and repeated decisions made the brief difficult to use. This revises the question format and handoff described in the discovery entries of 2026-09-02 and 2026-09-03.

Default rounds contain two or three independent questions about uncertainties that can change the decision. Experience and evidence questions have no suggested answer; recommendations belong to choices with explainable alternatives. Quick mode has one substantive round, while a full session allows three including skeptic questions unless the user asks for more. A new short Decision summary points to the existing sections and canonical rule rows. Optional gaps become research tasks only when they matter to the current decision or the user requests that research.

Source tags remain provenance markers. Observations, decisions and hypotheses are distinguished in the wording and table context: agreeing to a proposal does not confirm its factual premise. The Coverage output shape and legacy tagged-line counting scope stay unchanged. Since that scope excludes Hypotheses to test, its synthetic count remains zero in a conforming brief and a separate header note makes the excluded hypotheses visible. Readiness checks inspect the relevant claims and sources rather than the total.

Existing headings, argument names, ids and table fields remain. Missing ownership, source and change-control columns are appended; older briefs remain readable. The skeptic corrects source errors directly and returns consequential unresolved choices to the user. Handoffs follow the decision's needs; a synthetic panel requires a concrete flow and is optional. Local confirmed choices and direct personal accounts may be captured as sources, with their origin and limits preserved. Shared reporting conventions across the collection are unchanged.

## 2026-09-11: Use design thinking inside the discovery conversation

The user approved four additions: start from a real situation, distinguish interpretation from observation, frame the need without prescribing a feature, and connect alternatives and prototypes to the decision. These fit inside the existing rounds and brief sections. Settled choices remain binding; no additional workshop or artifact is required.

The adaptation draws on [IDEO's process](https://designthinking.ideo.com/process), [IDEO.org's insight statements](https://www.designkit.org/methods/create-insight-statements.html) and [How Might We](https://www.designkit.org/methods/how-might-we.html). They inform the instructions; reading these external pages is not a runtime prerequisite. The existing evidence rules and experiment checks remain in force.

## 2026-09-12: Correct discovery questions, reporting and handoffs

The user approved the whole-skill audit's fixes. Interview-note fields now capture the actual task, actions, outcomes and alternatives without presuming a problem or failure. Discovery reports summarize the decision, evidence, consequential unknown and next action; their paragraphs can be combined. This scoped reporting rule lives under `om-discover specifics` and replaces its generic expansion requirement. The authoring and review instructions point to this scoped exception. Other skills' reporting conventions are outside this change; same-named reference files were compared before editing.

`Next:` retains its parser shape and now names only an authorized action that has not started and is ready to run. Offers and completed actions stay in prose. Panel handoffs select the subject independently of the stance: a running-product check uses `--app`, while a written-flow review is explicitly narrative. Refresh collects tracker decisions before drafting and repeats the checks when reviewed content changes. Existing brief headings, fields, ids, source tags and Coverage counting are preserved.

## Deferred

- A bespoke `npx open-mercato-skills` installer CLI. skills.sh covers installation in v1.
- Skills beyond the PR pipeline that are product-specific upstream (module scaffolding, design-system review). Reviewing design files (a design tool's own documents) against the contract stays out for the same reason; the accepted prototype linked from a spec's UI/UX section (`Prototype:`) is the artifact `om-ux-review-pr` compares an implementation with, and it is a file in the repository that any browser provider can open. Two former members of this list were later generalized and extracted: `om-spec-writing` (upstream architecture laws replaced by the repo's own agent-instruction rules; specs live in the repo's design-doc area) and `om-integration-tests` (the upstream ephemeral-environment machinery was first stripped, then re-introduced in agnostic form as the standalone `om-prepare-test-env` skill — see Test environment above; a repo-local `.ai/skills/om-integration-tests` override remains the place for environment specifics). A third pair was later migrated and generalized: `om-prepare-test-env` (new, no upstream counterpart) and `om-auto-verify-pr-ui` (migrated from upstream, made stack-agnostic and tracker-optional).
- Automated sync from the upstream monorepo. Curation is manual.

## 2026-09-04 — Decision-oriented output across the collection

PR bodies, issue descriptions, and reports had become difficult to use for a
maintainer deciding whether a change belongs in the codebase. Mandatory empty
sections, repeated summaries, and instructions to expand every report caused
that noise. This supersedes the July requirement to fill and expand every human
output template; the August complete-agent/shorter-human review contract remains.

The PR or issue body now owns the explanation: what changes for whom, why, where
it reaches, and any consequential decision or commitment. Reviews distinguish
product direction from verified defects and cite evidence. Comments report new
findings, state changes, or handoffs; they link existing detail. Simple changes
get short prose, and cross-system changes may use a small Mermaid diagram. No
extra intake document or publishing layer is introduced.

All thirty-seven skills receive the shared writing rules in their own copies;
role-specific templates, their workflow callers, and the authoring/review
standards are updated together. Length guidance is a target, never a reason to
drop actionable findings, evidence limits, or recovery instructions. Tracker
markers, full label rationales, chaining fields, execution plans, review
artifacts, and QA/merge gates retain their contracts. The user's collection-wide
rewrite request authorizes this shared-file sync.

## 2026-09-14: Detailed design reuses the product's components

`om-ux-design` implements the detailed-design stage agreed in #107. The source
from unreleased #106 is imported under this name; the released discovery skill
`om-mockup-prototype` remains unchanged and receives no alias or redirected calls.
Detailed design starts from a specification or selected backlog scope and reads
the brief's protected rules. It prefers existing prototype runtimes and real
components. Portable HTML remains available for repositories without a suitable
runtime or when requested. A broken runtime is diagnosed rather than replaced.

The portable token adapter reads `.uxproof/tokens.json` before `designTokens`,
then the conventional snapshot and bundled default. This is the precedence
explicitly agreed in the #107 plan; it supersedes the unreleased import's
configured-snapshot-first order. The current flat contract supports theme/source
metadata, so the old spec's missing-theme rationale no longer applies. Invalid
selected input is an error. Defaults are proposals and never establish fidelity.

Design verification, human acceptance and publication are separate. A pending
proposal has a normal design link; the spec's authoritative `Prototype:` names
an owner-accepted concrete version. Revisions preserve source, review identity,
origin-dependent browser feedback and deletion operations. Existing accepted
designs are reused by spec-authoring rather than replaced with parallel mockups.
The old upstream #5832 release prerequisite remains open; this local update does
not remove it or authorize remote publication.

## 2026-09-15: Verify the detailed-design import against its pinned source

[@matgren accepted](https://github.com/open-mercato/skills/pull/106#issuecomment-5678863467) the [replacement proposed for #106](https://github.com/open-mercato/skills/pull/106#issuecomment-5667076965)
to the original #5832 merge-order gate. After the split in #107 and the detailed
workflow changes, the collection is the source going forward. The gate records
upstream `9ea83205be7447867c042bbcfd3caaa9b4cadfb5`, the complete file mapping,
intentional differences, retained verification evidence and fresh review.
The amended condition lives in the #91 specification's Rollout section and the
#106 description; `.ai/runs/2026-09-15-ux-design-import-verification.md` contains the comparison.

The original gate owner, @pkarw, must confirm the revised condition and re-review
the current head before `blocked` is removed. This records the agreed coordination
change without treating source provenance, green tests, or @matgren's acceptance
as a substitute for that review. Upstream #5832 can proceed independently once
this revised condition is confirmed.

## 2026-09-22 — GitLab ships as a stand-alone tracker provider

`gitlab.md` is the first shipped descriptor for a code host other than GitHub. Unlike Linear and Jira it is not a split provider: GitLab owns issues, merge requests, reviews, pipelines, and labels, so the descriptor implements every operation itself and setup installs no companion. The tracker operation contract, operation names, config schema, and chaining-line shapes are unchanged — no skill had to learn GitLab.

Four choices keep it that way. **Serialize into the shapes skills already parse:** `get-pr` maps a merge request onto the GitHub-shaped field set (`OPEN`/`CLOSED`/`MERGED`, `mergeStateStatus`, `reviewDecision`, `closingIssuesReferences`, per-file additions), so consumers never branch on the tracker; the `PR: #<iid>` chaining line keeps its shape even though GitLab writes MRs as `!<iid>`. **REST through `glab api`, not convenience verbs:** every call is a v4 REST path and every mutation touches only the fields it changes (`add_labels`, `remove_labels`, `assignee_ids`), the same narrowest-surface rule `github.md` learned from the Projects (classic) failure; `auth-check` probes the `glab api` flags rather than pinning a version. **Honest verdicts:** approval is GitLab's native approval, but "request changes" has no REST verdict on every tier, so each verdict is also a note opening with a hidden `<!-- review: … -->` marker, and `reviewDecision` combines native approvals, GitLab's reviewer "requested changes" state, and the `changes-requested` pipeline label. **Conservative CI:** GitLab has no per-branch required-check list, so `get-required-checks` reports the contract's "unreadable" case and every head-pipeline job counts, with `allow_failure` failures reported `NEUTRAL` because GitLab itself does not block on them. Issues and MRs are separate number spaces, so comment ids are parent-qualified handles (`merge_requests/<iid>/<noteId>`).

The descriptor's shell and jq are executed in CI against a stubbed `glab` (`scripts/test-tracker-providers.mjs`), since no live GitLab instance is part of the gate. Left for later: Linear and Jira still require the GitHub companion; letting a split provider name `gitlab.md` as its code host is a separate change to setup and both split descriptors.

## 2026-10-08 — Forgejo ships as a stand-alone tracker provider

`forgejo.md` is the second stand-alone provider for a non-GitHub code host. Forgejo owns issues, pull requests, reviews, commit statuses, Actions runs, and labels, so setup installs no companion. The rule was to do what `gitlab.md` does unless the Forgejo API forbids it. The contract, operation names, config schema, and chaining lines are unchanged. Spec: `.ai/specs/2026-10-08-forgejo-tracker-provider.md` (#133).

Deviations from the GitLab shape, each forced by the API:

- **Client.** It uses `curl` + `jq` behind one `fj_http` call site, not a CLI, because no Forgejo CLI has a raw-API mode like `glab api`. The helpers take over what `glab` did:
  - pagination through `Link` / `X-HasMore`;
  - "a failed read is never empty", including a 204 or an empty body;
  - host and repo from `origin`.

  The token is chosen per contacted host (`FORGEJO_TOKEN_<HOST>`, then `FORGEJO_TOKEN`) and reaches curl on stdin, never on argv.
- **Merge state.** Forgejo's `mergeable` is a boolean that also reads `false` while the conflict check runs. **get-pr** re-reads it once, then derives `BLOCKED` / `CLEAN` / `UNKNOWN` from `GET /branches/{base}`, which needs no admin rights, plus the combined status. `reviewDecision` counts only official, fresh, undismissed reviews against `required_approvals`, with a floor of 1.
- **Close links.** There is no closes-issues API, so `closingIssuesReferences` is parsed from Forgejo's own keywords in the title and body, skipping code spans. `#N` searches read the issue timeline instead of the search indexer.
- **CI.** Checks come from commit statuses, so any CI works, Woodpecker included. Run operations use Actions by head SHA, because PR runs are recorded against `#N`, not the branch. They report `RUNS_UNAVAILABLE` instead of an empty list when the CI is external.
- **Rerun.** The API cannot re-run a job. A dispatched workflow reports under a different status context (`… (workflow_dispatch)` vs `… (pull_request)`), so it cannot turn the PR's check green. **rerun-failed** therefore defaults to `report`: it prints `RERUN_UNAVAILABLE <link>` and exits 3, and `om-auto-fix-pr` records that as an unconfirmed flake. A committed one-line switch selects `dispatch` for unattended orchestrators. An empty-commit mode was rejected: it moves the head past the verified SHA, can dismiss approvals, and fails on fork PRs.
- **Shared number space.** Issues and PRs share numbers and comment ids are global, so GitLab's parent-qualified handles are not needed. **get-issue** reports `isPullRequest` instead.

Four additive skill edits came with it:
- setup and `om-prepare-test-env` read `.forgejo/workflows/` for the `forgejo` tracker;
- `om-followup-issue-from-pr` accepts Forgejo links;
- `om-auto-fix-pr` handles `RERUN_UNAVAILABLE`.

GitHub and GitLab paths are unchanged. The descriptor's shell and jq run in CI against a stubbed `fj_http`. Live verification (a public Codeberg sandbox, plus version checks on a self-hosted Forgejo 16.0.3) is recorded in the run record. Gitea is out of scope.

## 2026-09-17: Add `om-qa-buddy`, a human-in-the-loop manual QA companion

A contributor's own 10-skill manual QA pipeline, battle-tested in an external
deployment, is consolidated here into one generalized skill rather than ported
skill-for-skill: context gathering, plain-language translation, and regression
lookup collapse into one step; the app-specific local environment setup
(exact build/run commands, tenant/org UI selection) is dropped in favor of the
existing stack-agnostic `om-prepare-test-env`; and the standalone archival
housekeeping skill is left out as unrelated to a single QA session.

Unlike `om-auto-qa-pr`'s automated pipeline sign-off, this skill never
comments, labels, or claims a tracker item — every deliverable (test plan,
bug files, verdict) is handed to the user to read or paste. It also
reproduces the source pipeline's most valuable, and hardest to port, piece:
an interactive runbook published *before* execution starts so a human tester
can work through it in parallel, then updated in place with AI verdicts and
bug evidence at the end, with the tester's own per-case verdicts surviving
the update via a stable element id and storage key. The source design published
this exclusively through a Claude-specific hosted-artifact tool, which this
collection's Codex-compatible skills cannot depend on; the generalized version
writes a self-contained local HTML file (inline CSS/JS, no external requests)
that works from any agent, and additionally publishes to a hosted link only
when the running environment offers that capability.

Finally, the skill grows a small local QA knowledge base
(`<paths.qa>/knowledge-base/`: a module-history log and a risk-hotspots list)
that later sessions read before planning — the one genuinely new,
cross-session capability the source pipeline had that no existing skill in
this collection covers.

## 2026-10-29 — om-help: "no catalog" becomes "no memory", beside SDLC.md's lifecycle

`om-help` routed from three weakly-connected sources — an `AGENTS.md` Task
Router that names files and rules rather than skills, an optional `help.data`
hook nothing in the collection ever writes to, and the installed skills'
own frontmatter — while `SDLC.md`'s Ticket lifecycle table, generated for
every pipeline-configured repo and naming a driving skill for each stage, was
never read at all. The table covers roughly half the collection and mixes
entry points with chain-only steps (`om-fix`, `om-open-pr`) in the same
"Driven by" cell, so reading it naively would recommend skills a user can
never run directly. `om-help` now reads it as its primary routing source,
filtered through a new `references/flow-map.md` that holds exactly what
`SDLC.md` cannot: which named skills are chain-only, the deciding criterion
between near-duplicate skills it never distinguishes, and the skills that sit
outside the ticket lifecycle entirely (setup, harness/meta, reporting
windows, knowledge).

Two alternatives were rejected. **SDLC-only** routing — reading the lifecycle
table and nothing else — would leave roughly half the collection unroutable,
including every setup, harness, and reporting-window skill, and would
recommend chain-only skills with no filter. **Descriptions-only** routing —
dropping repository data entirely and matching purely on installed
frontmatter — would lose the deciding criteria between skills whose
descriptions overlap by design (`om-auto-fix-pr` vs. `om-pr-autopilot` vs.
`om-approve-merge-pr`; the QA family) and would lose this skill's one real
drift-detection power: noticing when a repository's own docs describe a route
differently from what is actually installed.

The old "no catalog" rule is now "no memory": every skill name in an answer
comes from exactly one of three places — disk discovery, a repository file
(`AGENTS.md`, `SDLC.md`, `help.data`), or `om-help`'s own shipped flow map —
and only a name discovered on disk is ever recommended as **runnable**; a
name any other source mentions is reported as not installed. A new
cross-skill lint gate (mirroring the existing coverage-roster check) keeps
the flow map honest: every skill directory must be named in either
`sdlc-template.md` or `flow-map.md`, so a newly added skill cannot go
unrouted silently. The missing Spec stage in `SDLC.md`'s lifecycle table
(`om-spec-writing` / `om-auto-write-spec`, `om-pre-implement-spec`, and
`om-auto-implement-spec` all run today with no stage naming them) is a
separate, filed follow-up — fixing the generated template is a bigger change
than a router can make for itself, and `om-help` already routes to all four
in the meantime (`om-spec-writing`/`om-auto-write-spec` from its own
signal table, `om-pre-implement-spec`/`om-auto-implement-spec` from the
flow map).

## 2026-10-29 — Harden the unreleased staged harness

The replacement for closed PR #43 keeps the ten staged-workflow skill names and
five profiles. Aliases remain thin profile selectors; shared preflights and
communication rules are copied unchanged, with staged behavior in specifics.
The issue and feature entrypoints now route setup and reports through their own
references. `--interactive` is the default; `--autonomous` applies reversible
defaults without granting publication or a weaker model profile.

The staged feature composes specification, readiness, testing, and review skills
by name. It deliberately does not invoke `om-auto-implement-spec`: that driver
commits and opens a PR, which conflicts with this delivery boundary. Reusing it
verbatim would require a separately designed stage-only engine contract. This
records the disposition of PR #43's composition suggestion without silently
changing existing autonomous skills.

Reviewer checks cover tracked/non-ignored content, the index, local Git config,
and all non-remote refs; Git replacement objects are disabled for runtime Git
commands. Staging binds both working and indexed content to the approved review.
Hooks supplement independently enforced host permissions and do not claim to
sandbox arbitrary shell code. Packet leases require explicit recovery after
owner termination; automatic expiry could release live work and is rejected.
The configured CI gate includes both integration and security regressions.


## 2026-11-02 — Human QA vetoes and protected changes constrain automerge

`om-auto-merge-buddy` previously treated its three signals as sufficient even
when a human had set `qa-failed` or `do-not-merge`; dropping `needs-qa` could make
QA `n/a`. Those labels and unresolved trusted human QA NO-GO verdicts now stop
both preparation and merging independently of QA requirements. Automatic PASS,
pushes and replacement PRs cannot release a human veto; release is explicit and
human, and remaining hard-stop labels must also be removed.

The invocation-only risk override remains available for ordinary fixes, but no
longer waives strict risk checks for executable migrations, money, or changes to
permissions/tenant isolation. These areas are inferred from the actual diff and
require human QA pinned to the current head, even without `risk-high`/`needs-qa`
labels or with `--force`. Automatic PASS/self-QA is supporting evidence only.
The existing status comment explains the protected behavior or veto, evidence,
actor, exact release action and resume condition. No config keys, tracker
operations, parsed signal fields or shared standard references change.


## 2026-11-02 — Extend automerge human gates to architecture and compatibility

Architecture changes and backward-incompatible changes join the protected areas
in `om-auto-merge-buddy`: force cannot waive their risk checks or pinned human QA.
They additionally require explicit current-head human technical approval from a
maintainer or designated architecture/contract owner, even under the default
policy without independent native review. Behavior-preserving local refactors
and compatible additive contracts do not qualify solely on those grounds.

A human approval cannot waive the repository's required compatibility path:
deprecation/bridges, versioning/migration, affected consumers and rollout evidence
remain review gates. Missing approval or compatibility evidence has an explicit
owner, reason and resume condition in the existing status comment. No shared
parsed schema or standard reference file changes.


## 2026-11-02: Per-item automerge policy modifiers

The queue can contain items requiring different handling in the same run.
`automerge-force` applies the buddy’s `--skip-risk-checks --force` request to
one PR; `--skip-risk-checks` is now an alias of the buddy’s existing risk-only
`--force`. Child `--force` retains its claim-takeover meaning and is never
forwarded. `automerge-prepare` restricts an item to existing `prepare-to-merge`
mode even over explicit merge CLI mode. Both labels combine, require the
configured queue label, and preserve protected human gates and signal evidence.

Fresh labels resolve policy per worker and at the final guard, including on
resume and replacement. The existing child-validation force marker and parsed
signal/result formats remain intact; actual CLI/label provenance is recorded
separately. Optional modifier labels need no config migration and are created
by operators when used. Shared setup text stays unchanged: only the buddy’s
specifics change, after comparison with all other setup copies.


## 2026-11-03 — Complex QA is the default depth

A blind run of `om-auto-qa-pr` on four PRs that human QA had already tested found
6 of 23 human-reported defects. The misses clustered: shared components tested
only on the screens the PR named, no undo/delete on money and stock, amounts not
reconciled, no second user or stale write, and data loss accepted because the PR
text described it. Complex depth adds those checks as required scenario steps in
`references/complex-mode.md` by default, including orchestrated runs. The user
explicitly requested this default; `--complex` stays accepted and `--basic`
opts into the earlier scoped depth. Applicable unexercised checks yield PARTIAL
and cannot grant automatic QA approval. It never relaxes a gate or the
self-QA criteria. Product specifics (locales, risk checklist) stay in the
consuming repo's local extension.


## 2026-11-03 — Automerge routes human-lane work away from the queue

Triage proposed PRs that the buddy would then hold for human QA, and policy
work such as features or a design owner's UX fixes had no gate at all.
`automerge.humanOnlyLabels` and `automerge.humanOnlyAuthors` now route that
work to pinned human QA, and triage lists protected and human-only PRs in a
*Human QA lane* instead of proposing them, plus a *Needs clarification* list
for changed defaults and conflicts. Both default to empty, so existing setups
keep their behavior. `automerge.complexQa` (default `always`, per explicit user direction) runs
`om-auto-qa-pr --complex` where human-style depth matters. A gate map at the
top of `human-gates.md` lists every gate, so adapting the skill starts in one
place.


## 2026-11-04 — Narrow protected areas, evidence-review sign-off, clean backports

After the protected-area gate went live, 27 of 65 queued PRs waited for personal
human QA and 17 also for a technical decision, and merges dropped from 54 to 13
a day. Most were fail-closed tightening (scoping a read, rejecting invalid input,
bounding pagination), additive migrations or backports of already approved PRs.
Protected areas now cover changes that widen access, rewrite data, move money,
change module boundaries or break published contracts; tightening stays on the
automatic route with mandatory negative-case QA, and unclear direction still
counts as protected. A QA reviewer may sign off by reviewing a current-head
automatic PASS and re-running one negative case. A clean backport inherits the
merged origin's human sign-off and technical approval; conflict hunks do not.


## 2026-11-05 — Elect run-identified claims before assignment and labels

Issue #127 exposed a read-then-write race across claiming skills. The shared
protocol now posts a candidate and verifies a deterministic server-order winner
before assignment, label mutations or work. Run/comment identity distinguishes
parallel jobs using the same bot login. `in-progress` remains a verified second
check, and confirmed unassignable bots omit only assignment. Claim failures stop
work; the older `om-fix` log-and-continue instruction is removed.

Comment election is the reversible portable default, avoiding repository refs and
additional content-write permissions in consumer repositories. Losing comments
remain withdrawn audit records; release terminates the owned candidate after
label cleanup. Complete repeated reads narrow, but do not eliminate, eventual
visibility and simultaneous-recovery races; the consequence is duplicate work.
Provider winner/withdraw operations are additive with safe legacy-descriptor
fallback. The user requested all skills, authorizing the shared-copy sync.

The operator additionally requested GitHub UI recovery. Human-only `claim-reset`
label events establish a persistent cutoff for retiring older claims; current
runners cooperatively stop at their next boundary. Recovery cannot cancel an
in-flight shell command and requires stopping the stalled runner first. GitHub
audits the event actor and permission; other providers explicitly declare missing
UI-audit support instead of guessing. Historical cutoff survives label removal.


## 2026-11-05 — Prefer atomic GitHub ref locks; comments retain audit ids

The operator clarified issue #127's preferred implementation and superseded the
comment-only default above. GitHub now acquires create-only refs under
`refs/om-locks/`, pointing at unique metadata commits so same-login runs have
separate generation/owner identities. Comment ids/run fields remain additional
audit evidence and `in-progress` remains the verified secondary guard.

GitHub release and reset/stale/force recovery compare-and-delete the exact SHA
using a Git explicit lease. REST DELETE alone is rejected because it has no
expected-generation condition and could delete a successor between read/delete.
Lock metadata transport is a narrow exception to staged publication prohibitions;
no project branch/history is changed. GitHub cannot silently fall back on a
permission or transport failure. Providers explicitly without an atomic primitive
retain comment election. Recovery preserves local liveness and human gates.


## 2026-11-05 — Extend atomic ownership to GitLab and Forgejo

The operator requested GitLab parity and an audit of other providers. Returning
`UNSUPPORTED` was an implementation gap for GitLab and Forgejo. Both can use
Git's absent-value lease for create-only acquisition and expected-SHA deletion.
GitLab uses a reserved branch namespace because arbitrary refs are not assumed
portable there; Forgejo accepts custom refs under code-write permission. Temporary
bare repositories isolate metadata objects from the caller's working tree.
Metadata uses an empty tree and no parents; the API-verified base is recorded
as `baseSha`, avoiding a full project-content download on every ownership read.
No credential, hook, protection or pipeline changes are made automatically.
Namespace pushes may trigger CI/webhooks and require reviewed filtering.

Locally created commit dates are client-controlled, so these providers return
unknown server receipt time and do not authorize time-based/UI recovery with
it. Explicit force recovery still needs stopped workers and exact-generation
release. Linear/Jira issues do not host repository refs and keep comment election;
GitHub PR delegation remains atomic. The operator's parity request authorizes
synchronizing the shared claim consumers in the same change.

Sources: [GitLab branches](https://docs.gitlab.com/api/branches/),
[Git explicit leases](https://git-scm.com/docs/git-push),
[Forgejo pre-receive source](https://codeberg.org/forgejo/forgejo/src/branch/forgejo/routers/private/hook_pre_receive.go).

## 2026-11-20 — Spec writing builds a proposed mockup for every UI spec

Reviewers of UI specs were reading prose about screens, and the autonomous
path drew one-off static HTML that nobody could click. The operator asked for
`om-mockup-prototype` mockups by default. `om-spec-writing` now runs it for any
spec that adds or changes a user-facing UI, and skips it for specs with no UI
(APIs, backend work, fixes without a screen change). It also skips when the
user passes `--no-mockup` (the existing `om-auto-write-spec --no-mockups`
spelling is kept as an alias), declines mockups in the request, or already
supplied mockups or a mockup specification.

The generated mockup is linked as `Proposed prototype:`, never as `Prototype:`.
`Prototype:` stays reserved for an owner-accepted design version, so the
review skills keep comparing implementations with an accepted design only.

`om-mockup-prototype` was interactive-only. It gains a spec mode (`--spec`)
and, inside that mode only, `--autonomous`. The autonomous variant replaces the
boundary confirmation with recorded `[ASSUMPTION]`s that the spec's Resolved
assumptions carry forward. It still never chooses business policy, and the
discovery mode is unchanged. The alternative was to keep static HTML in
`om-auto-write-spec`, but that would have left two mockup generators that
diverge. Spec prototypes get their own root (`<paths.prototypes>/specs/`) so
discovery history and its ownership checks stay separate.

## 2026-11-20 — One owner for immediate automerge

Both fixers route `automerge-now` to the merge buddy after the implementation
handoff. The buddy treats that label as queue authorization. The additional
`automerge-force` opt-in skips human QA and protected-area classification, with
a visible PR notice and fresh CR, CI and applicable auto-QA as the evidence
gates. Explicit vetoes and prepare-only policy remain authoritative.
