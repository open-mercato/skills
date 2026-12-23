# om-auto-implement-spec

> 🤖 Autonomous — runs end-to-end without supervision

Takes an existing spec and returns an implemented, code-reviewed, UI-verified, ready PR with screenshots of the working app in its comments. It resolves the spec by path, name, linked issue, or spec-PR number (stopping cleanly with candidate suggestions when not found), never implements on the spec PR (it stays design-only) and opens or resumes a separate implementation PR that references it, then delegates the actual implementation to the create/continue engine before running the review loop and UI verification. When the spec carries a Delta, the implementation PR first freezes each changed behavior with a characterization test, then archives the Delta into the living capability specs under `.ai/specs/capabilities/`, so they change in the same merge as the code. It is deliberately thin — resolution and routing only. Use it for "implement the spec X" or "build spec from issue 123".

## Parameters

| Parameter | Required | Description |
|---|---|---|
| `{spec}` | Yes | The spec to implement: a repo-relative path, a spec name/slug, an issue id whose body links a spec, or a spec-PR number. |
| `{repo}` | No | `owner/name`; inferred from the git remote when omitted. |
| `--no-ui` | No | Skip end-of-run UI verification even when the change is user-facing. |
| `--loop` | No | Forwarded verbatim to `om-auto-create-pr` on a fresh run, which then hands off to the loop engine immediately; never re-routes an existing run. |
| `--force` | No | Bypass claim-conflict checks (passed through to the engine skill). |

## Works with

Leaves the design-only spec PR that [om-auto-write-spec](om-auto-write-spec.md) may already have opened untouched: it opens or resumes one implementation PR that references the spec PR, never a second implementation PR, and ends with the `PR:` / `Spec:` chaining reference lines. It delegates implementation to [om-auto-create-pr](om-auto-create-pr.md) (fresh runs — the engine self-routes to [om-auto-create-pr-loop](om-auto-create-pr-loop.md) for long plans) or [om-auto-continue-pr](om-auto-continue-pr.md) (when a PR exists; the loop continue variant when the PR tracks a run folder), then runs [om-auto-review-pr](om-auto-review-pr.md) and [om-auto-qa-pr](om-auto-qa-pr.md), with [om-open-pr](om-open-pr.md) as a fallback piece.

---
*Source: [`skills/om-auto-implement-spec/SKILL.md`](../../skills/om-auto-implement-spec/SKILL.md)*
