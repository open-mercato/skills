# QA package: the batch PR description (`--cut`, C4)

The package tells QA, per PR, what changed, which area to check, how risky
it is and how to start testing. It is rendered by
`scripts/render-package.mjs`, a pure function of its input: the same PRs,
labels and comments always give the same text, whoever cuts the batch.
Do not hand-edit the rendered sections; fix the input or the rules here.

## Run it

```bash
node scripts/classify-batch.mjs < input.json > classified.json
jq -n --slurpfile in input.json --slurpfile c classified.json \
  --argjson batch "$BATCH_JSON" \
  '{config: $in[0].config, prs: $in[0].prs, classification: $c[0], batch: $batch}' \
  | node scripts/render-package.mjs > package.md
```

`input.json` is the classifier input from `references/checklist.md` plus the
per-PR fields of `references/cut.md` C4. `BATCH_JSON`:

```json
{
  "name": "<batch branch>", "date": "<BATCH_ID: YYYY-MM-DD[-N]>",
  "baseBranch": "<base>", "baseSha": "<TO, 40 hex>", "from": "<FROM, 40 hex>",
  "fromNote": "<one sentence: which C3 source, and for source 3 the previous batch, its merge commit and cut base>",
  "stabilizer": "<login>", "recordPath": "<record path>", "greenTag": "<green prefix><date>",
  "openBlockers": [{ "number": 1, "title": "..." }],
  "excluded": [{ "number": 2, "reason": "earlier batch; its PRs were tested there" }],
  "unmapped": [{ "sha": "<40 hex>", "subject": "..." }],
  "unavailable": [3]
}
```

Also write the same package to `$QA_DIR/batches/<batch-slug>/checklist.md`
so the tester-side run and `om-qa-buddy` can start from it.

## Rules the renderer applies

| Field | Source, in order |
|---|---|
| Part | Classifier bucket: `gateMissed` + `batchCheck` → ⚠️ Must test; `candidates` → 🔍 Spot check, except a PR whose only reason is the residual "agent judgment" → Optional; `coveredHuman`, `coveredAuto`; `noManualQa` + `stabilization` + `otherBase` → CI + smoke only. |
| Area | The classifier's first path area (module, then package, then top directory); none (docs and tooling only) → `tooling / docs`. |
| Risk / priority | The PR's `risk-*` / `priority-*` label; none → `unset` (ranked as medium). |
| 👤 | The PR carries the human QA gate label (`qaGateLabel` when it is not `needs-qa`). |
| 🗄 migration | A changed file matches `qaBatch.migrationPaths` (default `**/migrations/**`); listed again under Migrations so the smoke checks they applied. |
| What changed | First paragraph of the PR body section headed Summary / What changes / What changed / Changes / Description / Why / Overview / Goal / Context / Motivation / TL;DR, else of the body's first non-testing section; markdown stripped, 240 characters. None → "no description; read the diff". |
| Test steps | The review automation's QA instructions comment (link, P0 count, first P0 step); else the first item of a body section headed Test / Tests / Testing / Test plan / How to test / QA / Validation / Verification / Manual QA / Steps to verify; else "none written". Never invented. |
| Headings | Compared case-insensitively after dropping leading emoji, numbering and punctuation (`## 🧪 Validation`, `### 2. Tests`); plurals match. A heading matching both lists counts as test steps. |
| Mentions | `@login` in titles and body text is rendered as code (`` `@login` ``) so the package pings nobody; authors are listed without `@`. |
| Why | The classifier's reasons, verbatim. |

Order: must test and spot check are grouped by area; areas with the
riskiest PR first, then larger areas, then by name; inside an area risk
(high → low), then priority (extreme → low), then PR number. Top risks are
the high-risk or extreme-priority must-test and spot-check PRs, at most 10.
More than 15 must-test PRs → the package says to split them across QA
sessions on this batch.

Size: the description must stay under the host's body limit (default
60 000 characters, `maxChars` in the input). Over it, the renderer drops
the per-PR detail from spot checks, then collapses the all-PRs list to
numbers per part; must-test detail is never dropped. Still too long → it
fails; post the package as the batch checklist file and link it.

The tester-side run (`{target}` / `--start`) re-classifies from live data
and applies the agent judgment on spot checks in `references/checklist.md`;
the package is the deterministic starting point, not the verdict.
