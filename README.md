<p align="center">
  <a href="https://github.com/open-mercato/open-mercato">
    <img src="docs/open-mercato.svg" alt="Open Mercato logo" width="120" />
  </a>
</p>

<h1 align="center">Open Mercato Skills</h1>

<p align="center">
  <b>🧠 plan · 🔨 implement · 🔍 review · ✅ QA gate · 🚢 merge</b><br/>
  Seventy-four agent skills for autonomous PR delivery or staged human-review handoffs. Install them into any repo, with any coding agent.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green.svg" alt="License: MIT" /></a>
  <a href="https://skills.sh"><img src="https://img.shields.io/badge/install%20via-skills.sh-blue.svg" alt="Install via skills.sh" /></a>
  <a href="https://github.com/open-mercato/skills/pulls"><img src="https://img.shields.io/badge/PRs-welcome-ff69b4.svg" alt="PRs welcome" /></a>
</p>

<!-- PIOTR: rewrite in your voice -->
These skills wrote and shipped a real product. Inside the [Open Mercato](https://github.com/open-mercato/open-mercato) project, this workflow produced ~800k lines of code with zero hand-written lines, 1700+ merged PRs, 4000 unit tests, 730 integration tests, and weekly releases, with 100+ contributors working through it. This repository extracts the pipeline itself, stripped of everything product-specific, so any team with a GitHub repo can run it.

## ⚡ 30-second quickstart

```bash
npx skills add open-mercato/skills --skill '*'
```

Install all seventy-seven — the pipeline composes, and every skill is small until invoked. Drop `--skill '*'` to cherry-pick interactively. Skills install for 22+ coding agents (Claude Code, Cursor, Codex, and others) via [skills.sh](https://skills.sh).

Then, once per repository:

```
/om-setup-agent-pipeline
```

It inspects your repo (default branch, validation scripts, GitHub labels), asks a few questions, writes `.ai/agentic.config.json`, and generates `SDLC.md` — your team's ticket-flow doc. Every other skill reads the config.

Then ship something:

```
/om-auto-create-pr "add rate limiting to the login endpoint"
```

The agent drafts an execution plan, implements it phase by phase in an isolated worktree, runs your validation commands, reviews its own diff, and opens a labeled, reviewed PR.

## 🔄 Update an existing installation

Update project-installed skills from the project directory:

```bash
npx skills update -p
```

For skills installed globally, update the global installation instead:

```bash
npx skills update -g
```

This refreshes the installed skill files to their latest versions. It does not overwrite artifacts that the setup skill previously generated inside your repository, including `.ai/trackers/<tracker>.md` and `.ai/browsers/<provider>.md`. After updating, run:

```text
/om-apply-upgrade-notes
```

That skill applies the relevant [UPGRADE_NOTES.md](UPGRADE_NOTES.md) migrations while preserving local edits.

ℹ️ A few skills drive a real browser through the configured browser provider — [`om-prepare-test-env`](docs/skills/om-prepare-test-env.md), [`om-integration-tests`](docs/skills/om-integration-tests.md), and [`om-auto-qa-pr`](docs/skills/om-auto-qa-pr.md). Because of that, skills.sh validation may flag them as **Medium** or **High** risk. We of course recommend reading any skill before you run it — but we use these exactly as shipped at Open Mercato, with no issues so far.

## 🎬 See how it works!

[![Watch on YouTube](https://img.youtube.com/vi/zPNW-xtwNsE/maxresdefault.jpg)](https://www.youtube.com/watch?v=zPNW-xtwNsE)

## 🛠️ Local development

Working on the skills themselves? Skip the `npx skills add` round-trip and symlink this checkout straight into your agents' skill directories:

```bash
npm run install-skills
```

This links every skill in `skills/` into `~/.claude/skills` (Claude Code) and `~/.codex/skills` (Codex). Because they are symlinks, any edit you make in this repo is live on the next skill invocation — no reinstall needed.

Options:

```bash
npm run install-skills -- --agent claude   # only one agent (claude or codex)
npm run install-skills -- --force          # replace existing non-symlink installs
npm run uninstall-skills                   # remove only the links owned by this repo
```

The installer never touches skills it does not own: an existing real directory (e.g. installed earlier via `npx skills add`) is skipped with a warning unless you pass `--force`, and uninstall removes only symlinks that point into this checkout.

## 🔁 The pipeline

Three entry paths: hand the agent a task brief ([`om-auto-create-pr`](docs/skills/om-auto-create-pr.md)), a spec ([`om-auto-write-spec`](docs/skills/om-auto-write-spec.md) to author one, [`om-auto-implement-spec`](docs/skills/om-auto-implement-spec.md) to build one), or a GitHub issue ([`om-auto-fix-issue`](docs/skills/om-auto-fix-issue.md)). The issue path classifies first — a bug drives the autofix chain, a feature request gets its spec resolved (or autonomously written) and implemented on the same PR. All paths converge on the same review loop and the same QA gate. And when there is no artifact yet — just an idea or a question — [`om-brainstorm`](docs/skills/om-brainstorm.md) runs the conversation first and hands the pipeline a routing decision plus a brief. Before even that, [`om-discover`](docs/skills/om-discover.md) establishes the product context every later decision reads: a `product-brief.md` built from real material — interviews, data, documents — with every claim tagged by its evidence and every decision owned by a person.

The skills chain: every PR-producing skill ends with a `PR: #<number> (link: <url>)` reference line the next skill consumes, and every skill checks for a PR a previous skill already opened and continues on it instead of opening a duplicate. A completed autonomous run always leaves a **ready, fully labeled PR** (pipeline + category + priority + risk + QA meta) with a run-summary comment — and screenshots from the working app when the change is user-facing. GitHub, GitLab and Forgejo claims acquire atomic Git ref ownership before the verified `in-progress` label; Linear/Jira issues use comment election. See [upgrade requirements](UPGRADE_NOTES.md) for Git permissions, namespaces and recovery limits.

```mermaid
flowchart LR
    discover["om-discover<br/>(product context)"] --> brainstorm
    discover -. "optional first panel" .-> panel["om-synthetic-users"]
    panel -. "optional low-fi flow" .-> prototype["om-mockup-prototype"]
    prototype --> refresh["om-discover --refresh"]
    panel -. "prototype declined" .-> refresh
    refresh -. "ready" .-> backlog["om-backlog --dry-run"]
    brainstorm["om-brainstorm<br/>(conversation)"] -. "small task" .-> createPR
    brainstorm -. "feature" .-> writeSpec
    subgraph brief ["From a task brief"]
        createPR["om-auto-create-pr"] --> reviewPR["om-auto-review-pr"]
        reviewPR -- "changes requested" --> continuePR["om-auto-continue-pr"]
        continuePR --> reviewPR
        reviewPR -- "approved" --> qaGate{"QA gate"}
        qaGate -- "skip-qa" --> mergePR["om-merge-buddy /<br/>om-approve-merge-pr"]
        qaGate -- "needs-qa" --> manualQA["manual QA"]
        manualQA -- "qa-approved" --> mergePR
    end
    subgraph issue ["From a GitHub issue: om-auto-fix-issue classifies, then routes"]
        classify{"bug or FR?"}
        classify -- "bug" --> verifyStep["om-verify-in-repo"]
        verifyStep --> rootCause["om-root-cause"]
        rootCause --> applyFix["om-fix"]
        applyFix --> openPR["om-open-pr"]
        classify -- "feature request" --> specExists{"spec exists?"}
        specExists -- "no spec" --> writeSpec["om-auto-write-spec<br/>(spec PR + mockups)"]
        writeSpec --> implementSpec["om-auto-implement-spec"]
        specExists -- "spec exists" --> implementSpec
    end
    openPR --> reviewPR
    implementSpec --> reviewPR
```

### 📝 Spec-driven flow in seven verbs

Spec-driven frameworks such as [OpenSpec](https://openspec.dev/) work as propose, apply, archive: agree on the change before writing code, then fold it into a living spec. The pipeline above runs the same loop and adds the gates those frameworks leave to you: review, QA, and merge. Read it as seven verbs, each run by skills this collection already ships:

```
 Explore ──► Propose ──► Agree ──► Apply ──► Verify ──► Ship ──► Archive
 (optional)  spec PR     go/no-go  impl PR   review+QA  merge   capabilities + tracker
```

| Verb | Skills | What you get |
|---|---|---|
| **Explore** (optional) | [`om-brainstorm`](docs/skills/om-brainstorm.md) | a routing decision and a brief, or a decision to build nothing |
| **Propose** | [`om-spec-writing`](docs/skills/om-spec-writing.md) (interactive) · [`om-auto-write-spec`](docs/skills/om-auto-write-spec.md) (autonomous spec PR) | a dated spec: the problem, the design, a **Delta** of ADDED / MODIFIED / REMOVED requirements with `WHEN`/`THEN` scenarios, and a phased plan |
| **Agree** | [`om-pre-implement-spec`](docs/skills/om-pre-implement-spec.md) · [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md) on the spec PR | a go / conditional / no-go verdict, with autonomous assumptions confirmed by a human |
| **Apply** | [`om-auto-implement-spec`](docs/skills/om-auto-implement-spec.md) → [`om-auto-create-pr`](docs/skills/om-auto-create-pr.md) (resume: [`om-auto-continue-pr`](docs/skills/om-auto-continue-pr.md)) | an implementation PR. Every MODIFIED or REMOVED behavior is frozen first by a characterization test that passes on the unchanged code, then changed. |
| **Verify** | [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md) · [`om-auto-qa-pr`](docs/skills/om-auto-qa-pr.md) · [`om-auto-fix-pr`](docs/skills/om-auto-fix-pr.md) | an approving review, browser evidence, and the QA gate |
| **Ship** | [`om-approve-merge-pr`](docs/skills/om-approve-merge-pr.md) | a squash-merge once every gate holds |
| **Archive** | the archive step of [`om-auto-implement-spec`](docs/skills/om-auto-implement-spec.md) · [`om-close-fixed-issues`](docs/skills/om-close-fixed-issues.md) | the Delta applied to `.ai/specs/capabilities/<capability>.md` in the same PR, so the living spec changes when the code merges. The tracker is reconciled afterwards. |

Bugs take the short path, with no proposal: [`om-auto-fix-issue`](docs/skills/om-auto-fix-issue.md) runs verify, root cause, and fix, then joins at **Verify**. For a feature it runs Propose → Apply → Verify in one command.

## 🧪 Stop before the PR

The agent harness is an additive path for teams that want the same isolated
implementation, validation, and review discipline but want a human to inspect
the index before anything is published. It does not alter the autonomous PR
skills above.

Host selection is repository policy: setup records Codex or Claude explicitly;
`--host` must agree with committed `agentHarness.host`. The template omits that
key to preserve the legacy Claude default until setup selects it. Provider
overlays do not provide per-user host switching.

Configure selectable workers and review advisors once:

```
/om-setup-agent-harness
```

The setup wizard starts with the bundled `cross-model-jury` preset: Codex,
DeepSeek V4 Pro, Kimi K3 through its managed subscription, GLM 5.2 through
OpenCode Zen, and MiMo 2.5 Free through OpenCode Zen. It detects and smoke-tests
the local bindings, lets users keep any subset, and supports additional custom
command or OpenAI-compatible models.

Then run either staged-only wrapper:

```
/om-fix-issue-multi 1234
/om-implement-feature-multi-optimized "add account export retention controls"
/om-implement-feature "harden account export retention" --profile high-assurance
```

Both wrappers stop with an unchanged `HEAD`, a validated staged diff, a prepared
PR body, and an absolute worktree path. The `multi` axis runs configured review
advisors and prints a model-by-finding matrix; every selected advisor runs, and
the quorum only determines whether enough completed successfully. With the
bundled preset, both the spec/diagnosis checkpoint and final review contain
fresh host plus Codex, DeepSeek, Kimi, GLM, and MiMo. The selected host runs
`om-code-review` in a new context with no inherited implementation transcript;
all five advisors start concurrently and receive the same complete skill
rubric, hash-bound packet, and subject in fresh parallel invocations. The
runtime waits for the host's matching artifact before finalizing the matrix. The `optimized` axis dispatches
bounded implementation packets to configured workers. Publishing remains a
separate explicit user action.

The opt-in `high-assurance` profile adds risk-scaled blind review, fresh
finding verification, a separate fixer context, path leases, bounded model
budgets, and trusted acceptance evidence bound to the exact reviewed diff. It
uses the same selectable model registry and still stops with files staged.

[Explore the interactive harness guide](docs/agent-harness-guide.html) to compare profiles, packet risk, reviewer topology, lifecycle states, and the stage-only boundary. For the maintained deep-dive — the full skill matrix, flow diagrams for the `optimized`/`multi`/`high-assurance` variants, the safety model, and the bring-your-own-reviewer path — read the [harness README](skills/om-harness/README.md).

## 📦 Skill catalog

📇 Per-skill cards with parameters: [docs/skills/](docs/skills/README.md)

### 🧪 Staged-only harness

These skills never commit, push, or open a pull request. Profile aliases stay
thin and delegate to the two base wrappers.

| Skill | What it leaves behind |
|---|---|
| `om-setup-agent-harness` | Additive model/profile configuration, provider readiness table, and optional Claude output style, staged for review. |
| `om-fix-issue` | Qualified, tested, reviewed issue fix staged in an isolated worktree. |
| `om-implement-feature` | Spec-driven, tested, reviewed feature staged in an isolated worktree. |
| `om-fix-issue-multi` / `om-implement-feature-multi` | Base workflow plus independent diagnosis/spec and final-diff review councils. |
| `om-fix-issue-optimized` / `om-implement-feature-optimized` | Base workflow plus configured implementation workers. |
| `om-fix-issue-multi-optimized` / `om-implement-feature-multi-optimized` | Configured workers plus independent review councils. |
| `om-harness` | Internal provider-neutral runtime, hash-bound `om-code-review` packets, fresh-host attestation, evidence-gated packet ledger, model matrix renderer, and staged-handoff verifier. |

### 🤖 Autonomous skills

**Naming convention:** the `om-auto-*` prefix means **autonomous and non-interactive** — hand these a brief, an issue, or nothing at all and they run end-to-end without supervision: they claim their work with the `in-progress` lock so concurrent agents back off, work in isolated worktrees so your checkout stays untouched, run the validation gate, self-review, make the recommended most-reversible call themselves (documented for override) instead of stopping to ask, and finish with a PR, a review verdict, or a reconciled tracker. Safe to run on a schedule or in CI. Every skill **without** the `auto` prefix is interactive: it acts once, may ask you questions, reports, and hands control back.

| Skill | What it does autonomously |
|---|---|
| [`om-auto-create-pr`](docs/skills/om-auto-create-pr.md) | Takes a free-form task brief end-to-end: execution plan, isolated worktree, phase-by-phase commits, validation gate, self-review, labeled PR, then an autofix review loop until clean. Resumable. Hands runs whose plan exceeds the configured step threshold to [`om-auto-create-pr-loop`](docs/skills/om-auto-create-pr-loop.md) automatically. |
| [`om-auto-create-pr-loop`](docs/skills/om-auto-create-pr-loop.md) | Advanced om-auto-create-pr for long spec implementations: run folder with PLAN/HANDOFF/NOTIFY, one commit per step, checkpoint verification every ~5 steps, plan-driven executor dispatch (per-step placement + model-tier hints in the plan), full gate at completion. |
| [`om-auto-fix-issue`](docs/skills/om-auto-fix-issue.md) | The single issue-to-PR entry point: classifies the issue first, then routes. A bug drives the autofix chain — triage gate, root-cause analysis, minimal fix with regression tests, a ready labeled PR, autofix review loop. A feature request takes the feature route — claims the issue, resolves its spec (autonomously written via [`om-auto-write-spec`](docs/skills/om-auto-write-spec.md) when none exists, implemented via [`om-auto-implement-spec`](docs/skills/om-auto-implement-spec.md)), and verifies the contract on the same PR — reviewed, UI-verified, fully labeled. For a spec without implementation, run `om-auto-write-spec` directly. Stops cleanly when the issue is already solved or claimed, and on the feature route when the ticket fails `SDLC.md`'s Definition of Ready (the gaps are named on the issue). |
| [`om-auto-issue-triage`](docs/skills/om-auto-issue-triage.md) | Proposes useful bounded open issues and applies `autofix.label` (default `cez-autofix`) only after human confirmation, with current-state rechecks and label read-back. |
| [`om-auto-write-spec`](docs/skills/om-auto-write-spec.md) | Turns a brief or FR issue into a finished spec on a ready PR: autonomous Open-Questions defaults posted for override, UI mockups + current-app screenshots attached as PR evidence, full SDLC labels, chain markers for [`om-auto-implement-spec`](docs/skills/om-auto-implement-spec.md). |
| [`om-auto-implement-spec`](docs/skills/om-auto-implement-spec.md) | Implements an existing spec (by path, name, issue, or spec-PR number; clean stop when not found): reuses the spec PR's branch or runs [`om-auto-create-pr`](docs/skills/om-auto-create-pr.md), then the review autofix loop and UI verification with screenshots on the PR. |
| [`om-auto-continue-pr`](docs/skills/om-auto-continue-pr.md) | Resumes an in-progress PR from the first unchecked step in its tracking plan and carries it to completion — implementation, validation, review loop, summary comment. A PR with no plan (a human's, another tool's, a crashed run's) is adopted: the goal is reconstructed from its description, comments, review feedback, linked issues and diff, landed as a real plan, then executed. |
| [`om-auto-continue-pr-loop`](docs/skills/om-auto-continue-pr-loop.md) | Resumes runs started by [`om-auto-create-pr-loop`](docs/skills/om-auto-create-pr-loop.md): orients from HANDOFF.md, picks up at the first non-done Tasks-table row, keeps the per-step commit and checkpoint discipline to completion. |
| [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md) | Reviews a PR by number in an isolated worktree, approves or requests changes, manages labels. On changes-requested, its autofix loop iterates fixes and re-review until merge-ready. A spec-only design PR gets a **specification review** instead of the code checklist: what can go wrong, backward compatibility, what's missing, how the spec can be improved, and whether it is the simplest possible solution — same severity scale and verdict rule, and the autofix loop amends the spec document (never adds implementation). |
| [`om-auto-fix-pr`](docs/skills/om-auto-fix-pr.md) | Drives one PR to merge-ready: merges the latest base in first, then loops review-autofix ([`om-auto-review-pr`](docs/skills/om-auto-review-pr.md)), its own CI-stabilization step (classify each failing check as real bug / test bug / flake / infra, fix the real ones with tests, never fake green), and UI QA ([`om-auto-qa-pr`](docs/skills/om-auto-qa-pr.md)), re-merging base whenever it advances. Files follow-up issues for non-blocking nits via [`om-followup-issue-from-pr`](docs/skills/om-followup-issue-from-pr.md), keeps the fork carry-forward supersede/credit rules, normalizes labels, and hands off to [`om-approve-merge-pr`](docs/skills/om-approve-merge-pr.md) — it never merges itself. A `--ci-only [--branch <name>]` mode drives a plain branch or no-PR change to green CI without the rest of the loop. |
| [`om-auto-merge-buddy`](docs/skills/om-auto-merge-buddy.md) | Works PRs carrying the configured queue label or `automerge-now`, one at a time within a time window (default 2 hours), until three signals hold, each recorded as a label: code review, QA, and CI. It fills a missing signal through [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md), [`om-auto-qa-pr`](docs/skills/om-auto-qa-pr.md) or [`om-auto-fix-pr`](docs/skills/om-auto-fix-pr.md), run with `--orchestrated` so it alone owns the claim and the labels. Slow CI is parked under `ci-monitoring` while it moves on to the next PR. Fork PRs are carried forward to credited replacements. `prepare-and-merge` (default) squash-merges; `prepare-to-merge` marks ready. The `automerge-now` + `automerge-force` pair selects automated approval with a PR notice. `automerge-prepare` keeps the item prepare-only. |
| [`om-auto-merge-triage`](docs/skills/om-auto-merge-triage.md) | Picks which open PRs should enter the `automerge` queue. It ranks candidates by configurable eligibility tiers (default: `qa-approved` first, then AI judgment of important fixes close to merge, security or small PRs, trusted authors, then issue fixes), considers age, screenshots and bounded requested changes, orders each tier by priority label, and never proposes PRs from first-time contributors or outside collaborators. It works one window at a time (default the last month, scrollable with `--window`, or oldest first with `--from-oldest`), ranks up to 100 PRs by labels, and runs AI judgment only on the top 20. It labels only the PRs a human confirms (all or a selection), so [`om-auto-merge-buddy`](docs/skills/om-auto-merge-buddy.md) can work them. |
| [`om-pr-autopilot`](docs/skills/om-pr-autopilot.md) | The single "just finish this PR" entry point: diagnoses what state one open PR is actually in — unfinished plan steps, missing review, unresolved conversations, red CI, base conflicts, missing labels or QA evidence, merge-ready — then maps that onto an ordered chain of the skills above and runs it, re-diagnosing between steps. Dispatch only: [`om-auto-continue-pr`](docs/skills/om-auto-continue-pr.md), [`om-auto-fix-pr`](docs/skills/om-auto-fix-pr.md), [`om-auto-qa-pr`](docs/skills/om-auto-qa-pr.md), [`om-followup-issue-from-pr`](docs/skills/om-followup-issue-from-pr.md) and [`om-approve-merge-pr`](docs/skills/om-approve-merge-pr.md) do the work. Never merges without `--allow-merge`; `--dry-run` diagnoses and mutates nothing. |
| [`om-review-prs`](docs/skills/om-review-prs.md) | Sweeps all unreviewed open PRs, newest first, through [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md), respecting claim locks. |
| [`om-triage-pr`](skills/om-triage-pr/SKILL.md) | Sets the labels that route a PR: category, priority, risk, the QA lane (same rules as [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md) triage) and, when the project has a CI scope file, the CI test level and area labels. Runs on open, ready and every push; raise-only, never removes a label a person or an earlier run set. Writes one rationale comment ending with a `CI-Triage-Head: <sha>` line a CI check can require. `--open` re-triages every open PR; `--audit-human-lane` lists human-lane PRs no rule holds any more, for a person to decide. Never reviews or merges. |
| [`om-review-pr`](skills/om-review-pr/SKILL.md) | The merge decision for one PR, for anyone: runs [`om-triage-pr`](skills/om-triage-pr/SKILL.md) when the head has no current triage, and, with the opt-in review gate (`prTriage.reviewGate`), starts only when the head is then triaged and, for an external author, a core maintainer added `human-triage-accepted`, reviews the code with the [`om-code-review`](docs/skills/om-code-review.md) checklist and severity scale, reads the hosted CI on the head instead of running the local gate, approves or requests changes, raises routing labels triage missed, and sets `merge-queue` only when CI is green, the head is approved and no blocking label or open acceptance remains. No autofix, no merge. |
| [`om-close-fixed-issues`](docs/skills/om-close-fixed-issues.md) | Post-merge housekeeping sweep: closes issues that merged PRs fix, comments on issues whose PRs were closed without merging. |
| [`om-auto-sec-report-pr`](docs/skills/om-auto-sec-report-pr.md) | Paranoid OWASP-style security analysis of one PR, spec, or branch diff: severity-ranked findings, non-obvious attack vectors beyond the Top 10, same-pattern hotspots elsewhere, and "go deeper" follow-up runs. The target stays read-only; the report stays local by default (or ships as a docs-only PR when configured), with live exploitable findings withheld for private disclosure and exploit detail never published. Your repo's hotspots come from a configurable security checklist. |
| [`om-auto-sec-report`](docs/skills/om-auto-sec-report.md) | Security report over a window — PRs merged since a date or PR number (default: last 7 days), or one branch or spec. Runs [`om-auto-sec-report-pr`](docs/skills/om-auto-sec-report-pr.md) per unit, then aggregates the findings, an OWASP risk heatmap, and one deduplicated "go deeper" list into a single redacted report, kept local by default or shipped as a docs-only PR. |
| [`om-auto-audit-dependencies`](docs/skills/om-auto-audit-dependencies.md) | Scheduled-safe dependency audit for any ecosystem: reads every tracked lockfile, uses the native audit tool where one exists and the OSV advisory database otherwise (so Dart/Flutter, Go, Ruby, Python, and Rust projects are covered, not only npm), computes the smallest upgrade that clears every advisory at or above the threshold, and files one deduplicated issue per vulnerable package with that upgrade path — updated in place on later runs. Never edits manifests or lockfiles, and never reports a silent zero: ecosystems it could not scan are named. |

### 🧑‍💻 Interactive skills

Interactive helpers (no `auto` in the name — the other half of the naming convention): they act once, may ask you questions along the way, report, and hand control back to you.

| Skill | What it does |
|---|---|
| [`om-help`](docs/skills/om-help.md) | "Which skill should I use?" — a read-only router that answers from `SDLC.md`'s ticket lifecycle, the repository's `AGENTS.md` Task Router, and its own shipped flow map, filtered to what is actually installed. Also probes cheap setup-state signals (missing descriptor, no Definition of Ready, …) and tells context apart from a hard block. Recommends the next invocation with a machine-parsed `Next:` line, flags skills the repository's docs name but that are missing or described differently, and never runs anything itself. |
| [`om-setup-agent-pipeline`](docs/skills/om-setup-agent-pipeline.md) | One-per-repo configurator. Inspects the repository, asks a few questions, writes `.ai/agentic.config.json`, installs tracker and browser-provider descriptors, generates `SDLC.md` and an `AGENTS.md` starter when missing. Verifies cross-skill coverage: if an installed skill references one that isn't installed, it prints the exact `npx skills add` command to fix it. |
| [`om-create-agents-md`](skills/om-create-agents-md/SKILL.md) | Writes, rewrites, or refreshes an `AGENTS.md` for the repo root or one package/module from the actual code: prescriptive Always / Ask First / Never / Validation Commands sections, task checklists, a real structure map, and commands that resolve. Follows your repo template (`.ai/agents-md-template.md` or config `agentsMd.template`) or a built-in default, never drops an existing rule, and shows the diff before writing. Setup writes the starter; this skill completes and maintains it. |
| [`om-setup-discovery-pipeline`](docs/skills/om-setup-discovery-pipeline.md) | Adds the optional product layer to a configured repo: one yes per product role, a `discovery` block in the config, and the Discovery stage, Definition of Ready, product roles, and protected product decisions inserted into the existing `SDLC.md` between markers. Turns on the readiness checks in [`om-auto-manage-issues`](docs/skills/om-auto-manage-issues.md), [`om-auto-fix-issue`](docs/skills/om-auto-fix-issue.md), and [`om-backlog`](docs/skills/om-backlog.md); nothing in [`om-discover`](docs/skills/om-discover.md) requires it. |
| [`om-apply-upgrade-notes`](docs/skills/om-apply-upgrade-notes.md) | Post-upgrade migrator. Applies `UPGRADE_NOTES.md` to the repo: re-syncs installed tracker/browser descriptors while preserving local edits, reports custom-provider gaps, and checks the config against notable upgrades. |
| [`om-eject-and-customize`](docs/skills/om-eject-and-customize.md) | Takes one part of an installed dependency into the repo for customization, following the eject recipe that dependency ships (read through `knowledge.sources`): proves no extension point or override will do, shows the exact command and rollback, ejects only after you approve, and records the version it ejected from so later upgrades can diff. Stops cleanly when the dependency ships no recipe. |
| [`om-merge-buddy`](docs/skills/om-merge-buddy.md) | Scans open PRs and reports which can merge now and which are close but blocked, based on labels, reviews, CI, and mergeability. |
| [`om-ai-context-maintenance`](docs/skills/om-ai-context-maintenance.md) | Keeps recent run context unpacked and combines all selected older folders/plans into one verified `.tgz` batch archive per invocation in the configured runs directory. Defaults to 14 days, with retention overrides, exclusions, active-run protection, a preview, and rotation delivered through `om-auto-create-pr`. |
| [`om-pipeline-retro`](docs/skills/om-pipeline-retro.md) | Classifies runs the pipeline already finished — clean single pass, hard recovery, loop checkpoints, or a second pass with no recorded cause — and ranks the causes by the wall-clock hours they cost. Read-only; hands the top cause to `om-prepare-issue`. |
| [`om-judge-agent-session`](docs/skills/om-judge-agent-session.md) | LLM-as-judge for an agent session or eval-harness result: controller attestations first, then project guards, code review, and your design contract. Returns `pass`/`fail`/`inconclusive` and names the one smallest harness owner to fix. Read-only; never executes session content. |
| [`om-share-this-session`](docs/skills/om-share-this-session.md) | Shares a sanitized agent session and the files it generated, publicly, with a harness's maintainers: local redaction, full privacy review, then an exact consent phrase naming the configured destination before a temporary public branch and a feedback issue are created. |
| [`om-evolve-harness`](docs/skills/om-evolve-harness.md) | Turns an agent failure into one eval-harness case that fails first, then the smallest fix in exactly one knowledge owner, proven before and after through the repo's configured `harness.commands` slots. |
| [`om-approve-merge-pr`](docs/skills/om-approve-merge-pr.md) | Approves and squash-merges a PR given only its number. Can file a follow-up issue at the same time. |
| [`om-check-and-commit`](docs/skills/om-check-and-commit.md) | Runs the configured validation gate on the current branch, fixes obvious drift, then commits and pushes when green. |
| [`om-smart-test`](docs/skills/om-smart-test.md) | Runs only the tests a change can affect: diffs the branch against its base, maps changed files to units via a repo-owned test map or the workspace manifest, narrows each configured suite (related / direct / per-unit), and falls back to the full suite whenever the mapping is unsure. Read-only; reports ran/total per suite. |
| [`om-troubleshooter`](skills/om-troubleshooter/SKILL.md) | Symptom-first debugging: reproduces the failure, classifies the broken invariant, routes to the repo's own guide through the `AGENTS.md` Task Router, and, when you ask for a fix, lands the smallest change behind a regression test that failed first. Never commits; hands off to [`om-check-and-commit`](docs/skills/om-check-and-commit.md). |
| [`om-followup-issue-from-pr`](docs/skills/om-followup-issue-from-pr.md) | Turns a PR or a PR comment into a tracked follow-up issue, assigned to the right person. |
| [`om-discover`](docs/skills/om-discover.md) | Product-level discovery and define, before there is anything to brainstorm about. Runs in three modes — existing product, client idea, own idea — and leaves one `product-brief.md`: problem and who has it, stakeholders, rules, flows, benchmark, success criteria, scope (now, later, not doing), non-goals, decisions with owners, riskiest assumptions with tests, open questions. Gathers real material first: a section with nothing behind it becomes a collection plan with capture templates, never prose; synthetic personas and assumptions are tagged and never count as evidence. [`om-brainstorm`](docs/skills/om-brainstorm.md), [`om-spec-writing`](docs/skills/om-spec-writing.md), and [`om-prepare-issue`](docs/skills/om-prepare-issue.md) read the brief when it exists, and its non-goals, business rules, and decisions become a contract the review skills enforce. |
| [`om-synthetic-users`](docs/skills/om-synthetic-users.md) | A panel of personas from the material the repo already holds, interviewed about the last time and then under the pressures the brief describes (never "would you use"), walking one flow through their eyes — on the brief or spec as a narrative, on a static prototype, or on the running app through the browser provider. Fresh panel per run, at least two runs, only what repeats is a finding, spread is the error bar; saturation tracked; a parity check against real interview notes when they exist, where the deviation is the finding. Three stances: `validate`, `simulate` (every answer is "to confirm"), `adversary` (agreement is discarded). Everything tagged `[SYNTHETIC]`, never evidence, never numbers. |
| [`om-mockup-prototype`](docs/skills/om-mockup-prototype.md) | Turns a selected brief flow and the first synthetic panel into a neutral clickable discovery prototype. Keeps assumptions visible, checks navigation and recovery states in a browser, and writes a local revision with its context. It runs before the brief refresh and backlog; detailed visual design belongs to the later specification stage. |
| [`om-ux-design`](docs/skills/om-ux-design.md) | Designs connected screens from a specification or selected backlog scope, reusing the repository's components and prototype runtime. Verifies relevant states, viewports and themes, preserves review comments, and hands over the selected version with its component sources and acceptance status. |
| [`om-backlog`](docs/skills/om-backlog.md) | Turns a product brief or a spec's Phasing into epics, stories with acceptance criteria, and tasks — ids in titles, `Epic:` lines, epic checklists — filing every issue through [`om-prepare-issue`](docs/skills/om-prepare-issue.md) so dedupe, labels, and rationale are unchanged. Adopts existing issues instead of duplicating them, refuses a brief that rests on assumptions (offering the research backlog instead), and shows the whole tree before writing anything. |
| [`om-brainstorm`](docs/skills/om-brainstorm.md) | The conversation before any artifact exists: open questions one at a time, alternatives weighed (including building nothing), a challenger subagent attacks the conclusion, then the user confirms a routing decision — a machine-parsed `Next:` line plus a handoff brief that feeds [`om-prepare-issue`](docs/skills/om-prepare-issue.md), [`om-auto-write-spec`](docs/skills/om-auto-write-spec.md), [`om-spec-writing`](docs/skills/om-spec-writing.md), or [`om-auto-create-pr`](docs/skills/om-auto-create-pr.md). |
| [`om-app-spec-writing`](docs/skills/om-app-spec-writing.md) | The business-level spec one level above feature specs, before any code: who pays, the domain glossary and precise entity fields, 3–7 workflows with measurable ROI, user stories with alternate and failure paths, a mapping onto what the platform already offers (read from its shipped knowledge, grounded through [`om-gap-analysis`](docs/skills/om-gap-analysis.md) where it decides a phase), and a phased rollout. DDD-challenger subagents and architect checkpoints between phases; the confirmed App Spec is cut into feature briefs for [`om-spec-writing`](docs/skills/om-spec-writing.md). |
| [`om-gap-analysis`](docs/skills/om-gap-analysis.md) | Grounded gap analysis of client requirements against the platform an app builds on: a folder of client docs becomes an Epic/Story tree, and every coverage verdict is re-run by executable gates against a validated, freshened platform checkout — scored in atomic commits, license-tier-tagged from the platform's own knowledge, and synthesized into a client-facing summary and backlog. Also answers a single "does the platform do X?" with the same evidence rule. |
| [`om-spec-writing`](docs/skills/om-spec-writing.md) | Writes and reviews feature specs to staff-engineer standards: skeleton-first with a hard Open Questions gate, phased implementation breakdown that feeds [`om-auto-create-pr`](docs/skills/om-auto-create-pr.md), severity-ranked architectural reviews. |
| [`om-pre-implement-spec`](docs/skills/om-pre-implement-spec.md) | Read-only readiness and backward-compatibility audit of a spec before implementation: checks it against `BACKWARD_COMPATIBILITY.md`, the repo's spec template, agent instructions, and the real codebase, then leaves a go / conditional / no-go report with every gap and a remediation plan. A no-go routes back to [`om-spec-writing`](docs/skills/om-spec-writing.md); a go hands on to [`om-auto-implement-spec`](docs/skills/om-auto-implement-spec.md). |
| [`om-prepare-issue`](docs/skills/om-prepare-issue.md) | Files a single well-formed tracker issue for deferred work: dedupes against existing issues and PRs, links (or authors) a covering spec, otherwise embeds step-by-step guidance, and applies the SDLC labels on creation. |
| [`om-auto-manage-issues`](docs/skills/om-auto-manage-issues.md) | Brings existing issues up to standard, single or in bulk: applies missing SDLC labels, and for a laconic issue (one line + a screenshot) analyzes the screenshot with the terse text, clarifies the wording non-destructively, and posts the agent's understanding as a comment. Checks every issue against the Definition of Ready in `SDLC.md` and posts a not-ready comment naming what is missing. Checks spec coverage for feature issues: when one lacks a covering spec it posts a spec-required comment to the issue author (fill up the spec before implementation), or authors the spec itself via [`om-auto-write-spec`](docs/skills/om-auto-write-spec.md) with `--write-missing-specs` (default off). Batch defaults to the last ~25 open, worst-described first, narrowable by state/label/author/limit. Idempotent and claim-aware. |
| [`om-integration-tests`](docs/skills/om-integration-tests.md) | Creates and runs integration/E2E tests by exploring the running app first — real locators, runtime fixtures, no hardcoded IDs — and reports failures with artifact-based per-test diagnosis. Reuses the shared [`om-prepare-test-env`](docs/skills/om-prepare-test-env.md) instance so QA and tests hit the same booted app. |
| [`om-auto-qa-pr`](docs/skills/om-auto-qa-pr.md) | QAs a change's UI in a real browser without merging. Checks the PR's review state first and runs [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md) when the PR is still unreviewed, then boots the app via [`om-prepare-test-env`](docs/skills/om-prepare-test-env.md), derives a scenario from the diff, drives the configured browser provider with screenshots, and produces a pass/fail report. Posts evidence as a PR comment when a tracker is configured; otherwise saves screenshots + JSON/Markdown reports. |
| [`om-auto-qa-scenarios`](skills/om-auto-qa-scenarios/SKILL.md) | Turns a window of merged PRs (a date, a PR-number floor, or the last 7 days) into a manual QA plan for human testers: P0/P1/P2 testing routes with where to click, what to verify, and what can go wrong, plus a full PR inventory with each PR's QA label state. Click paths come from the repo's own knowledge (Task Router, knowledge sources, the QA knowledge base), never invented. Writes markdown + HTML under `paths.qa` and delegates to [`om-auto-create-pr`](docs/skills/om-auto-create-pr.md) to ship it as a docs PR. The post-merge, human-facing counterpart to [`om-auto-qa-pr`](docs/skills/om-auto-qa-pr.md). |
| [`om-qa-batch`](skills/om-qa-batch/SKILL.md) | Batch QA, both sides. `--cut` opens a batch for the stabilizer: refuses while one is open, takes the range from the last green tag (or the previous batch's cut base when it merged without one), branches from the base tip, commits the batch record and opens the batch PR with a deterministic QA package (per PR: what changed, area, risk, test steps), plus the lifecycle to follow (one QA pass, fixes only as commits on the batch branch, green tag, merge commit back). The tester's side: for a daily batch PR (the base branch cut opened as one PR) or a release line, lists exactly which merged PRs it holds, picks the ones that need a human eye (merged while waiting for a tester, labelled for a batch check, or customer-facing and visibly changed), and writes a smoke-plus-checklist with where to click. On request it marks that testing started so the batch is not refreshed, files blockers and bugs, and records the stable or unstable verdict with the tested head. Never merges, tags or fixes. The batch counterpart of [`om-qa-buddy`](skills/om-qa-buddy/SKILL.md). |
| [`om-auto-update-changelog`](docs/skills/om-auto-update-changelog.md) | Drafts a CHANGELOG.md release entry for every PR merged since the last release — emoji categories, contributor credits resolved by the Supersede Credit Rule and verified against commit authorship so carry-forwards and umbrella merges credit the author, not the merger — then delegates to [`om-auto-create-pr`](docs/skills/om-auto-create-pr.md) to ship it as a docs PR. |

### 🤝 Skills invoke each other

The building blocks behind the autofix chain and the review loop. You can call them directly, but they mainly exist for the other skills to compose.

| Skill | What it does |
|---|---|
| [`om-verify-in-repo`](docs/skills/om-verify-in-repo.md) | Read-only triage gate: decides whether a GitHub issue is a real, still-unfixed defect, and stops the chain cleanly when there is nothing to do. |
| [`om-root-cause`](docs/skills/om-root-cause.md) | Read-only analysis: locates the bug and the minimal change surface so the fix step never re-explores the repo. |
| [`om-fix`](docs/skills/om-fix.md) | Implements the minimal change, adds regression tests, runs the validation gate. Does not commit or push. |
| [`om-open-pr`](docs/skills/om-open-pr.md) | The shared PR opener: commits, pushes, opens (or reuses) a ready PR with the unified body template, applies the full SDLC label set, posts the run summary, releases the claim lock, and emits the chain markers. |
| [`om-code-review`](docs/skills/om-code-review.md) | The review checklist behind [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md): correctness, security, contract surfaces, plus your repo-local checklist when configured. |
| [`om-framework-context`](skills/om-framework-context/SKILL.md) | Reads the knowledge your dependencies ship with them (`AGENTS.md`, guides) at the exact installed version, in any ecosystem, and reports skew between docs and installed code. Owns the optional `knowledge.sources` config slot other skills read. Read-only. |
| [`om-prepare-test-env`](docs/skills/om-prepare-test-env.md) | Boots the app for QA and tests, any stack: reuses the repo's own environment or generates portable bring-up scripts, then caches builds and validates warm reuse. It autonomously provisions the configured browser provider (agent-browser by default; Playwright supported), writes a shared environment descriptor, and works on macOS, Linux, WSL2, and Windows. |

## 👥 Workflows by role

Same pipeline, different entry points. Each role runs one or two commands; the skills chain the rest automatically. Deeper guides live under [docs/roles/](docs/roles/).

### 📋 Product Manager / Analyst

Turn ideas into well-formed, labeled work — and review the plan before any code is written.

| ▶️ You run | ⚙️ Runs automatically inside | 🎁 You get |
|---|---|---|
| `/om-setup-discovery-pipeline` once | [`om-setup-agent-pipeline`](docs/skills/om-setup-agent-pipeline.md) when the delivery layer is missing; the SDLC template's product-layer blocks | the product layer switched on: product roles, the Discovery stage, the Definition of Ready, and protected decisions in `SDLC.md`, and the readiness gate the skills below enforce |
| `/om-discover --mode client "Benefits portal for SMB clients"` | context gate over your research folder, interview rounds, a skeptic subagent, a quality gate against invented evidence | `product-brief.md` with tagged evidence and owned decisions, or a collection plan naming what still has to be gathered |
| `/om-synthetic-users .ai/specs/product-brief.md --flow "first claim"` | personas built from the brief's evidence, simulated interviews, a narrative or browser walk, a quality gate against invented detail | barriers, missing cases, and contradictions as `[SYNTHETIC]` hypotheses, each with the real-user check that would settle it |
| `/om-backlog .ai/specs/product-brief.md` | readiness check against the Definition of Ready, dedupe per story, [`om-prepare-issue`](docs/skills/om-prepare-issue.md) per issue | epics, stories with acceptance criteria, and tasks in the tracker, ids in titles, a `backlog.md` map — after you have seen the tree and said yes |
| `/om-brainstorm "should we build bulk-archive?"` | read-only repo reading and tracker checks, a challenger subagent | a routing decision with its reasoning, and a brief file the pipeline can run with |
| `/om-prepare-issue "Bulk-archive orders from the grid"` | dedupe search, [`om-spec-writing`](docs/skills/om-spec-writing.md) (when a feature needs a spec) | one well-formed issue with SDLC labels, a linked spec or step-by-step guidance |
| `/om-auto-manage-issues` | claim-aware label sync, screenshot analysis, implementation-prep comment, spec-coverage check | the backlog triaged: missing labels added, laconic issues clarified, feature issues without a spec get a spec-required comment to their author (or a spec via `--write-missing-specs`) |
| `/om-auto-write-spec 123` | `om-spec-writing --autonomous`, [`om-open-pr`](docs/skills/om-open-pr.md) | a spec-first PR to review before implementation starts |

More: [docs/roles/product-manager.md](docs/roles/product-manager.md)

### 🎨 Designer

Design connected screens from a specification, then compare the implementation with the accepted version. Reuse your repository's components, stories and prototype runtime.

| ▶️ You run | ⚙️ Runs automatically inside | 🎁 You get |
|---|---|---|
| `/om-auto-write-spec "Redesign the checkout summary panel"` | `om-spec-writing --autonomous`, [`om-open-pr`](docs/skills/om-open-pr.md), [`om-prepare-test-env`](docs/skills/om-prepare-test-env.md) + browser provider | a ready spec PR with UI mockups, current-app screenshots, and an assumptions comment |
| `/om-ux-design .ai/specs/2026-07-18-checkout-redesign.md --scope "checkout summary"` | requirement mapping, component reuse, connected states and browser verification | a local detailed design with launch instructions, component sources, evidence and a separate acceptance status |
| `/om-auto-implement-spec 2026-07-18-checkout-redesign` | [`om-auto-create-pr`](docs/skills/om-auto-create-pr.md), [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md), [`om-auto-qa-pr`](docs/skills/om-auto-qa-pr.md) | the built change with before/after screenshots from the working app |
| `/om-auto-qa-pr 123` | [`om-prepare-test-env`](docs/skills/om-prepare-test-env.md), browser provider | fresh screenshots of a PR's UI to design-review, no source touched |
| `/om-ux-setup` once, then `/om-ux-review-pr 123` | [`om-ux-setup`](docs/skills/om-ux-setup.md) extracts the repo's design contract; [`om-ux-review-pr`](docs/skills/om-ux-review-pr.md) walks the PR in a real browser | a design review judged against your own design system: evidence-tagged findings with done-when criteria |
| `/om-ux-shape "Quick-add flow for the people list"` | [`om-ux-shape`](docs/skills/om-ux-shape.md) | a decided direction before anything is drawn: scope, states, riskiest-assumption test |
| `/om-figma-design-with-ds "Orders list"` or `/om-figma-design-with-ds --audit <design link>` | [`om-figma-design-with-ds`](docs/skills/om-figma-design-with-ds.md) reads `.uxproof/` and, through a configured design-tool provider, the design file | a brief for a new screen using only your design system's tokens and components, or an audit of an existing design with a remediation plan |

💡 Use `om-mockup-prototype` to try a neutral flow during discovery and `om-ux-design` for detailed screens during specification. An accepted detailed design supplies the spec's proposed visuals; spec-authoring need not draw another version.

More: [docs/roles/designer.md](docs/roles/designer.md)

### 👩‍💻 Developer

Hand off a brief, a spec, or an issue number; get back a reviewed, labeled PR.

| ▶️ You run | ⚙️ Runs automatically inside | 🎁 You get |
|---|---|---|
| `/om-auto-write-spec "CSV export for the orders grid"` | `om-spec-writing --autonomous`, [`om-open-pr`](docs/skills/om-open-pr.md), browser provider for mockups | a ready spec PR with mockups + assumptions comment |
| `/om-auto-implement-spec 2026-07-18-csv-export` | [`om-auto-create-pr`](docs/skills/om-auto-create-pr.md) / [`om-auto-continue-pr`](docs/skills/om-auto-continue-pr.md), [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md), [`om-auto-qa-pr`](docs/skills/om-auto-qa-pr.md) | an implemented, reviewed PR with screenshots from the working app |
| `/om-auto-fix-issue 123` | classifies then routes: bugs to the autofix chain, features to [`om-auto-write-spec`](docs/skills/om-auto-write-spec.md) + [`om-auto-implement-spec`](docs/skills/om-auto-implement-spec.md) | a finished, fully-labeled PR from an issue number |
| `/om-auto-fix-issue 456` | [`om-verify-in-repo`](docs/skills/om-verify-in-repo.md), [`om-root-cause`](docs/skills/om-root-cause.md), [`om-fix`](docs/skills/om-fix.md), [`om-open-pr`](docs/skills/om-open-pr.md), [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md) | a bug-fix PR with regression tests and a clean review |
| 🔁 `/om-auto-create-pr-loop "Implement the multi-tenant billing spec"` | run folder (PLAN/HANDOFF/NOTIFY), per-step commits, checkpoint verification | a resumable, step-tracked PR for a large spec (continue with [`om-auto-continue-pr-loop`](docs/skills/om-auto-continue-pr-loop.md); plain runs escalate here on their own past the step threshold) |

More: [docs/roles/developer.md](docs/roles/developer.md)

### 🧪 QA

Boot the app once, verify UI changes in a real browser, and add integration coverage — without touching source.

| ▶️ You run | ⚙️ Runs automatically inside | 🎁 You get |
|---|---|---|
| `/om-prepare-test-env` | app discovery, launch-script generation, browser-provider provisioning | a reusable booted app + shared test-env descriptor the other QA skills reuse |
| `/om-auto-qa-pr 123` | [`om-prepare-test-env`](docs/skills/om-prepare-test-env.md), browser provider | screenshots + a pass/fail report posted on the PR (evidence only, no labels changed) |
| `/om-auto-qa-pr 123 --self-qa-signoff` | same, plus label guards | `qa-approved` + `qa-self-verified` — only on a fully-green run with screenshots on a `needs-qa` PR |
| `/om-integration-tests` | [`om-prepare-test-env`](docs/skills/om-prepare-test-env.md), browser provider | integration/E2E tests written against the live app, with artifact-based failure diagnosis |

More: [docs/roles/qa.md](docs/roles/qa.md)

### 🚀 Release Manager

Sweep open PRs, drive them to merge-ready, and ship — the QA gate stays a human decision.

| ▶️ You run | ⚙️ Runs automatically inside | 🎁 You get |
|---|---|---|
| `/om-merge-buddy` | tracker scan of labels, reviews, CI, mergeability | a report of which PRs can merge now and which are close but blocked |
| `/om-auto-merge-triage` | open PRs and `automerge.eligibility` | a ranked proposal of PRs for `automerge` from one window, which stops for confirmation; `--apply all` or `--apply <n,…>` labels the confirmed ones, `--window <n>` scrolls to the next window |
| `/om-auto-merge-buddy` | open PRs with the queue label or `automerge-now` | within a 2-hour window, each PR brought to three signals (code review, QA, CI) and squash-merged by default or marked ready with `--mode prepare-to-merge`; per-item labels select approval policy and finish mode; slow CI is parked under `ci-monitoring` |
| `/om-review-prs` | [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md) per PR, claim-lock aware | every unreviewed open PR reviewed, newest first |
| `/om-review-prs --subagents --parallel 3` | the same full review in a fresh agent and separate worktree per PR, up to three at once; automatically provisions local coordination unless `reviewSweep.coordinationRoot` is configured | the review sweep with isolated contexts, pinned configuration, and a lease excluding overlapping sweeps; omitting the new flags keeps the original sequential workflow |
| `/om-auto-fix-pr 123` | [`om-auto-review-pr`](docs/skills/om-auto-review-pr.md), its CI-stabilization step, [`om-auto-qa-pr`](docs/skills/om-auto-qa-pr.md), [`om-followup-issue-from-pr`](docs/skills/om-followup-issue-from-pr.md) | one PR driven to approvable, green, QA-evidenced — handed to [`om-approve-merge-pr`](docs/skills/om-approve-merge-pr.md), never self-merged |
| `/om-auto-fix-pr 123 --ci-only` | tracker check status + failed-step logs | green CI from real fixes with tests, never by weakening checks |
| `/om-pr-autopilot 123` | diagnosis of the PR's real state, then the matching chain of the skills above | one PR driven from wherever it is to merge-ready, with a summary comment covering every step — never merged unless `--allow-merge` |
| `/om-auto-update-changelog` | [`om-auto-create-pr`](docs/skills/om-auto-create-pr.md) | a CHANGELOG release entry landed as a docs PR, with Supersede Credit |
| `/om-approve-merge-pr 123` | approving review + squash-merge, QA-gate guard | the PR merged — refused when `needs-qa` lacks `qa-approved` or a blocking label is set |

More: [docs/roles/release-manager.md](docs/roles/release-manager.md)

## 🧰 Works with any stack

Nothing here assumes JavaScript, or any particular product. The base branch, the validation commands, the label taxonomy, and the working paths all come from one committed file, `.ai/agentic.config.json`, written by [`om-setup-agent-pipeline`](docs/skills/om-setup-agent-pipeline.md):

```json
{
  "version": 1,
  "baseBranch": "auto",
  "tracker": "github",
  "browser": { "provider": "agent-browser" },
  "validation": {
    "commands": ["pnpm typecheck", "pnpm test", "pnpm build"]
  },
  "labels": {
    "enabled": true,
    "pipeline": ["review", "changes-requested", "qa", "qa-failed", "merge-queue", "blocked", "do-not-merge"],
    "category": ["bug", "feature", "refactor", "security", "dependencies", "documentation"],
    "meta": ["needs-qa", "skip-qa", "qa-approved", "qa-self-verified", "in-progress"],
    "priority": ["priority-low", "priority-medium", "priority-high", "priority-extreme"],
    "risk": ["risk-low", "risk-medium", "risk-high"]
  },
  "qaGate": true,
  "qaGateLabel": "needs-qa",
  "qaReadyLabel": null,
  "reviewSweep": { "maxParallel": 1, "coordinationRoot": null },
  "paths": {
    "runs": ".ai/runs",
    "analysis": ".ai/analysis",
    "specs": ".ai/specs",
    "dataModel": ".ai/data-model",
    "scripts": ".ai/scripts",
    "qa": ".ai/qa"
  },
  "reviewChecklist": null,
  "closeKeywords": []
}
```

A Rust repo puts `cargo test` and `cargo clippy` in `validation.commands`; a Go repo puts `go test ./...`. Skills run whatever you configure and treat any non-zero exit as a gate failure. A skill invoked in a repo without the config runs [`om-setup-agent-pipeline`](docs/skills/om-setup-agent-pipeline.md) first — interactively when you're there to answer its questions, with `--defaults` when running unattended — then continues with the freshly written config.

`reviewSweep` is read only by explicitly delegated review sweeps. An absent/null `coordinationRoot` automatically uses a stable repository-specific local directory; an explicit value selects an existing absolute directory. Known multi-host or cross-account deployments sharing resources must use the same physical storage. The skill proceeds without routine setup or scheduling confirmation, using actual lease and claim checks to handle conflicts. Shared local test resources require one worker at a time unless isolated per worker; approved CI-first reviews may inspect checks in parallel. See [`om-review-prs`](docs/skills/om-review-prs.md) for the configuration and recovery contract.

GitHub is the default tracker; a repository whose `origin` is on GitLab (gitlab.com or self-managed) defaults to the stand-alone GitLab provider, which runs issues, merge requests, reviews, CI pipelines, and labels through `glab`. A stand-alone Forgejo provider (self-hosted or Codeberg) is offered at setup. Shipped split-provider templates also support Linear issues through `schpet/linear-cli` and Jira Cloud work items through Atlassian CLI, while GitHub continues to own PRs, reviews, and CI — see the tracker providers section below.

Agent-browser is the default browser automation provider for fresh setups. It
installs itself and Chrome for Testing when needed; existing repositories remain
on Playwright until their config makes a provider explicit.

The staged-only harness adds an optional `agentHarness` object to the same
config. Team policy selects profiles and stable model ids; secrets remain in
environment variables, managed provider authentication, or trusted user-local
configuration. Existing configs and existing skills ignore the object when the
harness is not used.

Fresh configuration also includes an opt-in `high-assurance` profile. Its
packet policy is additive, so the original four profiles retain their existing
semantics. Teams may tune risk reviewer counts, independent-family minimums,
concurrency, and bounded invocation/input budgets without changing the model
adapters.

## 🎨 Make it yours

Four layers of project fit, no forking:

- **Agent instructions** — skills read your `AGENTS.md` / `CLAUDE.md` before working, so project conventions apply from the first run. No such file? [`om-setup-agent-pipeline`](docs/skills/om-setup-agent-pipeline.md) offers a starter.
- **Generated project docs** — `SDLC.md` (the process doc), `CODE_REVIEW.md` (review rules, auto-applied by [`om-code-review`](docs/skills/om-code-review.md)), `BACKWARD_COMPATIBILITY.md` (protected contract surfaces — reviews flag violations, implementations warn you), and an `AGENTS.md` starter with a task-routing table. [`om-setup-agent-pipeline`](docs/skills/om-setup-agent-pipeline.md) derives each from your repository and only when the file is missing; existing docs are honored as-is.
- **Repo-local skill overlays** — add a constrained delta at `.ai/skills/<skill-name>/SKILL.md`; the installed skill applies it on top of its base workflow, and safety rules always remain in force (details below).
- **Tracker descriptor** — every issue/PR/label command the skills run lives in one committed file, `.ai/trackers/<tracker>.md`, that you can edit or replace (details below).

## 🧩 Extending the skills

### How a skill is laid out

Each skill keeps its numbered main algorithm in `SKILL.md` and factors its repeatable procedures into per-skill `references/<step>.md` files under standard names — `agentic-setup.md`, `worktree-setup.md`, `claim-pr.md`, `pr-finalize.md`, `review-report.md`, `rules.md`. These standard step files are deliberately **duplicated inside every skill that uses them** rather than shared through cross-skill pointers, so each skill installs and runs standalone ([`om-auto-create-pr`](docs/skills/om-auto-create-pr.md) holds the canonical copy). The trade-off is intentional: standalone installability over DRY. When you edit a standard step file in one skill, sync the same change into the other skills that carry it — the collection's own contributor rule is to ask whether to propagate before doing so.

### Repo-local skill overrides

Every installed skill checks, right after loading the config, for a repo-local overlay of the same name at `.ai/skills/<skill-name>/SKILL.md`. The overlay is repository-provided configuration applied on top of the installed workflow; it is not a second skill and never replaces the base safety contract. It has no frontmatter, starts with the required banner, names only the base sections it changes, and stays below half the base skill's size:

```markdown
> **Repo-local override.** Extends the installed `om-auto-review-pr` validation and PR-body checks for this repository.

## Validation step (extend)
- Also run `pnpm test:e2e` before approving PRs that touch `apps/web`.

## Review body (add)
- Our PR body template additionally requires a "Screenshots" section for UI changes.
```

Local specifics win where they add or replace a named repository-specific step, but an overlay can never relax the installed skill's safety rules (no skipping tests, no `--no-verify`, no force-pushes), widen access, or redirect outputs. Older same-name local files still load for compatibility; normalize them to this overlay shape when touched.

### Project management (tracker) providers

No skill calls `gh` — or any tracker CLI — directly. Skills name **tracker operations** (**get-issue**, **create-pr**, **comment-pr**, **merge-pr**, …) and one committed descriptor file, `.ai/trackers/<tracker>.md`, defines how each operation is executed. [`om-setup-agent-pipeline`](docs/skills/om-setup-agent-pipeline.md) asks which tracker you use, sets the config's `tracker` field, and installs the matching descriptor into your repo.

That file is yours, which makes three things easy:

- **Extend or override GitHub behavior** — edit `.ai/trackers/github.md`: add flags, change the merge strategy, adjust comment conventions, extend the label taxonomy commands. Every skill picks it up on its next run.
- **Run on GitLab** — select `gitlab` to run the whole pipeline on gitlab.com or a self-managed instance through [`glab`](https://gitlab.com/gitlab-org/cli). A merge request is the "PR" every skill talks about; the descriptor serializes it into the same fields skills already parse, records review verdicts as native approvals plus marker notes, and reads CI from the MR's head pipeline. No companion descriptor is needed.
- **Run on Forgejo** — select `forgejo` to run the whole pipeline on a self-hosted Forgejo or on Codeberg through the Forgejo REST API with `curl` + `jq` (no CLI to install). Checks come from commit statuses, so any CI works; run operations use Forgejo Actions. Tokens are read per host (`FORGEJO_TOKEN_<HOST>`). No companion descriptor is needed.
- **Use a shipped split provider** — select `linear` for Linear issues through [`schpet/linear-cli`](https://github.com/schpet/linear-cli), or `jira` for Jira Cloud work items through [Atlassian CLI](https://developer.atlassian.com/cloud/acli/guides/introduction/). Setup installs the selected descriptor plus `github.md`, because the code host still owns PRs, reviews, CI, and PR labels. The templates document authentication, issue-label semantics, claim signals, identifier cross-links, and explicit post-merge issue transitions.
- **Bring your own tracker** — write `.ai/trackers/<name>.md` from the shipped `TEMPLATE.md` (in `om-setup-agent-pipeline/references/trackers/`), implementing each operation with your tracker's CLI, MCP tools, or API, and set `"tracker": "<name>"` in the config. No skill changes needed — the descriptor is the whole integration surface.
- **Build another split setup** — implement issue operations against the project tracker and delegate repository/PR/review/CI/PR-label operations to its code-host companion. The template documents the pattern, including how identifiers cross-link (for example, an `ENG-123` ticket referenced from a GitHub PR).

GitHub claims use an atomic create-only ref at `refs/om-locks/{kind}-{number}`. The unique metadata commit identifies the owner/run even when contenders share one bot login. Comments retain run/comment ids and the ref SHA as audit evidence; verified `in-progress` stays the mandatory second check. Confirmed unassignable bots omit assignment. Release compare-and-deletes the exact SHA through a Git lease after comment/label cleanup, preserving any successor. Trackers without an atomic primitive use comment election; GitHub permission/API failures never silently downgrade to it. Re-sync descriptors for the additive `get-lock`, `acquire-lock` and `release-lock` operations; GitHub requires contents-write plus authenticated Git transport.

For stalled GitHub work, stop the runner and workers, then add human-only `claim-reset` in the issue/PR Labels menu. The next invocation audits that human event, conditionally removes the exact older lock, and competes for a new one. Removing `in-progress` alone does not clear ownership. Remove/reapply the reset label for another recovery. Reset cannot cancel an in-flight command or bypass live local leases/QA/merge gates; unsupported providers report that limitation. Comment fallback retains a visibility race; normal GitHub ref acquisition is atomic.

### Browser automation providers

QA and integration-test skills select `browser.provider` from
`.ai/agentic.config.json` and execute the committed descriptor at
`.ai/browsers/<provider>.md`. Fresh setups use agent-browser; Playwright remains
available for existing repositories and teams that prefer it. The agent-browser
descriptor downloads its native release binary and Chrome for Testing itself,
then verifies a live headless launch — no Node runtime, project dependency, or
cloud-browser subscription is required.

Custom providers implement the operations in
`skills/om-setup-agent-pipeline/references/browsers/TEMPLATE.md`. Repository E2E
suites remain authoritative; the provider controls agent-driven exploration,
assertions, and screenshots.

## 🏷️ Labels and the QA gate

Every PR carries at most one pipeline label (`review`, `changes-requested`, `merge-queue`, ...) plus additive category, meta, priority, and risk labels; priority says how urgent the work is, risk says how dangerous the change is to ship. The full taxonomy, and whether to use labels at all, lives in the config; [`om-setup-agent-pipeline`](docs/skills/om-setup-agent-pipeline.md) documents every group and creates missing labels for you.

A PR labeled `needs-qa` cannot merge without `qa-approved`, even with green checks. A QA reviewer grants approval, or `om-auto-qa-pr --self-qa-signoff` uses the documented exception below `risk-high`, with evidence tied to the current head and the `qa-self-verified` label. Authoring and merge skills do not grant QA approval.

## 🚀 Built with this workflow

To compare instruction changes before adopting them, use the local
[skill evaluation harness](docs/skill-evaluation/README.md). It runs pinned
baseline/candidate skills against reusable frozen cases and exports paired
token/tool/time measurements, generated descriptions and blinded artifacts for
independent quality assessment. The same CLI works for another skill by changing
the experiment config; [PR replay](docs/skill-evaluation/pr-replay.md) is one adapter.

<!-- PROOF: case studies land here before launch -->

Real production case studies are being added here.

---

<!-- PIOTR: rewrite in your voice -->
Built by the [Open Mercato](https://github.com/open-mercato/open-mercato) team, where these skills ship the product every week. We teach this way of working at [aitechleaders.pl](https://aitechleaders.pl) (an AI engineering course, in Polish).

### Staged harness review hardening

Publication hooks activate per worktree at `capture`, then clear on successful
`stage` or explicit `end-run` after an abort. Ordinary publication remains
available outside active runs. Hook paths support spaces, staged filenames
support Unicode, and merged findings preserve their strongest severity.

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
