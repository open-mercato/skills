# Review gate (step 2)

Review does not start until two signals are on the PR. The gate only reads;
when it fails, this run writes nothing.

All names come from `PR_TRIAGE` (`references/agentic-setup.md`):
`triagedLabel` (default `triaged`), `acceptedLabel` (default
`human-triage-accepted`), `acceptanceLabel` (default `needs-triage`) and
`coreTeamFile` (default `.github/core-team.json`). `HEAD_SHA` is the head SHA
recorded in step 1.

## Signal 1 — current-head triage

The head is **triaged** only when both hold:

1. The PR carries `triagedLabel`. A workflow removes it on every push, and
   `om-triage-pr` adds it only with a complete triage.
2. A trusted `om-triage-pr` comment — first line
   `` 🤖 `om-triage-pr` — 🏷️ triage `` or the legacy
   `🤖 om-triage-pr — 🏷️ triage`, authored by the current user, the
   automation identity, or a login in `humanQaPolicy.trustedTriageAuthors`
   — has a last line `CI-Triage-Head: <sha>` equal to the full `HEAD_SHA`.

The label alone, or a marker for an older head, is not triage. This skill
never runs `om-triage-pr` itself and never adds or removes `triagedLabel`.

## Signal 2 — acceptance of an external PR

**Core or external.** Classify a login (the PR author here, the labeling
actor below) with one rule:

- `coreTeamFile` set: read it from the PR's base branch
  (`git show "origin/$PR_BASE:$CORE_TEAM_FILE"` after fetching the base),
  never from the PR head. It is the only source: the login is core when it
  matches an entry case-insensitively. Accepted shapes: a JSON array of
  logins, or an object whose `members` array holds logins or objects with a
  `login` string. A missing, unreadable or unparsable file, or any other
  shape, means **external** — do not fall back to permission.
- `coreTeamFile` is `null`: core when the repository permission is `write`,
  `maintain` or `admin` (the descriptor's collaborator-permission read).
  Never use `author_association`: `COLLABORATOR` and `MEMBER` can hold only
  `read` or `triage`.
- Fail closed: when neither source gives an answer, the login is
  **external**.

**Our bots are exempt as authors.** A PR authored by the current user,
the automation identity, or a login in `humanQaPolicy.trustedTriageAuthors`
(committed, operator-vouched config) counts as core for the author check,
whatever the two sources say. The exemption covers authorship only: such a
PR still needs current-head triage, and a label those logins add never
counts as acceptance.

A core author needs no acceptance; signal 2 holds.

**Accepted.** An external PR is accepted only when all hold:

1. The PR carries `acceptedLabel` now.
2. The latest `labeled` event for `acceptedLabel` in the PR's issue
   timeline/events was made by a **human**: not a bot (a `[bot]` login or a
   Bot account), not the current user, not the automation identity, not a
   login in `humanQaPolicy.trustedTriageAuthors`.
3. That actor is **core** by the rule above.

An unreadable timeline, or a descriptor without the read, means not
accepted. The legacy `accepted` label never counts.

## Outcome

Both signals hold: continue. Otherwise the review is **skipped**: submit no
review, post or edit no comment, change no label, assignee or lock, and
report only:

```markdown
⛔ Review skipped · PR #{n} · head {short sha}

- 🏷️ Triage: {ok | missing — no `{triagedLabel}` label | missing — no trusted `CI-Triage-Head:` for this head}. Next: run `om-triage-pr {n}`.
- ⚠️ Acceptance: {ok (core author) | ok (accepted by @{login}) | missing — external author @{login} ({why external}); {no `{acceptedLabel}` label | added by bot or automation @{login} | added by non-core @{login} | timeline unreadable}}. Next: waiting for a maintainer to add `{acceptedLabel}`.

PR: #{n} (link: {url})
```

List only the missing signals' `Next:` actions. `--force` and `--dry-run`
do not bypass the gate.
