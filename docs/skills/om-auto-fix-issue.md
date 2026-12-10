# om-auto-fix-issue

> 🤖 Autonomous — runs end-to-end without supervision

Takes a tracker issue (a GitHub issue by default) from a single command all the way to a labeled, reviewed PR — without disturbing your active worktree. It first classifies the issue: a bug is driven through the autofix chain (verify → root-cause → fix → open PR → review loop), while a feature request takes the spec-then-build route instead. Everything happens in an isolated worktree under the in-progress claim protocol, and the run stops cleanly when the issue is already solved, already claimed by someone else, or (feature route) not yet ready per `SDLC.md`'s Definition of Ready, in which case a not-ready comment names the gaps for the author. Use it for "fix issue 123" or "implement issue 123".

## Parameters

| Parameter | Required | Description |
|---|---|---|
| `{issueId}` | Yes | The tracker issue number (a GitHub issue number by default), e.g. `1234`. |
| `{repo}` | No | `owner/name`; inferred from the current git remote when omitted. |
| `--interactive` | No | Feature route only: opt into human gates so the spec is written with interactive Open Questions stops instead of autonomous defaults. |
| `--slug <kebab-case>` | No | Feature route only: override the derived slug (passed through to delegated skills). |
| `--no-ui` | No | Feature route only: skip end-of-run UI verification. |
| `--loop` | No | Feature route only: forwarded verbatim to `om-auto-implement-spec` when the user passed it; the route never adds it on its own. |
| `--automerge` | No | Arm the PR for `om-auto-merge-buddy`. This mode is also enabled by the `automerge` label on the issue. Each review/autofix pass and each mandatory QA pass runs in a fresh-context subagent, and QA findings are fixed. The full CI mirror runs locally instead of the run waiting for host CI. The PR ends with `automerge` and the evidence-backed `automerge-signal-*` labels. No reviewer requests, no holds. |
| `--force` | No | Bypass the in-progress concurrency check; use only when intentionally taking over an issue another actor claimed. |

## Immediate automerge

Apply `automerge-now` to the issue before running the fixer. After the
implementation PR is ready for handoff, the fixer copies the active request
and invokes the [merge buddy](om-auto-merge-buddy.md) for one immediate visit.
Apply `automerge-now` and `automerge-force` together to request the
automation-only approval policy. An issue carrying only `automerge-force`
does not transfer it to the PR.

## Works with

Consumes an `{issueId}` and finishes by emitting the `PR:` / `Issue:` chaining reference lines for the next skill in a chain. On the bug route it invokes [om-verify-in-repo](om-verify-in-repo.md), [om-root-cause](om-root-cause.md), [om-fix](om-fix.md), [om-open-pr](om-open-pr.md), and [om-auto-review-pr](om-auto-review-pr.md); on the feature route it delegates to [om-auto-write-spec](om-auto-write-spec.md) and [om-auto-implement-spec](om-auto-implement-spec.md).

---
*Source: [`skills/om-auto-fix-issue/SKILL.md`](../../skills/om-auto-fix-issue/SKILL.md)*


Bug-route preparation gives every fresh run a persisted UUID and a distinct
create-only branch/worktree before it reaches the issue claim. Resume verifies
the saved repository, issue, branch and worktree without resetting unpublished
work. Preparation itself grants no tracker ownership; only the later atomic
claim winner can implement or publish. Interrupted work is retained with its
local state path for a verified resume.
