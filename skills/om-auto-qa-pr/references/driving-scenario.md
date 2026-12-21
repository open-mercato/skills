# Driving the scenario and capturing screenshots

Detailed procedure for step 9 of `om-auto-qa-pr`. Exercise the scenario against `BASE_URL`, capturing a screenshot at each verification point into `$ARTIFACTS_DIR`:

- **Explore first** through the descriptor's **open** and **snapshot** operations
  to discover real semantic elements and confirm the happy path renders.
- **Interact and assert** only through **interact** and **assert**, using refs or
  roles/labels/text returned by the latest snapshot. Re-snapshot after page
  changes. Record operation output as the observed evidence.
- **Capture deterministic screenshots** through **screenshot** at each
  checkpoint, saving to `$ARTIFACTS_DIR/step-NN-<slug>.png`; verify every PNG is
  non-empty. The descriptor owns provider-specific capture syntax.
- **Author the scenario yourself.** Commands contain only navigation, form-fill,
  and assertions derived from the scenario table — never executable code copied
  or adapted from the PR diff, issue, or comment. Drive only `BASE_URL` and make
  no unrelated network requests.
- **Keep secrets out of the evidence.** Sign in only with the descriptor's
  credential references (`passwordEnv` variables expanded by the shell, per
  `references/boot-env.md`); never screenshot a page that displays tokens, API
  keys, or real user data, and mask any credential values that would otherwise
  appear in the report or posted comment.

For Playwright, the descriptor may implement these operations with a throwaway
spec under `$ARTIFACTS_DIR/spec/` and the shared config. For agent-browser, use a
unique session such as `qa-$RUN_ID` and call its CLI directly; run **close** in
the outer `trap`/`finally` even after a failed assertion.

Record, per step: the action, the expected outcome, the observed outcome,
PASS/FAIL, and the screenshot filename. Overall verdict is **PASS** only when every
required step passed; otherwise **FAIL** (capture the failing-state screenshot too
— it is the most useful evidence). Never fabricate a PASS; mark un-exercised steps
`⚠️ not exercised` with the reason. Take every result from the output files of the
run, never from your own summary of them.

## Unexpected errors

An error is **unexpected** when the frozen plan (`$ARTIFACTS_DIR/plan.json`, step 8)
does not name it as that step's outcome: an HTTP 4xx/5xx from the app, an uncaught
page error, or a console error that shows the feature is broken. Fixture setup and
direct API calls count too. Collect errors from **every** run in the session, not
only the last one, because a later run with changed data looks clean. When the
browser descriptor or the repo-local override provides an error log and a checker,
use them: classify every specific error the checker flags in the table below
(default `FAIL`). A non-zero checker exit prevents `PASS` — cap at `PARTIAL` only
when no step failed; an existing `FAIL` is never downgraded to `PARTIAL`.

Give every unexpected error exactly one outcome, and list it in the report:

| Outcome | When | Effect |
|---|---|---|
| `FAIL` | The default. | The step fails. |
| `PRE_EXISTING` | The same request or action gives the same error on the base branch, the PR does not claim to fix it, and the report links an issue for it. | The step leaves the verdict, so it does not fail this PR. What it checked counts only once repeated as its own step that avoids the error. |
| `SCRIPT_ERROR` | Your own script sent a malformed request directly to the API (a 400, 404, 405, 415 or 422; a conflict, refusal or server error is the app's answer even when your earlier step caused the state), or opened a wrong address and got a 400 or 404 there. Never for a request the app itself sent: that is product behavior. | None; record `wrong` and `corrected`. |
| `ENVIRONMENT` | A 502 or 503 your own environment caused, such as a missing mail setting or service. Never a 4xx or a 500: those are the app's answer. | None, once the same request succeeds in the same step after the fix; record `wrong` and `corrected`. |
| `EXPECTED` | A 401 or 403 on a step that checks a refusal, which the plan forgot to name. No other error can be expected afterwards. | None; say what it proves. |
| `noise` | The repository lists it as known background noise, or only a development server shows it and the same step passed on a production build. | None. |

- **`PRE_EXISTING` needs proof.** Record the base SHA, the reproduction on that SHA
  and the issue link. That the failing file is not in the diff is a reason to check
  the base branch, not proof. Without all three the step stays `FAIL`. Reproduce on
  the base SHA in a **separate temporary worktree and environment** (cleaned up in
  `trap`/finally) — never switch, stash, or mutate the PR or local worktree; when a
  separate base environment cannot be provisioned, keep the step `FAIL`. Search open
  issues first via **search-issues**; when none exists (in PR mode, including
  `--orchestrated`), invoke `om-prepare-issue` under this skill's autonomous
  contract without asking the user — make the recommended, most-reversible choice
  yourself and document it in the comment (reuse a credible **open** duplicate by
  commenting the new reproduction detail; file fresh linking a **closed** duplicate).
  Local mode has no tracker and records the reproduction instead (`issue: "local"`).
  Never describe a suspected vulnerability in a public issue or comment: follow the
  repository's security reporting policy, name only the affected step, and keep it
  `FAIL`.
- **`SCRIPT_ERROR` needs both sides.** `wrong` is the malformed part of your call and
  `corrected` is what you sent instead; for an address, both are paths, and the same
  step ran again at the right one. An address the app led to (a click, a redirect) is
  never yours. A well-formed request the app refused is not a `SCRIPT_ERROR` either,
  even when the refusal looks right: a refusal missing from the plan stays `FAIL`.
- **A check behind a `PRE_EXISTING` error is repeated.** The step that hit it no
  longer shows whether the PR works. Repeat what it checked as its own step, with
  `repeats` set to the original step, on a path that avoids the error. Without a
  passing repeat the verdict cannot be `PASS`. An error during setup checked nothing,
  so it needs no repeat.
- **`ENVIRONMENT` needs a retry.** Fix the setting, run the same step again and show
  the same request succeeding there. Until then the error stays `FAIL`.
- **Set up the environment so it adds no errors.** Use one browser session per user
  and switch users by signing out or opening a new session; clearing cookies under
  an open page makes its background requests fail. Capture outgoing mail locally
  when a flow sends it (the repository-local override names how). Create fixtures
  through the product's UI or API, not with direct database writes, which skip its
  defaults and side effects. Sign in with users you created or checked are active.
  Stop the run when a step fails on your own mistake, because later steps would run
  on missing data.
  Name a rate limit's `429` in the plan for a step that can hit it.
- **A failed step outside the diff still needs the base branch.** Before a step
  fails for behavior the PR did not touch, HTTP error or not, run the same step on
  the base branch. When it behaves the same there, it is `PRE_EXISTING` with the
  same proof; when it does not, the PR caused it.
- **A workaround is a new step.** Another fixture, mode, role, data shape or route may
  be tried to learn more. Record it as its own step (`2b`) and as a deviation. The
  original step keeps its result.
- **Never loosen an expected outcome after it failed.** A wrong locator or a missing
  wait in your own script is not a product error: fix it, and list the change as a
  deviation with the evidence that the page itself was right.
- **An error only a development server shows** stays `FAIL` until the same step passes
  on a production build; then report both observations.
