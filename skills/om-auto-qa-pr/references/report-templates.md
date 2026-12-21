# Report templates

## Verification report artifacts (step 10)

The machine- and human-readable report artifacts `om-auto-qa-pr` writes
into `$ARTIFACTS_DIR` in every mode (step 10). These are the primary deliverable
in local mode and the source of the PR comment in PR mode.

`$ARTIFACTS_DIR/report.json`:

```json
{
  "runId": "<RUN_ID>",
  "mode": "pr | local",
  "target": { "prNumber": 1234, "title": "…", "branch": "…", "headSha": "…" },
  "verdict": "PASS | FAIL | PARTIAL",
  "environment": { "baseUrl": "…", "role": "…", "startedByThisRepo": true, "browserProvider": "agent-browser | playwright | custom" },
  "scenario": [
    { "step": 1, "priority": "P1", "action": "…", "expected": "…", "observed": "…", "result": "PASS", "screenshot": "step-01-…​.png" }
  ],
  "hasUiTest": false,
  "notes": ["…"]
}
```

`$ARTIFACTS_DIR/report.md` is the authoritative human evidence report, posted
once in PR mode. Retain each required scenario step with expected/observed
results and its screenshot. Keep the introduction short; the table is the
proof. Omit empty notes and repeated descriptions of the PR.

```markdown
## 📸 UI QA evidence — {verdict}

**Verdict:** {✅ PASS | ❌ FAIL | ⚠️ PARTIAL} — {changed behavior exercised and decisive observation or limit}.
**Verified:** {branch} @ {headSha (short)}; `{baseUrl}`, role `{role}`, browser `{provider}`.

| # / Priority | Route and action | Expected | Observed | Result / Evidence |
|--------------|------------------|----------|----------|-------------------|
| 1 / P1 | {route, setup, action} | {expected} | {observed} | {PASS / FAIL / not exercised; screenshot link} |

### 📸 Screenshots
![{screen and state; what this image proves}]({path or url})

### ⚠️ Not exercised
{Only meaningful coverage limits, including missing permissions, empty/error
states, or environmental blockers; say what remains to be checked.}
```

Never fabricate a PASS or omit a required failed/unexercised step to shorten the
report. Report only observations; redact secrets, tokens, `.env` content, and
non-demo credentials in text and screenshots. Omit unsafe screenshots and state
the limitation. The JSON schema above remains unchanged.

## Follow-up integration-test scenario (step 12)

Always run this coverage-gap gate across every meaningful changed behavior and
regression path in the PR — a new or existing browser/integration test that
covers only part of the diff (e.g., the happy path while leaving an error or
recovery branch untested) does **not** short-circuit it. Do **not** post a
follow-up comment automatically — evaluate whether any uncovered regression gap
remains after the PR's new/updated integration/E2E, unit, real-DB, and API tests
plus existing integration specs, and pick the cheapest effective outcome:

- **`skip`** — evidence shows every meaningful changed behavior and regression
  path is already covered (e.g., the PR's new integration/E2E tests cover all
  changed paths, a backend-only change is already covered by unit/real-DB/API
  tests and existing integration specs, or pure refactor/config/docs). Post
  **no** new PR comment and append the one-line skip reason to `report.json`
  `notes`. If an earlier run posted a `## 🧪 Follow-up:` comment that is now
  superseded, update it in place when the tracker supports comment updates
  (otherwise leave it untouched).
- **`extend-existing`** — an uncovered edge case or partial-coverage branch fits
  as an extra assertion in an existing integration spec (including one added or
  updated by this PR); name that spec and the exact assertion rather than
  proposing a new file.
- **`api-only`** — the gap is runtime HTTP, DI/registry, auth, or scoping
  wiring with no UI change; propose a lightweight API-only integration test
  (direct HTTP requests, no browser launch or UI login).
- **`browser-ui`** — the diff changed UI components, pages, client state, or
  fixed a browser-only regression not covered by existing specs; propose a
  focused browser test.

Only when the outcome is `extend-existing`, `api-only`, or `browser-ui`: post
one follow-up comment in PR mode (or update an existing comment matching the
stable `## 🧪 Follow-up:` prefix in place when the tracker supports it), or
append it to `report.md` locally. Link the evidence report; do not repeat its
scenario table. Scope the proposal strictly to the **uncovered delta from this
PR** (never copy unrelated manual-QA walkthrough steps such as generic
role-denial or mobile-viewport checks into it), and preserve only the fixtures,
steps, assertions, and teardown needed for that delta.

```markdown
## 🧪 Follow-up: add an integration test

**Layer:** `{extend-existing | api-only | browser-ui}`
**Uncovered gap:** {one sentence naming the regression not caught by existing unit/DB/integration tests}.
{If extend-existing: target existing spec path; otherwise target module/test location.}

Automate the uncovered delta from [this verified scenario]({evidence link}) with `om-integration-tests`:
{minimal fixtures to create}, {specific steps/requests}, and {specific assertions}.
Delete every fixture during teardown. {Any additional uncovered case the run could not exercise}.
```

## Final run report (step 14)

Aim for 3–6 lines plus PR/Issue references. Give outcome, evidence, limitation,
and next action; omit inapplicable fields and routine environment/label details.

```markdown
📸 `om-auto-qa-pr`: {PASS | FAIL | PARTIAL} — {behavior verified and result or blocker}.
Evidence: {PR comment link or local artifacts path}.
{Required coverage left, missing automated-test follow-up, or next QA action}.
{If requested: QA sign-off/failure applied and the evidence that justified it}.
```

Evidence-only runs do not grant QA approval. State that distinction when a
reader could mistake PASS for merge approval. Never duplicate the scenario
or label-rationale comment in the final reply.
