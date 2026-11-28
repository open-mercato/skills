# Review gate (step 2)

**Opt-in.** The gate runs only when `PR_TRIAGE.reviewGate` is `true`: the
repository set `prTriage.reviewGate: true`, or configured any of
`acceptedLabel`, `triagedLabel`, `coreTeamFile` or `trustedBots`. An
unchanged version-1 config has `reviewGate: false` and keeps the legacy
entry at the end of this file: no triage or acceptance gate before review.

With the gate on, review does not start until two signals are on the PR.
The gate itself only reads. When triage is missing it runs `om-triage-pr`
(Signal 1), which writes only its own triage comment and routing labels.
When the gate still fails, this run writes nothing else.

All names come from `PR_TRIAGE` (`references/agentic-setup.md`):
`triagedLabel` (default `triaged` with the gate on), `acceptedLabel`
(default `human-triage-accepted`), `legacyAcceptedLabel` (`accepted`, the
bridge), `acceptanceLabel` (default `needs-triage` with the gate on),
`coreTeamFile` (default `.github/core-team.json` with the gate on, `null`
off) and `trustedBots` (default `[]`). `HEAD_SHA` is the head SHA recorded
in step 1.

## Signal 1 — current-head triage

The head is **triaged** only when both hold:

1. The PR carries `triagedLabel`. A workflow removes it on every push, and
   `om-triage-pr` adds it only with a complete triage.
2. A trusted `om-triage-pr` comment — first line
   `` 🤖 `om-triage-pr` — 🏷️ triage `` or the legacy
   `🤖 om-triage-pr — 🏷️ triage`, authored by the current user, the
   automation identity, or a login in `humanQaPolicy.trustedTriageAuthors`
   — has a last line `CI-Triage-Head: <sha>` equal to the full `HEAD_SHA`.

The label alone, or a marker for an older head, is not triage. A review
skill's own QA triage is not this signal. The review skills never add or
remove `triagedLabel` themselves.

**Triage first, so chained runs never dead-end.** When signal 1 is missing,
run `om-triage-pr {prNumber}` now (it is short, additive and idempotent, and
takes no claim; under `--orchestrated` it runs inside the orchestrator's
claim), then re-read **get-pr** and the comments and check signal 1 again.
A push by this run or a previous stage therefore never strands the PR
waiting for a workflow. Under `--dry-run`, run `om-triage-pr --dry-run`
instead: it writes nothing, so signal 1 stays missing and the skipped
report names what triage would set. If `om-triage-pr` is not installed, or
it ran but omitted `CI-Triage-Head:` (for example `LABELS_ENABLED=false`, a
broken `ciScopeFile`, or a skipped label), signal 1 stays missing.

## Signal 2 — acceptance of an external PR

**Core or external.** Classify a login (the PR author here, the labeling
actor below) with one rule; nothing else (no `author_association` beyond
the owner-only gate-off fallback in Decision, no
`humanQaPolicy.trustedTriageAuthors`, no current-user check) decides it:

- `coreTeamFile` set: read it from the PR's base branch (`PR_BASE` is the
  **get-pr** `baseRefName`; fetch the base first, read-only), never from the
  PR head. It is the only source: the login is core when it matches an
  entry case-insensitively. Accepted shapes: a JSON array of logins, or an
  object whose `logins` or `members` array holds logins or objects with a
  `login` string (for example
  `{"source": "...", "updated": "...", "logins": ["alice", "bob"]}`). Parse
  it with:

  ```bash
  CORE_LOGINS=$(git show "origin/$PR_BASE:$CORE_TEAM_FILE" | jq -ce 'if type == "array" then . elif type == "object" and (.logins | type) == "array" then .logins elif type == "object" and (.members | type) == "array" then .members else error("Invalid core team file") end | map(if type == "string" then . elif type == "object" and (.login | type) == "string" then .login else error("Invalid core team file") end) | map(ascii_downcase)')   # core team logins
  ```

  A missing, unreadable or unparsable file, or any other shape, means
  **external** — do not fall back to permission.
- `coreTeamFile` is `null`: core when **get-collaborator-permission**
  returns `write`, `maintain` or `admin`.
  Never classify by `author_association` here: `COLLABORATOR` and `MEMBER`
  can hold only `read` or `triage`. The one exception is the owner-only
  gate-off fallback for older descriptors (Decision).
- Fail closed: when neither source gives an answer, the login is
  **external**.

**Trusted bots are exempt as authors.** Normalize the author login first:
an `app/<slug>` login (the form **get-pr** author data can carry for GitHub
Apps) becomes `<slug>[bot]`. The author is a trusted bot when the
normalized login matches an entry of `PR_TRIAGE.trustedBots`
case-insensitively (committed, operator-vouched config; default `[]`;
every entry ends in `[bot]`) **and**, when the author data carries
`is_bot` or an account type, it says bot (`is_bot: true` or type `Bot`) —
a human account never matches. A trusted-bot author counts as core for
this gate: no `acceptedLabel` is needed. The exemption covers authorship
only: the PR still needs the triaged signal and a human core approval
before `merge-queue`, and a trusted bot never counts as an acceptor.

A core author needs no acceptance; signal 2 holds.

**Accepted.** An external PR is accepted only when all hold, for
`acceptedLabel` or, during the bridge below, `legacyAcceptedLabel`:

1. The PR carries that label now.
2. The latest `labeled` event for it, from **get-label-events** (complete,
   paginated history), was made by a **human**: not a bot account (a `[bot]`
   or `app/<slug>` login, `is_bot: true` or type `Bot`) and not a
   `PR_TRIAGE.trustedBots` login. A core maintainer who accepts the PR and
   then runs a review in their own session still counts: the current user
   and `humanQaPolicy.trustedTriageAuthors` are not excluded as such.
3. That actor is **core** by the rule above.

An unreadable history, or a descriptor without **get-label-events** or
**get-collaborator-permission**, means not accepted (fail closed); report
"tracker descriptor too old: refresh `.ai/trackers/<tracker>.md` from the
shipped template" (`UPGRADE_NOTES.md`). A removed label, or a latest
`labeled` event that no longer qualifies, revokes acceptance on the same
head.

**Legacy label bridge.** For one release cycle the legacy `accepted` label
(`legacyAcceptedLabel`) counts exactly like `acceptedLabel`, with the same
human and core provenance checks. The bridge is removed in release 1.4.0.


## Decision

The gate decides with one filter over normalized facts, so every copy and
every tracker reach the same answer. Assemble its input from the reads
above, then run it:

- `gate`: `PR_TRIAGE`. `head`, `labels`: from **get-pr**. `author`:
  `{login, isBot}` from **get-pr** (`isBot` `true`/`false` when the author
  data says, else `null`).
- `triageHeads`: the `CI-Triage-Head:` values of trusted `om-triage-pr`
  comments (signal 1).
- `core`: `{logins: CORE_LOGINS}` when `coreTeamFile` is set (`logins: null`
  when the file is missing or unparsable); otherwise `{permissions: {...}}`,
  one entry per lowercase login (the author and every labeling actor below)
  from **get-collaborator-permission** (`null` when that read failed).
  **Gate-off fallback for older descriptors:** with `reviewGate: false` and
  a descriptor that lacks **get-collaborator-permission**, omit
  `permissions` and pass `{authorAssociation}` from
  **get-pr-author-association** instead. Only an `owner` author counts as
  core: `member` and `collaborator` can lack write access on every shipped
  descriptor (any organization member; GitLab Guest and Reporter), so they
  stay external. Everyone else stays out of `merge-queue` unless a
  verifiable acceptance exists, and `refreshDescriptor` asks for the
  descriptor refresh. External acceptance still needs
  **get-label-events**; without it the PR stays out of `merge-queue` (fail
  closed). With the gate on there is no fallback.
- `labelEvents`: `{"<label>": events}` for `acceptedLabel` and
  `legacyAcceptedLabel`, each from **get-label-events** (`null` when that
  read failed or the descriptor lacks it).

```bash
GATE_DECISION=$(jq -ce 'def lc: ascii_downcase; def norm: if startswith("app/") then .[4:] + "[bot]" else . end; . as $in | $in.gate as $g | (($in.author.login // "") | norm) as $author | def core($l): ($l | norm | lc) as $x | if $g.coreTeamFile != null then (($in.core.logins // null) as $c | $c != null and any($c[]; . == $x)) elif ($in.core.permissions // null) != null then (($in.core.permissions[$x] // null) as $p | $p == "admin" or $p == "maintain" or $p == "write") elif ($g.reviewGate | not) and $x == ($author | lc) then (($in.core.authorAssociation // null) == "owner") else false end; def botish($a): $a.isBot == true or (($a.login // "") | norm | endswith("[bot]")); def trusted($l): any($g.trustedBots[]; lc == ($l | norm | lc)); (trusted($author) and $in.author.isBot != false and ($author | endswith("[bot]"))) as $trustedBot | ($trustedBot or core($author)) as $authorCore | ($g.triagedLabel != null and any($in.labels[]; . == $g.triagedLabel) and any(($in.triageHeads // [])[]; . == $in.head)) as $triaged | ([$g.acceptedLabel, $g.legacyAcceptedLabel] | unique | map(. as $l | select(any($in.labels[]; . == $l)))) as $carried | [ $carried[] as $l | (($in.labelEvents // {})[$l] // null) as $ev | if $ev == null then {label: $l, ok: false, reason: "history unreadable"} else ([ $ev[] | select(.action == "labeled") ] | sort_by(.createdAt) | last) as $e | if $e == null then {label: $l, ok: false, reason: "no labeled event"} elif botish($e.actor) then {label: $l, ok: false, by: $e.actor.login, reason: "added by a bot"} elif trusted($e.actor.login) then {label: $l, ok: false, by: $e.actor.login, reason: "added by a trusted bot"} elif (core($e.actor.login) | not) then {label: $l, ok: false, by: $e.actor.login, reason: "added by a non-core account"} else {label: $l, ok: true, by: $e.actor.login} end end ] as $checks | any($checks[]; .ok) as $accepted | {reviewGate: $g.reviewGate, triaged: $triaged, authorCore: $authorCore, trustedBot: $trustedBot, accepted: $accepted, acceptance: $checks, mergeAcceptance: ($authorCore or $accepted), refreshDescriptor: ($g.coreTeamFile == null and ($in.core.permissions // null) == null and ($g.reviewGate | not) and (($authorCore or $accepted) | not)), review: (if $g.reviewGate then ($triaged and ($authorCore or $accepted)) else true end), missing: (if $g.reviewGate then ([if $triaged then empty else "triage" end] + [if ($authorCore or $accepted) then empty else "acceptance" end]) else [] end)}')   # review gate decision
```

- `review`: start the review (always `true` when `reviewGate` is off).
- `missing`: the signals to report, in order (`triage`, `acceptance`).
- `mergeAcceptance`: merge gate 5's acceptance answer, used whether or not
  the review gate is on.
- `refreshDescriptor`: `true` when the gate-off fallback was used and the
  PR still lacks acceptance; report "waiting for a maintainer's acceptance
  — refresh `.ai/trackers/<tracker>.md` (it lacks
  **get-collaborator-permission**)".
- `acceptance`: one entry per carried acceptance label with who added it
  and why it does or does not count; quote it in the skipped report.

## Outcome

Both signals hold: continue. Otherwise the review is **skipped**: submit no
review, post or edit no comment beyond what `om-triage-pr` wrote, change no
other label, assignee or lock, and report only:

```markdown
⛔ Review skipped · PR #{n} · head {short sha}

- 🏷️ Triage: {ok | ok (ran `om-triage-pr`) | missing — `om-triage-pr` not installed | missing — triage incomplete: {its Notes reason} | missing — dry run}. Next: fix the triage gap and run `om-triage-pr {n}`.
- ⚠️ Acceptance: {ok (core author) | ok (trusted bot @{login}) | ok (accepted by @{login}) | missing — external author @{login} ({why external}); {no `{acceptedLabel}` label | added by a bot @{login} | added by non-core @{login} | history unreadable | tracker descriptor too old}}. Next: waiting for a maintainer to add `{acceptedLabel}`.

PR: #{n} (link: {url})
```

List only the missing signals' `Next:` actions. `--force` and `--dry-run`
do not bypass the gate.

## Gate off (legacy entry)

With `reviewGate: false`, step 2 keeps the pre-gate behavior:

1. Record the routing labels, then find the trusted `om-triage-pr` comment
   whose `CI-Triage-Head:` equals the head SHA (Signal 1, item 2; the
   triaged label is not required).
2. Missing or stale: run `om-triage-pr` on this PR now (with `--dry-run`
   under `--dry-run`), re-read the labels and re-check. Carry every CI or QA
   raise triage made into the step-8 gate exactly like a step-6 raise.
3. When `om-triage-pr` is missing or did not emit
   `CI-Triage-Head: <head sha>`, continue the review for findings, state
   that current-head triage is incomplete, and do not move the PR to
   `merge-queue` (fail closed).

Merge gate 5 still applies with the gate off: it uses `mergeAcceptance`
from the Decision filter, which with the defaults (`coreTeamFile: null`)
classifies authors by repository permission exactly as before and accepts
`acceptedLabel` or the legacy `accepted` label from a human core member.
