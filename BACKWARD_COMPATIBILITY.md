# Backward compatibility

What this repository considers a **protected contract surface** and how changes to one must be handled. Review skills flag violations as Critical; implementation skills warn the user before shipping one. The consumers of these contracts are installed copies of the skills in third-party repos and the repos' committed `.ai/` state — neither of which this repository can migrate for them.

## Protected surfaces

### 1. Skill names and the directory layout

`skills/<name>/SKILL.md` with frontmatter `name` equal to the directory. Installed skills are invoked by name (`/om-auto-create-pr`), skills reference each other by name, and repo-local overrides shadow by name at `.ai/skills/<name>/SKILL.md`.

- **Breaking:** renaming or removing a skill, changing the `om-` prefix convention.
- **Required path:** keep the old name as a deprecated alias skill for at least one release cycle, note the rename in the README and `DECISIONS.md`.

### 2. The config schema (`.ai/agentic.config.json`)

Written once per consumer repo by `om-setup-agent-pipeline` and read by every skill via the standard loading snippet. Consumer repos commit this file; they will not regenerate it on upgrade.

- **Breaking:** removing or renaming a key, changing a key's meaning or value format, making a previously optional key required.
- **Not breaking:** adding a new key with a default in the loading snippet (`jq -r '.newKey // "default"'`).
- **Required path:** new keys always ship with defaults so existing configs keep working; a genuinely incompatible change needs a `version` bump plus explicit migration handling in `om-setup-agent-pipeline`.

The optional `agentHarness` object is additive and owned by
`om-setup-agent-harness`. Repositories without it retain the existing pipeline
behavior. Within that object, model ids and profile names are team-owned stable
references: removing or renaming one that a committed profile uses is breaking
for staged-only wrapper runs. Add new models and profiles additively; migrate old
ids explicitly in the setup skill before removing them.

The bundled jury ids (`codex`, `deepseek`, `kimi`, `glm`, and `mimo`) are
versioned defaults. Changing a provider's default model is additive for repos
that already committed their own binding; setup must show and smoke-test the new
default before replacing an existing configured model.

The `prTriage` review-gate keys (`reviewGate`, `acceptedLabel`,
`triagedLabel`, `coreTeamFile`, `trustedBots`) are additive and opt-in: a
config without them resolves `reviewGate: false`, and every consumer keeps
its pre-gate behavior (no triage or acceptance gate before review, no
triaged label, permission-based core classification). With the gate off, an
older tracker descriptor that lacks **get-label-events** /
**get-collaborator-permission** degrades to an owner-only
**get-pr-author-association** fallback: a repository owner keeps reaching
`merge-queue`, and every other author waits with a "refresh the tracker
descriptor" message, because `member` and `collaborator` can lack write
access. With the gate on, missing reads fail closed.

### 3. The tracker operations contract

The named operations (**get-issue**, **create-pr**, **comment-pr**, **merge-pr**, …) and label guards (`label_exists`, `apply_label`, `apply_issue_label`, `remove_issue_label`, `set_pipeline_label`) defined by `skills/om-setup-agent-pipeline/references/trackers/TEMPLATE.md`. Consumer repos hold committed, possibly team-edited copies at `.ai/trackers/<tracker>.md`.

- **Breaking:** renaming an operation, changing an operation's inputs/outputs, removing a guard, referencing a new operation from a skill without adding it to the template and shipped descriptors.
- **Required path:** add new operations to `TEMPLATE.md` and every shipped descriptor in the same PR; skills must degrade gracefully (documented fallback) when running against an older descriptor copy that lacks a newly added operation.

The claim additions retain legacy comment prefixes and append run/state/ref
fields. Git-host **get-lock**, **acquire-lock** and **release-lock** are additive
operations required by all shipped descriptors (split PRs delegate). Older Git-host
custom descriptors stop until upgraded; never silently substitute comment locks
on permission or operation failure. Providers explicitly lacking an atomic
primitive retain **claim-winner** / **withdraw-claim** and complete-list/edit
fallback. Same-login re-entry requires run/comment identity plus exact ref SHA in
atomic mode. Verified `in-progress` remains mandatory, even when assignment is
unavailable. The optional human-only `claim-reset` label conditionally retires
older generations; expected-SHA lease deletion preserves successors. Upgrade all
claimers together. See `UPGRADE_NOTES.md` for permissions and migration limits.

### 4. The browser-provider operations contract

The named browser operations (**ensure-installed**, **doctor**, **open**,
**snapshot**, **interact**, **assert**, **screenshot**, **close**) defined by
`skills/om-setup-agent-pipeline/references/browsers/TEMPLATE.md`. Consumer repos
hold committed, possibly team-edited copies at `.ai/browsers/<provider>.md`.

- **Breaking:** renaming an operation, changing its inputs/outputs, or selecting
  a provider without installing its descriptor.
- **Required path:** update `TEMPLATE.md` and every shipped browser descriptor in
  the same PR. Browser consumers must retain the implicit Playwright fallback
  for configs and environment descriptors created before this contract existed.

### 5. Cross-skill file formats

- **Atomic GitHub lock metadata v1** (`refs/om-locks/{kind}-{number}` to a metadata commit with message header `om-claim-v1` and JSON `repo`, `kind`, `item`, `runId`, `actor`; generation is the immutable commit SHA). Readers reject unknown metadata and never delete a different generation. Comments carry additive `Claim-Lock`/`Claim-Lock-SHA` audit fields.
- **Execution-plan `## Progress` section** (`- [ ]` / `- [x]` checklists with `N.M` step ids and ` — <sha>` suffixes) — written by `om-auto-create-pr`, parsed by `om-auto-continue-pr`.
- **PR body `Tracking plan:` and `Status:` lines** — written by `om-auto-create-pr`, parsed by `om-auto-continue-pr` and the loop skills.
- **`<paths.qa>/test-env.json`** — written by `om-prepare-test-env`, consumed by `om-auto-qa-pr` and `om-integration-tests`.
- **Generated launcher scripts in `<paths.scripts>/`** — created by `om-prepare-test-env`, re-run by later runs and other skills.
- **Spec `## 📝 Delta` section and capability specs** (`### Capability: <slug>` blocks with `#### ADDED|MODIFIED|REMOVED Requirement: <name>`, `##### Scenario:` + `WHEN`/`THEN`, `Frozen by:` lines; living files `<paths.specs>/capabilities/<slug>.md` with `## Requirement:` sections ending in `Source: <spec path>`) — written by `om-spec-writing` (and `om-auto-write-spec` through it), applied by `om-auto-implement-spec`'s archive step, excluded from spec name matching by every `spec-resolution.md` copy. The section is optional: specs without it stay implementable.
- **Chaining reference lines** (`PR: #<number> (link: <url>)`, `Issue: #<number> (link: <url>)`, `Spec: <path>`) — emitted at the end of every PR-producing/-driving skill's final report, parsed by the next skill in a chain and by session orchestrators (e.g. cezar).
- **Harness review result version 1** (`review-result.json`) — written by `om-harness`, rendered into the reviewer-status table and model-by-finding matrix.
- **Harness code-review packet versions 1 and 2** (`code-review-packet.schema.json`) — binds a diagnosis, spec, or implementation subject to the installed `om-code-review` rubric, resolved repository rules, criteria, and host validation evidence.
- **Harness fresh-review result versions 1 and 2** (`fresh-review-result.schema.json`) — attests that the selected host (legacy Claude in v1, Codex in v2) ran `om-code-review` in a new context without inheriting the implementation transcript and binds that result to the packet and subject hashes.
- **Harness packet manifest and ledger version 1** (`packet-manifest.schema.json` and `packet-result.json`) — written and consumed by `om-harness` for bounded work ownership, review cycles, leases, budgets, and state transitions.
- **Harness packet gate evidence version 1** (`packet-gate.schema.json`) — binds acceptance evidence to a packet id and reviewed diff SHA-256.
- **Staged handoff markers** (`WORKTREE=<absolute path>`, unchanged starting `HEAD`, branch, staged-path list, and issue-claim state) — written by `om-fix-issue` and `om-implement-feature` for a human publication decision.
- **Routing lines from `om-brainstorm`** (`Next: none` | `Next: om-<skill> <args>`, plus `Brief: <repo-relative path>` when a handoff brief was written) — emitted at the end of its final report, parsed by session orchestrators to route the follow-up run. The `— brief: <path>` suffix inside the args is read by the routed skill (`om-prepare-issue`, `om-auto-write-spec`, `om-spec-writing`, `om-auto-create-pr`), which ingests the brief file and makes its payload durable per the brief lifecycle in `om-brainstorm/references/exit-ramps.md`. Additive; no existing consumer changes.
- **The `Next:` line from `om-help`** (`Next: none` | `Next: om-<skill> <args>`) — the same marker shape as `om-brainstorm`'s, emitted at the end of every answer and parsed by session orchestrators the same way. `om-help` never emits the other chaining lines (`PR:`/`Issue:`/`Spec:`) — it is read-only and produces none of those artifacts — so this is its one protected marker.

The product brief written by `om-discover` keeps its existing section headings, ids, source tags, table fields and output markers (`Product brief:`, `Coverage:`, `Collection plan:`, `Next:`). The Decision summary and additional table columns are optional for readers of older briefs. Read canonical sections and follow their id/source references; a recorded scope choice is not evidence of demand. Coverage retains its legacy tagged-line scope, excluding Hypotheses to test. The separate synthetic-hypothesis header note explains that exclusion without changing the counter's meaning or invalidating older briefs that lack the note.

`om-discover` keeps the `Next:` marker and parser shape but corrects its meaning: only an authorized, unstarted action ready to run is pending. Declined or unaccepted offers, completed actions and blocked handoffs emit `Next: none`. Consumers must not treat a legacy discovery report's non-`none` marker alone as authorization, because older reports could include declined or completed actions. Supported arguments are preserved, including backlog `--dry-run` and the panel subject (`--app` for a running-product check), flow and research directory. Human-facing report paragraphs may be combined; machine markers, brief headings, table fields and evidence counting remain the contract.

**Breaking:** changing any of these formats so an unmodified consumer skill can no longer parse output produced by a modified producer (or vice versa). **Required path:** update producer and all consumers in one PR, and keep the parser tolerant of the previous format when consumer repos may hold old artifacts (committed plans, descriptors).

The 2026-07-21 marker migration (`PR_URL=` / `PR_NUMBER=` / `SPEC_PATH=` → the human-friendly `PR:` / `Issue:` / `Spec:` lines) follows that path: emitters write only the new form; every consumer keeps accepting the legacy lines for output produced by older skill versions.

Adding the provider-neutral `browser` object to `test-env.json` is additive;
readers must continue accepting the legacy `playwright` object.

Adding fields to the harness review result is additive. Renaming reviewer
statuses, matrix semantics, finding severities, resolution values, or staged
handoff markers requires a result-version bump and tolerant rendering of version
1 artifacts for at least one release cycle.

Adding fields to the code-review packet or fresh-review result is additive only
when version 1 readers can ignore them safely. Renaming contract hashes,
weakening subject/rubric binding, accepting inherited host context, or letting
the host result satisfy provider quorum is breaking and requires a version bump
plus tolerant handling of version 1 artifacts.

Adding an optional profile or optional packet-policy field is additive. Renaming
packet states, changing lease ownership semantics, weakening exact-diff gate
binding, or making packet policy mandatory for an existing profile is breaking
and requires a version bump plus tolerant handling of version 1 ledgers.

### 6. The label taxonomy semantics

The pipeline/category/meta/priority/risk groups, their exclusivity rules, and the QA-gate meaning of `needs-qa`/`qa-approved`/`skip-qa`. Consumer repos have these labels created in their trackers and encoded in their committed `SDLC.md`.

- **Breaking:** renaming a label, changing a group's exclusivity, weakening the QA gate rule.
- **Required path:** additive labels only; renames need a documented migration note and support for both names in the skills for one release cycle.

Renaming the acceptance label `accepted` to `human-triage-accepted`
follows the rename path: both count, with identical human and core
provenance checks, through the 1.3 release cycle, and release 1.4.0 removes
the legacy name (`UPGRADE_NOTES.md`).

Adding the `ci-monitoring` meta label is additive and follows that path: it is a new
meta label (never a pipeline label, so exclusivity is untouched), every skill applies
and removes it through the existing `apply_label` guard so a repo that has not created
it degrades to a logged skip, and no existing label's meaning changed. Its one
semantic claim on the taxonomy is a narrowing of `in-progress`: that label now means
*actively working*, and a run that has finished and reported its work swaps to
`ci-monitoring` while it waits on CI. Claim detection must therefore never treat
`ci-monitoring` as a lock signal.

### 7. Installer CLI (`package.json` scripts, `scripts/install-skills.mjs`)

`npm run install-skills` / `uninstall-skills` flags and behavior, and the skills.sh-compatible repo layout it relies on.

- **Breaking:** removing a script or flag, moving `skills/` — this breaks documented install instructions and skills.sh scanning.
- **Required path:** keep old flags as deprecated aliases; update README in the same PR.

## Out of scope

Prose wording inside skills, `references/` content that no other skill parses, README marketing copy, and this repo's own CI workflows may change freely — they have no external consumers beyond fresh installs.

## Unreleased staged-harness hardening

PR #43 was closed without merging. Its staging CLI now requires the final
implementation review packet and approved fresh-host artifact, and rejects
content drift before and after staging. Old unpublished handoffs must be
revalidated and reviewed; no compatibility path may accept unreviewed content.
Provider output accepts both legacy unversioned objects and optional `version: 1`;
aggregated council artifacts and all existing result fields remain unchanged.
Skill names are retained, and old handoff-template paths redirect to the own-skill
`report-templates.md`. The ordinary published PR pipeline keeps its behavior.

Starting-state artifacts may add `publicationGuard.runId`. New captures use it
to own a publication guard in the worktree-specific Git directory. Successful
staging clears that guard; the additive `end-run` command clears it on explicit
abort without modifying files or packet leases. Staging still accepts legacy
starting-state artifacts when no other run's guard is active. Refresh installed
hooks together with the runtime to gain this scoped activation behavior.

Codex reviewer invocations derive a strict temporary Structured Outputs schema
without changing the public provider schema. `version` stays optional for
legacy command and HTTP adapters; only the Codex-specific invocation schema
requires integer `version: 1` along with the other declared properties.

GitLab and Forgejo now implement the existing atomic operations instead of
returning `UNSUPPORTED`; refresh their committed descriptors and every claimer
together. Names/signatures stay intact. GitLab reserves lock branches under
`refs/heads/om-locks/`; Forgejo uses `refs/om-locks/`. These providers bind `repo`
to the canonical web URL including host, add the API-verified `baseSha`, use
empty-tree/no-parent metadata, and return `createdAt: null` because Git
commit dates do not prove server receipt. Optional `metadataCreatedAt` is only
diagnostic; consumers must block time-based/UI recovery without a server audit.
Explicit authorized force recovery and exact-generation release remain available.
No permission/transport-error fallback or automatic credential/pipeline changes.

## Codex host review envelopes

`agentHarness.host` additionally accepts `codex`; existing explicit `claude` and omitted-host configurations preserve legacy runtime behavior. New setup detects the active client rather than using the template host as a requirement.

Codex emits code-review packet and fresh-review result envelope version 2, with `contract.host` included in the packet hash and matching attestation. The inner `om-code-review` rubric contract remains version 1. Version 1 Claude envelopes remain accepted only for Claude runs. Old runtimes reject version 2; upgrade runtime, schemas, and wrapper instructions together before selecting Codex. Capture records host identity, and stage enforces it. The Codex host row is `host:codex`, separate from the `codex` advisor and excluded from provider quorum. No inheritance, hash, validation, ref, lease, or publication boundary is weakened.
