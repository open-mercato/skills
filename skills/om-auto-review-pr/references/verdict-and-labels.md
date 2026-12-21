# Verdict submission, label transitions, and author handoff

Detailed procedure for step 10 of `om-auto-review-pr`. The authoritative label invariants also live in the skill's **Rules** section; this file is the step-by-step mechanics.

## Submit the verdict

Apply the `om-code-review` severity rules to the current head. Require changes for outstanding blockers and majors that need a fix, including inherited findings, conflicts, and failing required checks. Honor any stricter repository severity rules. Keep required human-only decisions, waivers, and independent approvals visible as merge gates.

Use **review-pr** for an approving verdict or an actionable request for changes. When a human decision prevents an approving verdict and no actionable changes remain, use **comment-pr** to name the gate and report `BLOCKED` in the completion and final reports. Use the existing `outcome=blocked` in orchestrated mode. When automatic review passes and only independent approval is pending, submit the automatic review evidence normally and report the pending approval. The orchestrator evaluates its own independent approval policy. Leave other reviewers' native reviews in place.

Post the concise `om-code-review` report as the authoritative review body.
Keep Verdict, Summary, severity fields, every actionable finding, and the
per-command Validation Gate table. Direction/scope questions remain separate
from verified defects. Omit empty sections and passing checklists. A re-review
leads with the delta and the disposition of earlier findings; later comments
link the review rather than reproducing it.

## Label mechanics

Every label mutation goes through the label guards from the tracker descriptor: additions via `apply_label` (missing labels degrade to a logged skip), removals only when `LABELS_ENABLED` is `true`. When `labels.enabled` is `false`, skip every label operation in this step and say so in the completion comment and report.

Pipeline labels: `review`, `changes-requested`, `qa`, `qa-failed`, `merge-queue`, `blocked`, `do-not-merge`.

Keep `in-progress` separate from the pipeline-state helper. It is a lock, not a workflow state.

Pipeline-label transitions go through the `set_pipeline_label` helper (usage: `set_pipeline_label <prNumber> <newLabel>`), one of the label guards from the tracker descriptor — do not redefine it here; its exact behavior is in `references/label-transitions.md`. Every applied label has one concise sentence in the single consolidated `🏷️ label rationale` comment, updated in place via **update-comment** — never repeat the label set in other reports or add a comment per change (template: `references/label-transitions.md`).

Label rules:

- If the PR has no pipeline label when review starts, set `review` before continuing so the state machine is explicit.
- Use `changes-requested` while a required change remains outstanding. Confirm resolution against the current diff and review evidence. An empty thread list or green CI alone is insufficient to establish resolution, and missing evidence for a previous request leaves it outstanding.
- As soon as no required changes remain, replace stale `changes-requested` using `set_pipeline_label`. Use `review` while a human decision or effective approval is pending, including while submitting a new approval. Use `merge-queue` once an effective approval and the repository's other review gates are verified for the current head. Pending CI alone never delays either transition. Keep `needs-qa` when present. Required CI and QA still govern the actual merge.
- Before changing a stale label, verify the live head and the review evidence again. Preserve human-owned pipeline states such as `qa`, `qa-failed`, `blocked`, and `do-not-merge`. In orchestrated mode report the disposition to the label owner.
- Verify the destination label exists before calling the pipeline guard. If `review` is missing and only a stale `changes-requested` needs clearing, use the guarded **unlabel-pr** on that label alone and report the missing destination.
- **Human-QA gate label.** The QA lane, including the human lane `HUMAN_QA_LABEL` (`qaGateLabel` when it names a label other than `needs-qa`), is decided by the step 2a triage: `references/qa-triage.md`. Honor human-verdict precedence and orchestrator label ownership from that reference. Apply what it decided, record its reasons in the label-rationale comment, never remove a human lane a human or an earlier triage applied, and never apply or remove `qaReadyLabel`.
- **Never set the `qa` pipeline label from this skill.** `qa` means "manual QA is in progress" and is applied **manually by a QA reviewer** when they pick the PR up to test it. This skill only requests QA with the `needs-qa` meta label; it never sets, moves to, or removes `qa`.
- **Never apply `qa-approved` based on reading the diff** — code-review approval is not QA approval. `qa-approved` is earned only by manual QA (by a QA reviewer, or by an engineer via the self-QA exception). Until it lands, a `needs-qa` PR sits in `merge-queue` blocked by the QA-approval gate whenever `qaGate` is on.
- Never leave `review`, `changes-requested`, `qa`, `qa-failed`, and `merge-queue` on the same PR together.

Category labels (verified on every review, when labels are enabled): determine the expected category from the diff and title, add a missing one and remove a wrong one, and record it in the label-rationale comment. A category fix is never a finding and never changes the verdict; a title that does not read as a release-note line is a nit with a suggested title. Change → category table and steps: `references/label-transitions.md`.

Priority and risk labels (always ensure exactly one of each, when labels are enabled): infer and apply one when missing, keep the existing one unless the review shows it is clearly mis-rated, and remove the siblings when changing it. The full priority/risk inference rules and the suggested comment strings for every label live in `references/label-transitions.md`.

## Author handoff on `changes-requested`

When the verdict is `changes-requested`, reassign the PR back to the original PR author after the review and pipeline label are posted, unless the author is the current reviewer, a bot account, or otherwise unavailable.

Flow — `PR_AUTHOR` is the author login already captured by the step 2 **get-pr** (the author does not change between steps); no re-fetch is needed. If `PR_AUTHOR` is non-empty and differs from `$CURRENT_USER`:

1. **unassign-pr**: remove `$CURRENT_USER` from `{prNumber}`'s assignees.
2. **assign-pr**: add `$PR_AUTHOR` as the assignee.
3. Post the handoff comment via **comment-pr** (preserving multi-line formatting):

```markdown
@{PR_AUTHOR}, {concrete change needed; link the review}. Push the update and re-request review.
```

Rules:

- Do this for every `changes-requested` outcome, including verdicts driven by merge conflicts or failing required checks and the duplicate/already-merged early exit.
- If the author cannot be assigned (bot/deleted account/permission issue), keep the current assignee and leave the same handoff comment without the reassignment claim.
- Keep the handoff separate from a label-rationale comment when both are needed; link the findings rather than repeating them.

## Reconcile a recovered CI-only blocker

During step 13, if all recorded CI blockers are now verified clear and no other requested change remains, refresh the review evidence and apply the same label rules on the unchanged head. An outstanding human gate still routes to `review`. Before any late CI label correction, verify the PR is open and the head, review disposition, and label still match this run's evidence. If a newer run owns the PR or took over monitoring, report this run's CI result without changing its pipeline or monitoring state. Update the label rationale whenever this run changes the pipeline label.
