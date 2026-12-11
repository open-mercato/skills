# Pipeline-label mechanics, priority/risk inference, and comment text (step 10)

The label machinery `om-auto-review-pr` uses in step 10: the `set_pipeline_label` helper's behavior, the category check, the priority/risk inference rules, and the suggested comment strings. The verdict→label decisions and QA safety rules live in the skill body.

## The `set_pipeline_label` helper

Pipeline-label transitions go through the `set_pipeline_label` helper (usage: `set_pipeline_label <prNumber> <newLabel>`), which is one of the label guards from the tracker descriptor — do not redefine it here. It operates over the pipeline group:

```bash
PIPELINE_LABELS="review changes-requested qa qa-failed merge-queue blocked do-not-merge"
```

When `LABELS_ENABLED` is not `true`, the guard skips the pipeline label change (log that labels are disabled in config).

The helper:

- adds `newLabel`
- removes every other pipeline label from the list above
- preserves category labels (`bug`, `feature`, `refactor`, `security`, `dependencies`, `documentation`), meta labels (`needs-qa`, `skip-qa`, `qa-approved`, `qa-self-verified`, `in-progress`, `ci-monitoring`), priority labels (`priority-low`, `priority-medium`, `priority-high`, `priority-extreme`), and risk labels (`risk-low`, `risk-medium`, `risk-high`)

Every label change is reflected in the **single consolidated `🏷️ label rationale` comment** (template below) — updated in place, never a new comment per change.

## Category label (verified and corrected on every review, when labels are enabled)

Category labels are what the changelog and generated release notes group a PR by, so every review makes them right before the verdict is posted — including fork PRs, whose authors usually cannot set labels.

1. Determine the expected category from the diff and the conventional title, using what the PR changes for users:

   | Change | Category |
   |---|---|
   | fixes a vulnerability, an auth or data-scoping flaw, or a vulnerable dependency | `security` |
   | `feat` — new capability or public API | `feature` |
   | `fix` — incorrect behavior corrected | `bug` |
   | `refactor`, `perf`, `test`, `ci`, `build`, `chore` with no user-visible behavior change | `refactor` |
   | `deps` / `chore(deps)` — dependency bumps | `dependencies` |
   | `docs` only | `documentation` |

   One category is the norm; `security` goes next to `bug` or `dependencies` when the change closes a vulnerability — keep it whenever it applies.
2. If the expected category is missing, add it through `apply_label`; if a present category is wrong, remove it with **unlabel-pr** (only when `LABELS_ENABLED`). Record the change and its reason as the category line of the label-rationale comment.
3. A category fix alone is never a finding and never changes the verdict; mention it in the report's material changes.
4. If the title does not read as a release-note line (a conventional title stating the user-visible effect), report a **nit** with a suggested title — renaming is the author's call.

## Priority label (always ensure exactly one, when labels are enabled)

- If the PR carries no priority label, infer one from the diff and the linked issue, apply it through the guard, and record the choice and reason in the label-rationale comment. Inference rule: outage, data loss, or a security incident → `priority-extreme`; security hardening, a release-blocking regression, or fixes touching auth/session/data-scoping/money/event-reliability → `priority-high`; ordinary bug or feature → `priority-medium`; cosmetic, docs, dependency bumps, or cleanup → `priority-low`.
- If the PR already has a priority label, keep it unless the review reveals the scope is clearly mis-rated (e.g. a "cleanup" PR that actually touches auth) — then adjust it and explain why in the comment.
- Priority is mutually exclusive: when changing it, remove the other three priority labels.

## Risk label (always ensure exactly one, when labels are enabled)

- If the PR carries no risk label, infer one from the diff and the linked issue, apply it through the guard, and record the choice and reason in the label-rationale comment. Inference rule: auth/session/data scoping/money, migrations or schema, encryption, event reliability, shared contract surfaces, or broad cross-cutting edits → `risk-high`; ordinary single-area change with tests → `risk-medium`; docs, dependency bumps, test-only, typo, or isolated cleanup → `risk-low`.
- If the PR already has a risk label, keep it unless the review reveals the scope is clearly mis-rated (e.g. a "docs" PR that actually changes a migration) — then adjust it and explain why in the comment. A `risk-high` rating still requires integration-level evidence for the touched area, which `om-code-review`'s risk-high evidence gate blocks without. Step 2a triage derives QA reasons from behavior; existing SDLC user-facing risk-high QA requirements and the self-QA exclusion (unless the base branch sets `qaSelfSignoffRiskHigh: true`) remain binding until their consumers are updated together.
- Risk is mutually exclusive: when changing it, remove the other two risk labels.

## The consolidated label-rationale comment

Exactly **one** marker-idempotent comment from this skill per PR describes the whole current label state: **one label per line**, each with its emoji from the map below and a full-sentence reason. On every transition (verdict change, priority/risk adjustment, re-review), find the `` 🤖 `om-auto-review-pr` — 🏷️ label rationale `` marker via **list-issue-comments** and rewrite that comment via **update-comment**; create it when absent. Never post an additional per-change comment (when the descriptor lacks **update-comment**, post a replacement stating it supersedes the previous rationale).

```markdown
🤖 `om-auto-review-pr` — 🏷️ label rationale

- 🚀 `merge-queue` — code review passed; the QA gate label (`qaGateLabel`, default `needs-qa`) stays on, so the QA-approval gate holds the merge until a QA reviewer adds `qa-approved`.
- 🧪 `needs-qa` — the change alters user-facing behavior that a human should exercise.
- 🐛 `bug` — {why this category fits, one full sentence; say so when this review corrected it}.
- 🔺 `priority-high` — {why this priority, one full sentence}.
- 🟡 `risk-medium` — {why this risk, one full sentence}.
```

Suggested per-line reasons: `review` — "this PR is ready for code review"; `changes-requested` — "review found actionable issues: {short list}"; `merge-queue` (no QA required) — "the required review gates passed and QA is not required (or `qa-approved` is already present)"; `blocked` — "progress depends on an external blocker: {which}"; `do-not-merge` — "this PR must not merge yet: {why}". Write them as full sentences with the concrete reason — never bare labels.

Label emoji map (decoration only — parsers key on the backticked label text): 🔍 `review` · ❌ `changes-requested` / `qa-failed` · 🧪 `qa` / `needs-qa` · 🚀 `merge-queue` · ⛔ `blocked` / `do-not-merge` · 🐛 `bug` · ✨ `feature` · ♻️ `refactor` · 🔒 `security` · 📦 `dependencies` · 📚 `documentation` · ⏭️ `skip-qa` · ✅ `qa-approved` · 📸 `qa-self-verified` · 🔥 `priority-extreme` · 🔺 `priority-high` · 🔹 `priority-medium` · 🔽 `priority-low` · ⚠️ `risk-high` · 🟡 `risk-medium` · 🟢 `risk-low` · 🤖 `in-progress` · ⏱️ `ci-monitoring`.
