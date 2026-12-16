#!/usr/bin/env node
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { runInNewContext } from 'node:vm'
import { readFileSync, mkdtempSync, writeFileSync, rmSync, mkdirSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer as createHttpServer, request as makeHttpRequest } from 'node:http'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const skill = read('skills/om-auto-merge-buddy/SKILL.md')
const window = read('skills/om-auto-merge-buddy/references/window.md')
const signals = read('skills/om-auto-merge-buddy/references/signals.md')
const status = read('skills/om-auto-merge-buddy/references/report-templates.md')
const stages = read('skills/om-auto-merge-buddy/references/stages.md')
const fork = read('skills/om-auto-review-pr/references/fork-pr-flow.md')
const start = window.match(/```bash\n([\s\S]*?)\n```/)[1]

for (const [minutes, now, reserve, expected, visitKind = ''] of [
  [0, 1000, 600, 0],
  [0, 100000, 300, 0],
  [120, 1000, 600, 0],
  [120, 1600, 600, 1],
  [120, 1600, 300, 0],
  [120, 2001, 300, 1],
  [120, 2001, 300, 0, 'admitted-two-label-stage'],
  [120, 2001, 300, 1, 'ordinary-stage'],
]) {
  const result = spawnSync('bash', ['-eu'], {
    input: `${start}\nmerge_buddy_can_start ${now} ${reserve} "${visitKind}"\n`,
    env: { ...process.env, WINDOW_MINUTES: String(minutes), DEADLINE: '2000' },
    encoding: 'utf8',
  })
  assert.ifError(result.error)
  assert.equal(result.status, expected, `${minutes}-minute window, now=${now}, reserve=${reserve}: ${result.stderr}`)
}
assert.match(skill, /zero window takes one snapshot[\s\S]*?each entry once/)
assert.match(window, /take no new queue snapshot and do no queue-level idle polling/)
console.log('PASS: shipped deadline predicate runs a zero-window pass and enforces positive-window reserves')

function recordFields(document) {
  const record = document.match(/```text\n(base:[\s\S]*?)\n```/)
  assert.ok(record, 'Signal record must carry its evaluation target')
  return record[1].split('\n').map(line => line.split(':')[0])
}
assert.deepEqual(recordFields(signals), ['base', 'riskChecks', 'ciPolicy', 'ciTarget', 'head', 'cr', 'qa', 'ci', 'localCi', 'attempts'])
assert.match(signals, /Local-CI alternative[\s\S]*?no host check on the current head completed `FAILURE`/)
assert.match(signals, /A failed host check invalidates the alternative/)
assert.deepEqual(recordFields(status), recordFields(signals), 'Written status and consumed signal schema must agree')

const publicationCode = signals.match(/```javascript\n([\s\S]*?)\n```/)[1]
const signalLabelsFor = runInNewContext(`${publicationCode}\nsignalLabelsFor`)
const crSignal = 'automerge-signal-1-cr'
const qaSignal = 'automerge-signal-2-qa'
const hostSignal = 'automerge-signal-3-ci'
const localSignal = 'automerge-signal-3-passes-local-ci-checks'
for (const [facts, expected] of [
  [{}, []],
  [{ cr: 'pass', qa: 'missing', ci: 'pending' }, [crSignal]],
  [{ cr: 'pass', qa: 'n/a', ci: 'approval-held', localCi: 'pass' }, [crSignal, qaSignal]],
  [{ cr: 'pass', qa: 'pass', ci: 'pending', localCi: 'pass' }, [crSignal, qaSignal, localSignal]],
  [{ cr: 'pass', qa: 'pass', ci: 'pass', localCi: 'pass' }, [crSignal, qaSignal, hostSignal]],
  [{ cr: 'missing', qa: 'waiting-human', ci: 'fail', localCi: 'pass' }, []],
]) {
  assert.deepEqual(Array.from(signalLabelsFor(facts)), expected, 'Publish every verified signal with one active CI source')
}
assert.match(read('skills/om-auto-merge-buddy/references/reconcile.md'), /restoring any missing label backed by\s+current evidence/)
assert.match(stages, /After every usable result[\s\S]*?publish the verified labels and status[\s\S]*?before launching another stage or parking/)
assert.match(signals, /Read \*\*get-pr\*\* and the same status comment back[\s\S]*?exact signal\s+label set/)
assert.match(signals, /Do not report readiness, post the `Merging now` comment, or merge\s+until publication is confirmed/)
assert.match(fork, /Exclude `qa-approved`[\s\S]*?all `automerge-signal-\*` labels from transfer/)
assert.match(read('skills/om-auto-merge-buddy/references/claim-pr.md'), /A verified terminal candidate with\s+`Claim-State: released` or `Claim-State: withdrawn` never starts that wait/)
assert.match(window, /A targeted immediate visit reconciles once even if a saved next-check time\s+is in the future or a prior run reported readiness/)

const fixerModes = ['om-auto-fix-issue', 'om-auto-fix-pr'].map(name => read(`skills/${name}/references/automerge-mode.md`))
const seedTemplates = fixerModes.map(mode => mode.match(/~~~markdown\n(🤖 `om-auto-merge-buddy` — status[\s\S]*?)\n~~~/)[1])
for (const [index, mode] of fixerModes.entries()) {
  assert.deepEqual(recordFields(seedTemplates[index]), recordFields(signals), 'Fixer seeds preserve the canonical signal record')
  assert.match(mode, /The buddy publishes the signal labels\s+and its canonical status[\s\S]*?Only the buddy publishes the `Merging now` comment/)
  assert.match(mode, /Read \*\*get-pr\*\* and the owned status comment back[\s\S]*?Mark a draft ready only after confirmed publication/)
}
assert.equal(seedTemplates[0].replace('om-auto-fix-issue', 'om-auto-fix-pr'), seedTemplates[1], 'Both fixers seed the same status format')

assert.match(signals, /missing or different `base` invalidates all three signals, even when the head is unchanged/)
assert.match(signals, /Older records without `base` are re-evaluated once/)
assert.match(stages, /target must still equal `base`/)
assert.match(stages, /revalidate every signal's source evidence immediately/)
assert.match(signals, /dismissed or deleted approval/)
assert.match(signals, /new changes-requested verdict after that approval reopens CR on the same head/)
assert.match(signals, /missing `qa-approved` invalidates only approval-derived QA/)
assert.match(signals, /rerun can turn an unchanged head pending or red/)
console.log('PASS: persisted target, legacy-record invalidation and same-head revocations stay in the read/write/final gate contracts')

assert.doesNotMatch(window, /Skip `waiting-human` PRs unless their labels/)
assert.match(window, /new `QA head:` note while the label set stays unchanged/)
assert.match(window, /Without new evidence, keep them waiting without running a stage or counting an attempt/)
assert.match(window, /Waiting-human PRs alone do not keep the polling loop alive/)
console.log('PASS: fresh QA evidence is revisited without a label mutation or repeated QA attempts')

assert.match(fork, /acquire its claim[\s\S]*?before discovery and publication/)
assert.match(fork, /\*\*search-prs\*\*[\s\S]*?Recheck for a replacement immediately before \*\*create-pr\*\*/i)
assert.match(fork, /ambiguous create response[\s\S]*?same head\/base pair[\s\S]*?confirms absence or guarantees uniqueness/)
assert.match(fork, /Read the published replacement back[\s\S]*?Move the tracked handoff[\s\S]*?final head approved[\s\S]*?\*\*close-pr\*\*/)
assert.match(fork, /update the original's note[\s\S]*?Recheck both claims[\s\S]*?before \*\*close-pr\*\*/)
assert.match(fork, /\*\*close-pr\*\*\. Read both PRs back\.[\s\S]*?\*\*get-pr\*\* confirms the original closed without a merge/)
assert.match(stages, /Acquire and verify the replacement claim[\s\S]*?migrate the scheduler entry[\s\S]*?clear this run's original claim/)
assert.match(fork, /the parent owns claim writes[\s\S]*?parent has verified and delegated both claims/)
assert.match(stages, /temporary tracker claim on\s+the original[\s\S]*?Delegate both verified claims and the existing replacement reservation/)
assert.match(fork, /only if that replacement number has no carry-forward entry/)
assert.match(fork, /Commit and push only when the tracked files changed[\s\S]*?reuse valid approval evidence on the unchanged head/)
console.log('PASS: fork replacements are recovered before creation, closure is verified, and the queue handoff retains ownership')
const followups = read('skills/om-auto-merge-buddy/references/followups.md')
const runLog = read('skills/om-auto-merge-buddy/references/run-log.md')
assert.match(followups, /om-followup-issue-from-pr <specific-comment-url>/)
assert.match(followups, /native review URL is evidence, not a supported helper input/)
assert.match(followups, /both open and closed states/)
assert.match(followups, /incomplete and leave the item pending/)
assert.match(followups, /at most one helper invocation per unique finding per run/)
assert.match(followups, /missing helper[\s\S]*stops this item's filing cleanly/i)
assert.match(followups, /Never use issue creation instead of fixing an actionable blocker or major/)
assert.match(followups, /Do not ask mid-run/)
assert.match(followups, /crash happened after issue creation[\s\S]*recovers that issue instead of creating another/)
assert.match(runLog, /Retry pending follow-up filing[\s\S]*even if its source PR has merged or closed/)
assert.match(runLog, /## Follow-ups/)
for (const stage of ['om-auto-review-pr', 'om-auto-qa-pr', 'om-auto-fix-pr']) {
  const contract = read(`skills/${stage}/references/orchestrated-mode.md`)
  assert.match(contract, /Deferred follow-ups/)
  assert.match(contract, /evidence=/)
  assert.match(contract, /reason for deferral and acceptance criteria/)
}
console.log('PASS: deferred findings keep actionable evidence, exact helper invocation, idempotent dedupe and recoverable failures')

for (const path of ['skills/om-setup-agent-pipeline/references/trackers/github.md', '.ai/trackers/github.md']) {
  const tracker = read(path)
  const search = tracker.split('#### search-issues')[1].split('#### create-issue')[0].match(/```bash\n([\s\S]*?)\n```/)[1]
  for (const state of ['open', 'closed', 'all', 'invalid']) {
    const result = spawnSync('bash', ['-eu'], {
      input: `gh() { printf '%s\\n' "$@"; }\n${search.replace('{state}', state)}\n`,
      env: { ...process.env }, encoding: 'utf8',
    })
    assert.ifError(result.error)
    assert.equal(result.status, state === 'invalid' ? 1 : 0, result.stderr)
    if (state !== 'invalid') {
      const args = result.stdout.trim().split('\n')
      assert.equal(args[args.indexOf('--state') + 1], state, 'Search must honor closed/all to recover issues after interrupted filing')
    }
  }
}
console.log('PASS: shipped and installed GitHub issue search executes open, closed and all state filters and rejects invalid states')
const override = read('skills/om-auto-merge-buddy/references/risk-override.md')
const reconcile = read('skills/om-auto-merge-buddy/references/reconcile.md')
assert.match(skill, /`--force`[\s\S]*?risk-high integration-evidence requirement and risk-high self-QA exclusion/)
assert.match(override, /With no flag,[\s\S]*it is `false`, including when resuming/)
assert.match(override, /never skips review, actual correctness or security findings, validation/)
assert.match(override, /required QA, CI, conflict checks, the head-SHA guard/)
assert.match(override, /existing `--force` remains claim takeover and is never forwarded/)
assert.match(signals, /do not bootstrap,[\s\S]*carry forward or re-grant CR from evidence marked[\s\S]*`Risk checks: skipped`/)
assert.match(signals, /legacy record without this field[\s\S]*source evidence[\s\S]*checked for an override marker/)
assert.match(signals, /`waiting-human` caused only by the risk-high exclusion[\s\S]*reopened/)
for (const stage of ['om-auto-review-pr', 'om-auto-qa-pr', 'om-auto-fix-pr']) {
  const body = read(`skills/${stage}/SKILL.md`)
  const contract = read(`skills/${stage}/references/orchestrated-mode.md`)
  assert.match(body, /`--skip-risk-checks` \(optional, only with `--orchestrated`\)/)
  assert.match(contract, /Missing provenance or a standalone use returns `blocked`/)
  assert.match(contract, /Pass this distinct flag to every nested orchestrated stage/)
  assert.match(contract, /Record `Risk checks: skipped` plus the run id/)
}
console.log('PASS: forced risk waiver is explicit, separate from claim takeover, propagated and rejected on strict resume/bootstrap')

assert.match(read('skills/om-auto-merge-buddy/references/entrance.md'), /Reconcile each signal at the entrance[\s\S]*even when signal labels are already present/)
assert.match(reconcile, /actual delta[\s\S]*git diff --name-status <evidence-sha> <current-sha>/)
assert.match(reconcile, /same-head revocation checks/)
assert.match(reconcile, /automatic conflict-free merge result[\s\S]*CR may carry forward/)
assert.match(reconcile, /Any other change after reviewed code[\s\S]*Invalidate CR and run the review stage as a delta re-review/)
assert.match(reconcile, /backend behavior reached by a tested user flow changed[\s\S]*Invalidate QA/)
assert.match(reconcile, /backend-only change outside those call paths can qualify; file type alone cannot/)
assert.match(reconcile, /Never carry CI from the old SHA or a saved green record/)
assert.match(reconcile, /human, a missing record, or a copied\/foreign marker triggers real-evidence[\s\S]*bootstrap; none is proof/)
assert.match(reconcile, /unknown tested scope[\s\S]*signal is missing and needs fresh production/)
assert.match(reconcile, /update the status comment[\s\S]*before launching a stage/)
console.log('PASS: entrance scope scenarios cover changed UI, dependent and unrelated backend changes, clean merges, forged labels and unknown evidence')
for (const stage of ['om-auto-merge-buddy', 'om-auto-fix-pr']) {
  const baseline = read(`skills/${stage}/references/ci-baseline.md`)
  assert.match(read(`skills/${stage}/SKILL.md`), /`--skip-pre-existing-ci-errors`/)
  assert.match(baseline, /Default off/)
  assert.match(baseline, /exact current target SHA/)
  assert.match(baseline, /latest attempt for each matching workflow\/job\/context/)
  assert.match(baseline, /Same display name or generic failure text alone is insufficient/)
  assert.match(baseline, /same diagnostic signature [\s\S]*root cause/)
  assert.match(baseline, /Relevant workflow\/job definitions, referenced scripts, actions, test inputs and lock\/configuration[\s\S]*must be unchanged/)
  assert.match(baseline, /`PENDING`, `QUEUED`, `IN_PROGRESS`, `ACTION_REQUIRED`[\s\S]*never waived/)
  assert.match(baseline, /Mixed baseline \+ new failures still require repair; mixed baseline \+ pending remains `waiting-ci`/)
  assert.match(baseline, /target advance, PR head change,[\s\S]*rerun[\s\S]*invalidates the[\s\S]*proof/)
  assert.match(baseline, /later invocation without the flag, invalidate waiver-derived[\s\S]*CI and apply strict evaluation/)
}
assert.match(signals, /ciPolicy: <strict\|skip-proven-baseline-errors>/)
assert.match(signals, /ciTarget: <target-sha\|none>/)
const ciStage = read('skills/om-auto-fix-pr/references/orchestrated-mode.md')
assert.match(ciStage, /baseline proof and deferred findings coexist[\s\S]*same baseline CI proof comment[\s\S]*single combined comment URL/)
assert.match(stages, /resolve the target tip again and revalidate/)
console.log('PASS: CI baseline waiver requires exact current target/context/config/log root cause, rejects unknown/pending/new failures, expires on strict resume, and preserves combined proof/followups')
const qaEvidence = read('skills/om-auto-merge-buddy/references/qa-evidence.md')
const decideQa = runInNewContext(`${qaEvidence.match(/```javascript\n([\s\S]*?)\n```/)[1]}\ncompletedQaEvidence`)
const qaHead = '852eba38bc4706b4939af0ecc1111c3e84df7104'
const qaHistory = [
  { author: 'adeptofvoltron', createdAt: '2026-10-31T10:00:00Z', url: 'https://example.invalid/pull/6786#issuecomment-1', body: '🤖 `om-auto-qa-pr` — starting QA in evidence-only mode' },
  { author: 'adeptofvoltron', createdAt: '2026-10-31T10:10:00Z', url: 'https://example.invalid/pull/6786#issuecomment-2', body: '# UI QA evidence — PASS\n**Verdict:** ✅ PASS\n**Verified:** `branch` @ `852eba38`\nEvidence-only. Restricted admin and parent-child paths untested. Risk-high.' },
  { author: 'adeptofvoltron', createdAt: '2026-10-31T10:11:00Z', url: 'https://example.invalid/pull/6786#issuecomment-3', body: '🤖 om-auto-qa-pr completed: PASS' },
]
const qaInput = { head: qaHead, comments: qaHistory, writeAuthors: ['adeptofvoltron'], resolveRevision: revision => revision === '852eba38' ? qaHead : null }
const qaPass = decideQa(qaInput)
assert.equal(qaPass.held, true, 'PR6786 trusted completed evidence-only PASS must grant QA despite risk-high, coverage notes and no approval labels')
assert.equal(qaPass.sha, qaHead)
assert.equal(qaPass.author, 'adeptofvoltron', 'Source evidence need not come from CURRENT_USER')
assert.equal(qaPass.evidence, qaHistory[1].url)
for (const changed of [
  { head: 'a'.repeat(40) },
  { writeAuthors: [] },
  { resolveRevision: () => null },
  { resolveRevision: () => { throw new Error('ambiguous object') } },
  { comments: qaHistory.slice(1) },
  { comments: qaHistory.slice(0, 2) },
  { comments: qaHistory.map((comment, index) => index === 2 ? { ...comment, author: 'other-writer' } : comment), writeAuthors: ['adeptofvoltron', 'other-writer'] },
  { comments: [...qaHistory, { author: 'adeptofvoltron', createdAt: '2026-10-31T10:20:00Z', url: 'https://example.invalid/fail', body: 'om-auto-qa-pr completed: FAIL' }] },
  { comments: [...qaHistory, { author: 'adeptofvoltron', createdAt: '2026-10-31T10:20:00Z', url: 'https://example.invalid/revoked', body: 'QA report revoked' }] },
]) assert.equal(decideQa({ ...qaInput, ...changed }).held, false, JSON.stringify(changed))
assert.equal(decideQa({ ...qaInput, comments: [...qaHistory, { author: 'untrusted-outsider', createdAt: '2026-10-31T10:20:00Z', body: 'om-auto-qa-pr completed: FAIL' }] }).held, true, 'Untrusted pasted verdicts do not revoke trusted evidence')
assert.match(signals, /no duplicate QA is counted/)
assert.match(stages, /grants signal 2 and skips this stage with zero attempts/)
console.log('PASS: executable PR6786 legacy completed-PASS decision grants same-head QA without approval labels and rejects wrong/ambiguous head, missing linkage, untrusted authors, newer FAIL and revoked evidence')

const scheduler = read('skills/om-auto-merge-buddy/references/scheduler.md')
const schedulerCode = scheduler.match(/```javascript\n([\s\S]*?)\n```/)[1]
const schedulerFunctions = runInNewContext(`${schedulerCode}\n({restoreScheduler, checkpointPlan, replaceTracked, schedulerDecision, nextCiCheck, reservationAllows, mayReclaim, finalizeTracked, readinessTiming})`)
const { restoreScheduler, checkpointPlan, replaceTracked, schedulerDecision, nextCiCheck, reservationAllows, mayReclaim, finalizeTracked, readinessTiming } = schedulerFunctions
const scheduleNow = '2026-10-31T14:00:00.000Z'
const earlierTime = '2026-10-31T13:00:00.000Z'
const futureTime = '2026-10-31T14:10:00.000Z'
const tracked = number => ({ number, reason: { code: 'ci-pending', summary: 'Named lint workflow is pending on the current head', gate: 'ci', head: qaHead, humanActionRequired: false, owner: 'automation', requiredAction: 'Read current-head checks', whyAgentCannotAct: null, retryWhen: 'The current lint run settles', evidence: [] }, nextAction: 'Read checks', outcome: 'waiting-ci', plan: [{ step: 'CI', status: 'pending', evidence: 'run-url' }], nextCheckAt: scheduleNow, lastWorkedAt: earlierTime, updatedAt: earlierTime, attempts: 2 })
const candidate = (number, extra = {}) => ({ number, state: 'open', authorized: true, claimable: true, actionable: true, assignees: [], ...extra })
const decide = extra => schedulerDecision({ activePrs: [tracked(1)], candidates: [candidate(1), candidate(2, { assignees: ['pkarw'] }), candidate(3)], currentUser: 'pkarw', now: scheduleNow, ...extra })
assert.equal(decide({}).next, 1, 'Due tracked CI is inspected before assigned or new queue work')
assert.equal(decide({ activePrs: [{ ...tracked(1), nextCheckAt: futureTime }], candidates: [candidate(1, { changed: true }), candidate(2)] }).next, 1, 'Settled CI or new evidence discovered at entrance overrides an old future estimate')
assert.equal(decide({ activePrs: [{ ...tracked(1), nextCheckAt: futureTime }] }).next, 2, 'Future pending CI permits actionable owned work')
assert.equal(decide({ activePrs: [{ ...tracked(1), nextCheckAt: futureTime }], candidates: [candidate(1), candidate(3)] }).next, 3, 'Future pending CI permits new global admission when nothing owned is actionable')
assert.equal(decide({ activePrs: [{ ...tracked(1), nextCheckAt: futureTime }], candidates: [candidate(1), candidate(3)], ownedComplete: false }).source, 'unknown-owned', 'Unreadable owned state never proves no owned work')
assert.equal(decide({ activePrs: [], candidates: [candidate(3), candidate(2, { assignees: ['pkarw'] })] }).next, 3, 'Empty/reset admission preserves the old queue ordering instead of imposing assigned-only priority')
const recentDecision = decide({ activePrs: [tracked(1), { ...tracked(4), lastWorkedAt: '2026-10-31T13:59:00.000Z' }], candidates: [candidate(1), candidate(4)] })
assert.equal(recentDecision.next, 4, 'Most recently worked due record resumes first')
assert.equal(decide({ activePrs: [tracked(4), tracked(1)], candidates: [candidate(4), candidate(1)] }).next, 1, 'PR number deterministically breaks work-recency ties')
for (const extra of [{ claimable: false }, { actionable: false }, { state: 'closed' }, { state: 'merged' }, { authorized: false }]) {
  assert.notEqual(decide({ candidates: [candidate(1, extra), candidate(2)] }).next, 1)
}
for (const outcome of ['ready', 'blocked', 'waiting-human']) {
  const entry = { ...tracked(1), outcome, reason: { ...tracked(1).reason, humanActionRequired: outcome === 'waiting-human' } }
  const inspection = decide({ activePrs: [entry] })
  assert.equal(inspection.next, 1, 'Due inactive state receives a cheap inspection')
  assert.equal(inspection.activePrs[0].attempts, 2, 'Selection/recheck never resets or consumes stage attempts')
  assert.equal(decide({ activePrs: [{ ...entry, nextCheckAt: futureTime }], candidates: [candidate(1), candidate(3)] }).next, 3)
}
const filtered = decide({ activePrs: [tracked(1), tracked(4)], candidates: [candidate(1), candidate(4)], onlyPr: 4 })
assert.equal(filtered.next, 4)
assert.equal(filtered.activePrs.length, 2, '--pr never discards other active plans')
assert.equal(decide({ candidates: [candidate(1, { state: 'merged' }), candidate(2)] }).activePrs.length, 0, 'Merged/closed/no-authorization records leave active scheduling')
assert.equal(nextCiCheck({ now: scheduleNow }), '2026-10-31T14:05:00.000Z')
assert.equal(nextCiCheck({ now: scheduleNow, elapsedMs: 120000, completedDurationsMs: [240000, 300000, 600000] }), '2026-10-31T14:03:00.000Z')
assert.equal(nextCiCheck({ now: scheduleNow, elapsedMs: 900000, completedDurationsMs: [300000] }), '2026-10-31T14:01:00.000Z', 'Overdue pending CI gets a future minimum rather than busy polling')
const restoreInput = { repository: 'open-mercato/skills', currentUser: 'pkarw', now: scheduleNow, recovered: [tracked(1)] }
for (const raw of [undefined, '', '{corrupt']) {
  const restored = restoreScheduler({ ...restoreInput, raw })
  assert.equal(restored.state.activePrs[0].number, 1, 'Missing/deleted/corrupt file recovers plan from authenticated own status checkpoints')
  assert.equal(restored.quarantine, raw === '{corrupt')
}
const oldState = { version: 1, repository: 'open-mercato/skills', currentUser: 'pkarw', updatedAt: earlierTime, activePrs: [tracked(1)] }
assert.equal(restoreScheduler({ ...restoreInput, raw: JSON.stringify(oldState), reset: true }).state.activePrs.length, 0, 'Reset starts empty without replaying recovered or old handoff queues')
assert.equal(oldState.activePrs[0].attempts, 2, 'Reset does not mutate source attempt/evidence records')
for (const change of [{ currentUser: 'foreign-user' }, { repository: 'foreign/repo' }, { version: 2 }]) {
  assert.throws(() => restoreScheduler({ ...restoreInput, raw: JSON.stringify({ ...oldState, ...change }), reset: true }), /Foreign or unsupported/, 'Reset cannot overwrite foreign state')
}
assert.throws(() => restoreScheduler({ ...restoreInput, recovered: [{ ...tracked(1), nextCheckAt: 'invalid' }] }), /Invalid scheduler checkpoints; preserve original state/)
const heartbeat = checkpointPlan(tracked(1), { heartbeat: scheduleNow, instanceId: 'new-instance' }, scheduleNow)
assert.equal(heartbeat.updatedAt, earlierTime, 'Heartbeat/instance changes do not masquerade as plan progress')
assert.equal(heartbeat.lastWorkedAt, earlierTime)
const progress = checkpointPlan(tracked(1), { nextAction: 'Review fresh head' }, scheduleNow, true)
assert.equal(progress.updatedAt, scheduleNow)
assert.equal(progress.lastWorkedAt, scheduleNow)
const moved = replaceTracked([tracked(1), tracked(3)], 1, { ...progress, number: 4 })
assert.equal(moved.some(entry => entry.number === 1), false)
assert.equal(moved.filter(entry => entry.number === 4).length, 1, 'Replacement moves one active record atomically')
assert.equal(moved.find(entry => entry.number === 4).nextAction, progress.nextAction)
assert.match(scheduler, /nonblocking OS advisory file lock/)
assert.match(scheduler, /Never unlink or replace the lock inode/)
assert.match(scheduler, /contending instance\nleaves the file and tracker untouched/)
assert.match(scheduler, /Do not leave a lock\nhelper running across model turns/)
assert.match(scheduler, /Merge \*\*only that owned row\*\*/)
assert.match(scheduler, /flush it,\nand atomically rename it/)
assert.match(scheduler, /search the full comment history first; create only when no own marker exists/)
assert.match(scheduler, /Do not\n  unassign anyone, delete comments, clear `in-progress`\/blocks, reset attempts/)
assert.match(scheduler, /pending follow-up filing\nin the separate run handoff even after removing its PR/)
assert.match(skill, /\*\*assign-pr\*\* `CURRENT_USER`, verify the assignment/)
assert.match(status, /\*\*updatedAt:\*\*/)
assert.match(status, /Scheduler checkpoint/)
console.log('PASS: executable durable scheduler resumes due/recent/owned work, avoids future-CI starvation and polling, recovers/reset state safely, preserves attempts/other PRs and checkpoints semantic progress/replacements')

const reservation = { instanceId: 'instance-a', runId: 'run-a', token: 'token-a' }
const reservationInput = { reservation, ...reservation, ownerStatus: 'live' }
assert.equal(reservationAllows(reservationInput), true)
for (const change of [{ instanceId: 'instance-b' }, { runId: 'run-b' }, { token: 'stale-token' }, { ownerStatus: 'dead' }, { ownerStatus: 'unknown' }]) {
  assert.equal(reservationAllows({ ...reservationInput, ...change }), false, 'Fencing rejects foreign/stale/unknown actors before any mutation')
}
assert.equal(mayReclaim({ ownerStatus: 'dead', delegatedStatuses: ['dead'] }), true)
for (const change of [{ ownerStatus: 'live', delegatedStatuses: ['dead'] }, { ownerStatus: 'unknown', delegatedStatuses: [] }, { ownerStatus: 'dead', delegatedStatuses: ['live'] }, { ownerStatus: 'dead', delegatedStatuses: ['unknown'] }, { ownerStatus: 'dead' }]) {
  assert.equal(mayReclaim(change), false, 'Heartbeat age or dead parent alone never permits takeover while delegated work may survive')
}
const protectedReset = restoreScheduler({ ...restoreInput, raw: JSON.stringify(oldState), reset: true, protectedNumbers: [1] })
assert.equal(protectedReset.state.activePrs[0].number, 1, 'Reset preserves foreign live/unknown reservations')
assert.equal(decide({ activePrs: protectedReset.state.activePrs, candidates: [candidate(1, { claimable: false }), candidate(3), candidate(2, { assignees: ['pkarw'] })], resetAdmission: true }).next, 3, 'Reset uses old queue ordering while protecting live reservation')
assert.match(runLog, /Recover the in-flight plan, then schedule it/)
assert.doesNotMatch(runLog, /Its `in-progress` claim is this skill's own stale claim/)
console.log('PASS: short transaction locks and fencing preserve live/unknown reservations through reset and reject stale owner or delegated-work takeover')

const reservedEntry = { ...tracked(1), reservation: { ...reservation, host: 'machine', pid: 123, processStartedAt: earlierTime, delegatedHandles: [] } }
assert.equal(decide({ activePrs: [reservedEntry], candidates: [candidate(1, { state: 'merged' }), candidate(3)] }).activePrs.length, 1, 'Terminal reserved row survives until final fenced claim cleanup')
assert.throws(() => restoreScheduler({ ...restoreInput, raw: JSON.stringify({ ...oldState, activePrs: [{ ...tracked(1), reservation: { instanceId: 'partial' } }] }), reset: true }), /ownership unknown/, 'Malformed reservation cannot be wiped by reset/corruption recovery')
assert.equal(restoreScheduler({ ...restoreInput, raw: JSON.stringify({ ...oldState, activePrs: [reservedEntry] }) }).state.activePrs.length, 1)
for (const timestamp of ['2026-11-05T22:51:40Z', '2026-11-05T22:51:40.5Z', '2026-11-05T22:51:40.569516Z', '2026-11-05T22:51:40.569516+00:00', '2026-11-05T22:51:40.569516123+00:00']) {
  const entry = { ...reservedEntry, updatedAt: timestamp, lastWorkedAt: timestamp, nextCheckAt: timestamp,
    reservation: { ...reservedEntry.reservation, processStartedAt: timestamp } }
  const input = { ...oldState, updatedAt: timestamp, activePrs: [entry] }
  const restored = restoreScheduler({ ...restoreInput, raw: JSON.stringify(input) })
  assert.equal(restored.quarantine, false, 'Equivalent UTC timestamps must not quarantine valid queue state')
  assert.equal(JSON.stringify(restored.state.activePrs[0].reservation), JSON.stringify(entry.reservation), 'Process-start precision is ownership identity and must remain byte-for-byte unchanged')
}
for (const timestamp of ['invalid', '2026-02-30T22:51:40Z', '2026-11-05T24:51:40Z', '2026-11-05T22:51:40', '2026-11-05T22:51:40+01:00', '2026-11-05T22:51:40-00:00']) {
  const entry = { ...reservedEntry, reservation: { ...reservedEntry.reservation, processStartedAt: timestamp } }
  assert.throws(() => restoreScheduler({ ...restoreInput, raw: JSON.stringify({ ...oldState, activePrs: [entry] }) }), /ownership unknown/)
}
const legacyRows = Array.from({ length: 92 }, (_, index) => {
  const entry = { ...tracked(index + 1), updatedAt: '2026-11-05T22:51:40.569516+00:00', nextCheckAt: null,
    attempts: { review: 2, qa: 1 }, findings: [{ id: 'finding', status: 'open' }],
    protectedApproval: { actor: 'human', head: qaHead, evidence: 'approval-url' },
    readyAt: earlierTime, readyHead: qaHead, readyPolicy: { base: 'target', requireIndependentReview: true },
    mergeableDurationMs: 1000, plan: [{ step: 'Review', status: 'failed', evidence: 'finding-url' }, { step: 'QA', status: 'pass', evidence: 'qa-url' }] }
  delete entry.lastWorkedAt
  delete entry.reason.gate
  delete entry.reason.retryWhen
  if (index === 2) delete entry.reason.evidence
  if (index === 0) entry.reservation = { ...reservedEntry.reservation, processStartedAt: '2026-11-05T22:51:40.569516+00:00' }
  if (index === 1) delete entry.plan
  return entry
})
const legacyInput = { ...oldState, activePrs: legacyRows, dismissedPrs: [123], queue: [{ number: 123 }] }
const legacyBefore = JSON.stringify(legacyInput)
const restoredLegacy = restoreScheduler({ ...restoreInput, raw: legacyBefore })
assert.equal(restoredLegacy.quarantine, false)
assert.equal(restoredLegacy.state.activePrs.length, 92, 'Known legacy shapes recover the complete nonempty queue')
assert.equal(JSON.stringify(restoredLegacy.state.dismissedPrs), JSON.stringify(legacyInput.dismissedPrs))
assert.equal(JSON.stringify(restoredLegacy.state.queue), JSON.stringify(legacyInput.queue))
for (const [index, entry] of restoredLegacy.state.activePrs.entries()) {
  const previous = legacyRows[index]
  for (const key of ['number', 'attempts', 'findings', 'protectedApproval', 'reservation']) {
    assert.equal(JSON.stringify(entry[key]), JSON.stringify(previous[key]), `Recovery preserves ${key}`)
  }
  assert.equal(entry.lastWorkedAt, null, 'Missing work time remains unknown rather than fabricated')
  assert.equal(entry.nextCheckAt, scheduleNow, 'Missing schedule is due for cheap reconciliation')
  assert.equal(JSON.stringify(entry.legacyReadyPolicy), JSON.stringify(previous.readyPolicy))
  assert.equal(entry.readyPolicy, null, 'Legacy object policy never grants current readiness')
  assert.equal(entry.readyAt, null)
  assert.equal(entry.readyHead, null)
  assert.equal(entry.mergeableDurationMs, null)
  assert.equal(entry.reason.evidence.length, 0)
  if (previous.plan) {
    assert.equal(entry.plan[0].status, 'blocked')
    assert.equal(entry.plan[0].legacyStatus, 'failed')
    assert.equal(entry.plan[0].evidence, 'finding-url')
    assert.equal(entry.plan[1].status, 'done')
    assert.equal(entry.plan[1].legacyStatus, 'pass')
    assert.equal(entry.plan[1].evidence, 'qa-url')
  } else assert.equal(entry.plan.length, 0, 'Absent plan is unknown work, never inferred completed work')
}
assert.equal(JSON.stringify(legacyInput), legacyBefore, 'Recovery does not mutate caller-owned checkpoint records')
const legacyRoundTrip = restoreScheduler({ ...restoreInput, raw: JSON.stringify(restoredLegacy.state) })
assert.equal(JSON.stringify(legacyRoundTrip.state), JSON.stringify(restoredLegacy.state), 'Persisted migration is idempotent')
assert.equal(checkpointPlan(restoredLegacy.state.activePrs[0], { heartbeat: scheduleNow }, scheduleNow).lastWorkedAt, null, 'A heartbeat never invents legacy work recency')
assert.equal(decide({ activePrs: [restoredLegacy.state.activePrs[0]], candidates: [candidate(1, { claimable: false }), candidate(2)] }).next, 2, 'Restored foreign reservations stay fenced from admission')
for (const change of [{ nextCheckAt: 'invalid' }, { plan: [{ step: 'Review', status: 'unsupported' }] }, { reason: { summary: 'partial' } }, { readyPolicy: { base: 'new' }, legacyReadyPolicy: { base: 'old' } }]) {
  const input = { ...oldState, activePrs: [{ ...reservedEntry, ...change }] }
  assert.throws(() => restoreScheduler({ ...restoreInput, raw: JSON.stringify(input) }), /preserve|ownership/i, 'Unsupported checkpoint data cannot silently discard a protected reservation')
}
const malformedRecovered = { ...reservedEntry, reservation: { instanceId: 'unknown' } }
assert.throws(() => restoreScheduler({ ...restoreInput, recovered: [malformedRecovered] }), /ownership unknown/)
const legacyRecovered = restoreScheduler({ ...restoreInput, recovered: legacyRows })
assert.equal(legacyRecovered.state.activePrs.length, 92, 'Authenticated legacy status checkpoints use the same compatibility path')
for (const change of [{ nextCheckAt: 'invalid' }, { nextCheckAt: 42 }, { readyAt: 'invalid' }, { readyHead: {} }, { mergeableDurationMs: -1 }, { mergeableDurationMs: 'invalid' }]) {
  const entry = { ...reservedEntry, readyPolicy: { base: 'target' }, ...change }
  const before = JSON.stringify(entry)
  const raw = JSON.stringify({ ...oldState, activePrs: [entry] })
  assert.throws(() => restoreScheduler({ ...restoreInput, raw }), /preserve/, 'Readiness migration cannot hide supplied invalid schedule or readiness fields')
  assert.throws(() => restoreScheduler({ ...restoreInput, recovered: [entry] }), /preserve/, 'Recovered legacy checkpoints validate supplied data before overwriting it')
  assert.equal(JSON.stringify(entry), before, 'Failed recovery preserves the source record and reservation')
}
for (const nextCheckAt of [undefined, null, futureTime]) {
  const entry = { ...reservedEntry, readyPolicy: { base: 'target' }, nextCheckAt }
  const result = restoreScheduler({ ...restoreInput, recovered: [entry] })
  assert.equal(result.state.activePrs[0].nextCheckAt, scheduleNow, 'Missing, null and valid schedules remain due for legacy readiness reconciliation')
}
const legacyReset = restoreScheduler({ ...restoreInput, raw: legacyBefore, reset: true, protectedNumbers: [1] })
assert.equal(legacyReset.state.activePrs.length, 1)
assert.equal(JSON.stringify(legacyReset.state.activePrs[0].reservation), JSON.stringify(legacyRows[0].reservation), 'Reset preserves the exact protected legacy reservation')
assert.equal(legacyReset.state.activePrs[0].attempts.review, 2)
for (const raw of ['false', '0', '[]', JSON.stringify({ ...oldState, activePrs: [{ ...tracked(1), readyPolicy: [] }] })]) {
  assert.throws(() => restoreScheduler({ ...restoreInput, raw }), /unsupported|preserve/i, 'Unrecognized parseable state never becomes an empty queue')
}
assert.equal(decide({ activePrs: [{ ...tracked(1), lastWorkedAt: null }, tracked(4)], candidates: [candidate(1), candidate(4)] }).next, 4, 'Known actual work sorts ahead of unknown legacy recency')
assert.equal(decide({ activePrs: [{ ...tracked(1), reason: { ...tracked(1).reason, gate: 'unassessed' }, nextCheckAt: futureTime }], candidates: [candidate(1, { actionable: false, inspectionAllowed: true, claimable: false })] }).inspectionOnly, true, 'Legacy unassessed reasons receive a fenced cheap inspection')
console.log('PASS: scheduler recovers legacy UTC timestamps and all checkpoint rows without granting readiness or weakening ownership')
let released = false
const finalized = await finalizeTracked({ activePrs: [reservedEntry], number: 1, ownsReservation: true, releaseOwnedClaim: () => { released = true } })
assert.equal(released, true)
assert.equal(finalized.length, 0, 'Delete only after the final owned tracker cleanup succeeds')
await assert.rejects(() => finalizeTracked({ activePrs: [reservedEntry], number: 1, ownsReservation: true, releaseOwnedClaim: async () => { throw new Error('tracker unavailable') } }), /tracker unavailable/)
assert.equal(reservedEntry.number, 1, 'Partial cleanup failure retains the caller state for retry')
await assert.rejects(() => finalizeTracked({ activePrs: [reservedEntry], number: 1, ownsReservation: false, releaseOwnedClaim: () => { throw new Error('must not call') } }), /verified before cleanup/)
let resolveCleanup
const cleanupPending = new Promise(resolve => { resolveCleanup = resolve })
let cleanupFinished = false
const waitingFinalization = finalizeTracked({ activePrs: [reservedEntry], number: 1, ownsReservation: true, releaseOwnedClaim: () => cleanupPending }).then(rows => { cleanupFinished = true; return rows })
await Promise.resolve()
assert.equal(cleanupFinished, false, 'An unresolved async tracker cleanup must retain the row')
resolveCleanup()
assert.equal((await waitingFinalization).length, 0)
assert.match(stages, /child task context \(no new CLI flags\)/)
console.log('PASS: terminal cleanup is fenced and precedes row removal; malformed ownership stays protected through reset')

const independentPolicy = read('skills/om-auto-merge-buddy/references/independent-review.md')
const policyCode = independentPolicy.match(/```javascript\n([\s\S]*?)\n```/)[1]
const { resolveAutomergePolicy, independentReviewDecision } = runInNewContext(`${policyCode}\n({resolveAutomergePolicy, independentReviewDecision})`)
assert.equal(resolveAutomergePolicy({}).mode, 'prepare-and-merge', 'Missing mode defaults to actual guarded merge')
assert.equal(resolveAutomergePolicy({}).requireIndependentReview, false)
assert.equal(resolveAutomergePolicy({ config: { automerge: { mode: 'prepare-to-merge', requireIndependentReview: true } } }).mode, 'prepare-to-merge', 'Explicit configured preparation-only mode stays honored')
assert.equal(resolveAutomergePolicy({ config: { automerge: { mode: 'prepare-to-merge' } }, mode: 'prepare-and-merge' }).mode, 'prepare-and-merge')
assert.equal(resolveAutomergePolicy({ config: { automerge: { mode: 'prepare-and-merge' } }, mode: 'prepare-to-merge' }).mode, 'prepare-to-merge')
assert.equal(resolveAutomergePolicy({ config: { automerge: { requireIndependentReview: true } }, skipReview: true }).requireIndependentReview, false, 'Explicit skip overrides config true')
assert.equal(resolveAutomergePolicy({ config: { automerge: { requireIndependentReview: false } }, requireReview: true }).requireIndependentReview, true)
assert.equal(resolveAutomergePolicy({ requireReview: true }).independentReviewSource, 'cli')
assert.equal(resolveAutomergePolicy({ config: { automerge: { requireIndependentReview: false } } }).independentReviewSource, 'config')
for (const input of [{ requireReview: true, skipReview: true }, { mode: 'invalid' }, { config: { automerge: { mode: null } } }, { config: { automerge: { requireIndependentReview: 'false' } } }, { config: { automerge: { requireIndependentReview: null } } }, { config: { automerge: { requireIndependentReview: 0 } } }]) {
  assert.throws(() => resolveAutomergePolicy(input), /Conflicting|Invalid/, 'Invalid or conflicting merge policy never silently falls back')
}
const nativeApproval = { author: 'human-reviewer', type: 'User', writeAccess: true, isBot: false, state: 'APPROVED', commit: qaHead, submittedAt: earlierTime, url: 'https://example.invalid/review/1' }
const nativeInput = { required: false, head: qaHead, author: 'pr-author', currentUser: 'pkarw', automationApproved: true, unresolvedFindings: false }
const nativeDecision = extra => independentReviewDecision({ ...nativeInput, ...extra })
assert.equal(nativeDecision({}).outcome, 'pass', 'Author comment code approval holds without a native review by default')
assert.equal(nativeDecision({ reviews: [{ ...nativeApproval, state: 'CHANGES_REQUESTED' }] }).outcome, 'pass', 'Stale native state alone does not block default after inherited findings are resolved')
for (const required of [false, true]) {
  assert.equal(nativeDecision({ required, automationApproved: false, reviews: [nativeApproval] }).outcome, 'review-required', 'Human native review never replaces automatic code review')
  assert.equal(nativeDecision({ required, unresolvedFindings: true, reviews: [nativeApproval] }).outcome, 'review-required', 'Actual objections always route to autofix')
}
assert.equal(nativeDecision({ required: true }).outcome, 'waiting-human', 'A later strict invocation does not reuse a default skip policy')
assert.equal(nativeDecision({ required: true, reviews: [nativeApproval] }).outcome, 'pass')
assert.equal(nativeDecision({ required: true, reviews: [nativeApproval], reviewsComplete: false }).outcome, 'waiting-human')
for (const change of [{ author: 'pr-author' }, { author: 'pkarw' }, { isBot: true }, { type: 'Bot' }, { writeAccess: false }, { state: 'COMMENTED' }, { state: 'DISMISSED' }, { commit: 'b'.repeat(40) }]) {
  assert.equal(nativeDecision({ required: true, reviews: [{ ...nativeApproval, ...change }] }).outcome, 'waiting-human', 'Strict approval must be fresh native current-head independent human evidence')
}
assert.equal(nativeDecision({ required: true, reviews: [nativeApproval, { ...nativeApproval, state: 'DISMISSED', submittedAt: scheduleNow }] }).outcome, 'waiting-human')
assert.equal(nativeDecision({ required: true, reviews: [nativeApproval, { ...nativeApproval, author: 'another-human', state: 'CHANGES_REQUESTED', submittedAt: scheduleNow }] }).outcome, 'waiting-human')
assert.equal(nativeDecision({ required: true, reviews: [nativeApproval, { ...nativeApproval, state: 'COMMENTED', submittedAt: scheduleNow }] }).outcome, 'pass', 'Ordinary comments do not revoke a native approval')
assert.match(stages, /no mode or host bypass may bypass\nthat requirement/)
assert.match(independentPolicy, /Do not rerun a producing\nstage, consume an attempt/)
const repoAutomerge = JSON.parse(read('.ai/agentic.config.json')).automerge
assert.equal(repoAutomerge.mode, 'prepare-and-merge')
assert.equal(repoAutomerge.requireIndependentReview, false)
for (const document of [read('skills/om-setup-agent-pipeline/SKILL.md'), read('skills/om-setup-agent-pipeline/references/config-capabilities.md')]) {
  assert.match(document, /requireIndependentReview/)
  assert.match(document, /prepare-and-merge/)
}
console.log('PASS: config-first mode/native policy defaults to guarded merge without native wait; CLI overrides, strict evidence, new objections, stale status and invalid flags are enforced')

const journalCode = [...scheduler.matchAll(/```javascript\n([\s\S]*?)\n```/g)][1][1]
const upsertMergedJournal = runInNewContext(`${journalCode}\nupsertMergedJournal`, { URL })
const mergedRecord = { repository: 'open-mercato/skills', number: 1, url: 'https://example.invalid/pr/1', outcome: 'merged', mergedAt: scheduleNow, updatedAt: scheduleNow, head: qaHead, mergeSha: 'c'.repeat(40), base: 'main', plan: [{ step: 'Merge', status: 'done' }], nextAction: 'None', evidence: ['https://example.invalid/review/1'], statusCommentUrl: 'https://example.invalid/status/1', reservation }
const firstJournal = upsertMergedJournal({ record: mergedRecord })
assert.equal(firstJournal.day, '2026-10-31')
assert.equal(firstJournal.jsonl.trim().split('\n').length, 1)
assert.equal(JSON.parse(firstJournal.jsonl).reservation, undefined, 'Public merge journal excludes owner token/process internals')
const retryJournal = upsertMergedJournal({ raw: firstJournal.jsonl, record: mergedRecord })
assert.equal(retryJournal.jsonl, firstJournal.jsonl, 'Retry is exactly idempotent')
const updatedJournal = upsertMergedJournal({ raw: firstJournal.jsonl, record: { ...mergedRecord, nextAction: 'Follow up issue', updatedAt: '2026-11-01T02:00:00.000Z' } })
assert.equal(updatedJournal.day, '2026-10-31', 'Late status updates stay in tracker-confirmed mergedAt UTC day')
assert.equal(updatedJournal.jsonl.trim().split('\n').length, 1)
assert.equal(JSON.parse(updatedJournal.jsonl).nextAction, 'Follow up issue')
assert.equal(upsertMergedJournal({ raw: updatedJournal.jsonl, record: mergedRecord }).jsonl, updatedJournal.jsonl, 'Stale retry preserves newest final status')
const distinctJournal = upsertMergedJournal({ raw: updatedJournal.jsonl, record: { ...mergedRecord, number: 2 } })
assert.equal(distinctJournal.jsonl.trim().split('\n').length, 2, 'Other merged PR rows survive upsert')
assert.equal(upsertMergedJournal({ raw: firstJournal.jsonl + firstJournal.jsonl, record: mergedRecord }).jsonl.trim().split('\n').length, 1, 'Preexisting duplicates normalize to one latest row per repo+PR')
for (const input of [{ raw: '{malformed', record: mergedRecord }, { record: { ...mergedRecord, outcome: 'ready' } }, { record: { ...mergedRecord, outcome: 'closed' } }, { record: { ...mergedRecord, mergedAt: null } }, { raw: firstJournal.jsonl, record: { ...mergedRecord, mergedAt: '2026-11-01T00:00:00.000Z' } }]) {
  assert.throws(() => upsertMergedJournal(input), /JSON|Confirmed|Malformed/, 'Malformed/unmerged/wrong-day journal input must fail without deleting active state')
}
const finalizationOrder = []
await finalizeTracked({ activePrs: [reservedEntry], number: 1, ownsReservation: true, releaseOwnedClaim: async () => { finalizationOrder.push('status-and-claim') }, mergedRecord, writeMergedJournal: async () => { finalizationOrder.push('journal') } })
assert.deepEqual(finalizationOrder, ['status-and-claim', 'journal'], 'Confirm/mirror/claim cleanup precedes durable journal and row deletion')
await assert.rejects(() => finalizeTracked({ activePrs: [reservedEntry], number: 1, ownsReservation: true, releaseOwnedClaim: async () => {}, mergedRecord, writeMergedJournal: async () => { throw new Error('journal write failed') } }), /journal write failed/)
assert.equal(reservedEntry.number, 1, 'Journal failure retains source row for cleanup retry')
assert.doesNotMatch(status.match(/```json\n([\s\S]*?)\n```/)[1], /reservation|token|processStartedAt|delegatedHandles/)
console.log('PASS: daily UTC confirmed-merge JSONL upserts latest status exactly once, preserves other PRs, excludes private ownership and retains cleanup after write failure')

const loaderTemp = mkdtempSync(join(tmpdir(), 'merge-buddy-policy-'))
try {
  const configPath = join(loaderTemp, 'config.json')
  for (const loaderPath of ['skills/om-auto-merge-buddy/references/agentic-setup.md', 'skills/om-setup-agent-pipeline/references/config-capabilities.md']) {
    const loader = read(loaderPath)
    for (const [slot, fixtures] of [
      ['AUTOMERGE_MODE', [[{}, 'prepare-and-merge'], [{ mode: 'prepare-to-merge' }, 'prepare-to-merge'], [{ mode: null }, null], [{ mode: 'invalid' }, null]]],
      ['DEFAULT_TO_HUMAN_QA', [[{}, 'false'], [{ defaultToHumanQa: false }, 'false'], [{ defaultToHumanQa: true }, 'true'], [{ defaultToHumanQa: null }, null], [{ defaultToHumanQa: 'false' }, null]]],
      ['REQUIRE_INDEPENDENT_REVIEW', [[{}, 'false'], [{ requireIndependentReview: false }, 'false'], [{ requireIndependentReview: true }, 'true'], [{ requireIndependentReview: null }, null], [{ requireIndependentReview: 'false' }, null], [{ requireIndependentReview: 1 }, null]]],
    ]) {
      const line = loader.split('\n').find(value => value.startsWith(slot + '='))
      assert.ok(line, `Missing shipped policy loader ${slot}`)
      for (const [automerge, expected] of fixtures) {
        writeFileSync(configPath, JSON.stringify({ automerge }))
        const loaded = spawnSync('bash', ['-eu'], { input: `${line}\nprintf '%s' "$${slot}"\n`, env: { ...process.env, CONFIG: configPath }, encoding: 'utf8' })
        assert.ifError(loaded.error)
        if (expected === null) assert.notEqual(loaded.status, 0, `${slot}: invalid policy must stop loader`)
        else { assert.equal(loaded.status, 0, loaded.stderr); assert.equal(loaded.stdout, expected) }
      }
    }
  }
} finally { rmSync(loaderTemp, { recursive: true, force: true }) }
console.log('PASS: actual shipped config loaders preserve false, honor explicit prepare mode and reject null/string/number policy values')

const timingStart = readinessTiming({ now: '2026-10-31T12:00:00.000Z', firstAction: true })
assert.equal(timingStart.firstStartedAt, '2026-10-31T12:00:00.000Z')
const timingReady = readinessTiming({ previous: timingStart, now: '2026-10-31T13:30:00.000Z', ready: true, head: qaHead, policy: 'review=skipped;risk=enforced;ci=strict' })
assert.equal(timingReady.mergeableDurationMs, 5400000, 'Known readiness is 1h30m of wallclock including CI waits')
assert.equal(readinessTiming({ previous: timingReady, now: futureTime, ready: true, head: qaHead, policy: timingReady.readyPolicy }).readyAt, timingReady.readyAt, 'Valid rechecks never move readiness/start timestamps')
const invalidatedTiming = readinessTiming({ previous: timingReady, now: scheduleNow })
assert.equal(invalidatedTiming.readyAt, null)
assert.equal(invalidatedTiming.firstReadyAt, timingReady.firstReadyAt)
const rereadyTiming = readinessTiming({ previous: invalidatedTiming, now: scheduleNow, ready: true, head: 'b'.repeat(40), policy: timingReady.readyPolicy })
assert.equal(rereadyTiming.readyAt, scheduleNow)
assert.equal(rereadyTiming.mergeableDurationMs, 7200000, 'Re-readiness uses actual new head endpoint and immutable original start')
assert.equal(readinessTiming({ previous: timingReady, now: scheduleNow, ready: true, head: qaHead, policy: 'review=required;risk=enforced;ci=strict' }).readyAt, scheduleNow, 'Policy change requires fresh readiness time')
assert.equal(readinessTiming({ now: scheduleNow, ready: true, head: qaHead, policy: 'review=skipped' }).mergeableDurationMs, null, 'Legacy unknown starts never become zero or fabricated elapsed')
const resetTiming = restoreScheduler({ ...restoreInput, raw: JSON.stringify(oldState), reset: true, recovered: [{ ...tracked(1), ...timingReady }] })
assert.equal(resetTiming.state.activePrs.length, 0)
assert.equal(readinessTiming({ previous: timingReady, now: futureTime }).firstStartedAt, timingReady.firstStartedAt, 'Readmitting after reset can preserve authenticated historical start without restoring queue')
const replacementTiming = replaceTracked([{ ...tracked(1), ...timingReady }], 1, { ...tracked(4), head: 'b'.repeat(40) })[0]
assert.equal(replacementTiming.firstStartedAt, timingReady.firstStartedAt)
assert.equal(replacementTiming.readyAt, null)
assert.equal(replacementTiming.startedFromPr, 1)
assert.equal(readinessTiming({ previous: { firstStartedAt: futureTime }, now: scheduleNow, ready: true, head: qaHead, policy: 'review=skipped' }).mergeableDurationMs, null, 'Negative timing remains unknown')
const timedJournal = upsertMergedJournal({ record: { ...mergedRecord, ...timingReady, mergedAt: '2026-10-31T14:00:00.000Z' } })
assert.equal(JSON.parse(timedJournal.jsonl).mergeableDurationMs, 5400000)
assert.equal(JSON.parse(timedJournal.jsonl).mergedDurationMs, 7200000)
assert.equal(JSON.parse(upsertMergedJournal({ record: { ...mergedRecord, title: 'Measured release title' } }).jsonl).title, 'Measured release title', 'Journal history preserves actual tracker PR titles')
assert.match(scheduler, /statusCommentUrl` from the actual verified comment/)
assert.equal(JSON.parse(upsertMergedJournal({ record: mergedRecord }).jsonl).mergeableDurationMs, null)
console.log('PASS: measured wallclock timing preserves first action, invalidates head/policy readiness and keeps legacy/negative durations unknown across resumes/reset/replacement')

const dashboardReference = read('skills/om-auto-merge-buddy/references/dashboard.md')
const dashboardOptions = runInNewContext(`${dashboardReference.match(/```javascript\n([\s\S]*?)\n```/)[1]}\ndashboardOptions`)
assert.equal(dashboardOptions().port, 5050)
assert.equal(dashboardOptions({ noDashboard: true }).enabled, false)
for (const port of [0, -1, 65536, '5e3', '1.5', 'unknown']) assert.throws(() => dashboardOptions({ port }), /Invalid/)
assert.match(dashboardReference, /skips startup \*\*and all health\/network probes\*\*/)
const dashboardModule = await import('../skills/om-auto-merge-buddy/scripts/dashboard.mjs')
for (const port of [0, -1, 65536, '5e3', '1.5', 'bad']) assert.throws(() => dashboardModule.parsePort(port), /Port/)
assert.equal(dashboardModule.safeUrl('javascript:alert(1)'), null)
assert.equal(dashboardModule.safeUrl('https://user:secret@example.invalid'), null)
assert.equal(dashboardModule.safeUrl('https://github.com/open-mercato/skills/pull/158'), 'https://github.com/open-mercato/skills/pull/158')
const normalizedTiming = dashboardModule.normalizeRecord({ ...mergedRecord, ...timingReady, mergedAt: '2026-10-31T14:00:00.000Z' })
assert.equal(normalizedTiming.mergeableDurationMs, 5400000)
assert.equal(dashboardModule.normalizeRecord({ ...mergedRecord, firstReadyAt: earlierTime, readyAt: null, mergeableDurationMs: 1 }).mergeableDurationMs, null, 'Dashboard must not revive invalidated readiness or trust raw duration')
const summaryTiming = dashboardModule.summarizeDurations([normalizedTiming, dashboardModule.normalizeRecord(mergedRecord)])
assert.equal(summaryTiming.total, 2)
assert.equal(summaryTiming.known, 1)
assert.equal(summaryTiming.averageMs, 5400000)
assert.equal(summaryTiming.medianMs, 5400000)
const dashboardRoot = mkdtempSync(join(tmpdir(), 'merge-buddy-dashboard-'))
let dashboardServer
const reservePort = createHttpServer()
try {
  await new Promise(resolveListen => reservePort.listen(0, '127.0.0.1', resolveListen))
  const dashboardPort = reservePort.address().port
  await new Promise(resolveClose => reservePort.close(resolveClose))
  const meta = join(dashboardRoot, '.ai', 'meta')
  mkdirSync(meta, { recursive: true })
  const publicState = { version: 1, repository: 'open-mercato/skills', currentUser: 'pkarw', updatedAt: scheduleNow, activePrs: [{ ...tracked(1), ...timingReady, head: qaHead, reservation: { token: 'PRIVATE-NEVER-SERVE', host: 'PRIVATE-HOST', pid: 999 } }, { ...tracked(3), head: qaHead }], queue: [{ number: 1, title: 'Duplicate queued' }, { number: 2, title: '<img src=x onerror=alert(1)>', url: 'javascript:alert(1)', outcome: 'queued', assignees: ['pkarw'] }] }
  writeFileSync(join(meta, 'merge-buddy.json'), JSON.stringify(publicState))
  writeFileSync(join(meta, 'merge-buddy-merged-2026-10-31.jsonl'), timedJournal.jsonl)
  const started = await dashboardModule.startDashboard({ root: dashboardRoot, port: dashboardPort })
  dashboardServer = started.server
  const response = await fetch(started.url + '/api/state')
  const stateData = await response.json()
  assert.equal(stateData.activePrs[0].repository, 'open-mercato/skills', 'Active rows inherit top-level repository for active-to-merged identity')
  assert.equal(stateData.queue.length, 1, 'Active rows win queue duplicates')
  assert.equal(stateData.queue[0].url, null)
  assert.equal(JSON.stringify(stateData).includes('PRIVATE-'), false, 'Only public whitelisted metadata is exposed')
  assert.equal((await fetch(started.url + '/api/state', { method: 'POST' })).status, 405)
  assert.equal((await fetch(started.url + '/.env')).status, 404)
  assert.equal((await fetch(started.url + '/api/merged?day=../../secret')).status, 400)
  const foreignHostStatus = await new Promise((resolveStatus, rejectRequest) => {
    const request = makeHttpRequest(started.url + '/api/state', { headers: { Host: 'attacker.invalid' } }, response => { response.resume(); resolveStatus(response.statusCode) })
    request.once('error', rejectRequest); request.end()
  })
  assert.equal(foreignHostStatus, 403)
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/)
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  const html = await (await fetch(started.url)).text()
  const scripts = [...html.matchAll(/<script nonce="[^"]+">([\s\S]*?)<\/script>/g)].map(match => match[1])
  assert.equal(scripts.length, 3, 'React, ReactDOM and app are embedded in one offline response')
  const reactContext = {}
  reactContext.self = reactContext
  runInNewContext(scripts[0], reactContext)
  assert.equal(reactContext.React.version, '18.3.1', 'Embedded runtime is real pinned React')
  const csrfToken = JSON.parse(html.match(/window\.dashboardCsrf=("[A-Za-z0-9_-]+")/)[1])
  const targetRow = stateData.activePrs.find(row => row.number === 3)
  const requestBody = { operation: 'dismiss', repository: 'open-mercato/skills', number: 3, expectedVersion: targetRow.localVersion }
  const commandHeaders = { Origin: started.url, 'Content-Type': 'application/json', 'X-Dashboard-CSRF': csrfToken }
  const postCommand = (body, headers = commandHeaders) => fetch(started.url + '/api/commands', { method: 'POST', headers, body: JSON.stringify(body) })
  assert.equal((await postCommand(requestBody, { ...commandHeaders, 'X-Dashboard-CSRF': 'wrong' })).status, 403)
  assert.equal((await postCommand(requestBody, { ...commandHeaders, Origin: 'https://attacker.invalid' })).status, 403)
  assert.equal((await postCommand(requestBody, { ...commandHeaders, 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await postCommand({ ...requestBody, extra: 'x'.repeat(9000) })).status, 413)
  assert.equal((await postCommand({ ...requestBody, expectedVersion: '0'.repeat(64) })).status, 409)
  assert.equal((await postCommand({ ...requestBody, number: 1, expectedVersion: stateData.activePrs[0].localVersion })).status, 409)
  const beforeCommand = readFileSync(join(meta, 'merge-buddy.json'), 'utf8')
  const publishedResponse = await postCommand(requestBody)
  assert.equal(publishedResponse.status, 202)
  const published = await publishedResponse.json()
  assert.equal(readFileSync(join(meta, 'merge-buddy.json'), 'utf8'), beforeCommand, 'Dashboard command publication never rewrites canonical scheduler state')
  const pendingState = await (await fetch(started.url + '/api/state')).json()
  assert.equal(pendingState.pendingRemovals[0].number, 3)
  assert.equal(pendingState.activePrs.some(row => row.number === 3), false, 'Pending removal is explicit, not falsely acknowledged as applied')
  const undoResponse = await postCommand({ ...requestBody, operation: 'restore', undoOf: published.requestId })
  assert.equal(undoResponse.status, 202)
  const pendingUndo = await (await fetch(started.url + '/api/state')).json()
  assert.equal(pendingUndo.pendingRemovals[0].pendingRestore.undoOf, published.requestId)

  assert.equal((await dashboardModule.ensureDashboard({ root: dashboardRoot, port: dashboardPort })).reused, true)
  const otherRoot = mkdtempSync(join(tmpdir(), 'merge-buddy-other-root-'))
  try { await assert.rejects(() => dashboardModule.ensureDashboard({ root: otherRoot, port: dashboardPort }), /occupied/); assert.equal((await fetch(started.url + '/api/identity')).status, 200) } finally { rmSync(otherRoot, { recursive: true, force: true }) }
  writeFileSync(join(meta, 'merge-buddy.json'), '{corrupt')
  assert.equal((await fetch(started.url + '/api/state')).status, 503)
  writeFileSync(join(meta, 'merge-buddy.json'), JSON.stringify(publicState))
  assert.equal((await fetch(started.url + '/api/state')).status, 200, 'Malformed data recovers on next refresh')
  rmSync(join(meta, 'merge-buddy.json'))
  writeFileSync(join(dashboardRoot, 'private.json'), JSON.stringify(publicState))
  symlinkSync(join(dashboardRoot, 'private.json'), join(meta, 'merge-buddy.json'))
  assert.equal((await fetch(started.url + '/api/state')).status, 503, 'Allowlisted names cannot expose symlink targets')
  const effects = [], timers = [], pendingResponses = []
  let requests = 0
  const reactMock = { createElement: (type, props, ...children) => ({ type, props, children }), useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}], useRef: value => ({ current: value }), useCallback: callback => callback, useEffect: effect => effects.push(effect) }
  const browserContext = { React: reactMock, ReactDOM: { createRoot: () => ({ render: element => element.type() }) }, document: { hidden: false, getElementById: () => ({}) }, window: { addEventListener: () => {}, removeEventListener: () => {} }, AbortController, setInterval: (callback, milliseconds) => { timers.push({ callback, milliseconds }); return timers.length }, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {}, fetch: () => { requests++; return new Promise(resolveResponse => pendingResponses.push(resolveResponse)) } }
  runInNewContext(scripts[2], browserContext)
  const cleanups = effects.map(effect => effect())
  assert.equal(timers[0].milliseconds, 5000, 'Visible polling interval is exactly five seconds')
  assert.equal(requests, 3)
  timers[0].callback(); timers[0].callback()
  assert.equal(requests, 3, 'Pending fetches never overlap on timer ticks')
  for (const resolveResponse of pendingResponses.splice(0)) resolveResponse({ ok: true, json: async () => ({ activePrs: [], queue: [], days: [], records: [], statistics: {} }) })
  await new Promise(resolveTick => setImmediate(resolveTick))
  timers[0].callback()
  assert.equal(requests, 6, 'Completed refresh permits the next five-second refresh')
  cleanups.forEach(cleanup => cleanup?.())
} finally {
  dashboardServer?.closeAllConnections?.()
  if (dashboardServer) await new Promise(resolveClose => dashboardServer.close(resolveClose))
  rmSync(dashboardRoot, { recursive: true, force: true })
}
console.log('PASS: one-file real React dashboard enforces safe loopback/read-only data, private-field stripping, root-scoped reuse, recovery and exact nonoverlapping five-second refresh')

const automaticReason = { code: 'automatic-qa-signoff-pending', summary: 'Current-head QA PASS exists; required approval is absent', gate: 'qa-approval', head: qaHead, humanActionRequired: false, owner: 'om-auto-qa-pr under om-auto-merge-buddy', requiredAction: 'Run orchestrated QA for missing coverage and eligible self-sign-off', whyAgentCannotAct: null, actionLocation: 'Automatic QA stage', actionUrl: 'https://example.invalid/pr/6477', retryWhen: 'Eligible current-head PASS and verified required approval', evidence: ['https://example.invalid/qa/report'] }
const oldReasonRecord = { ...tracked(1), outcome: 'queued-qa', reason: automaticReason, updatedAt: earlierTime }
const changedReason = checkpointPlan(oldReasonRecord, { reason: { ...automaticReason, summary: 'Required override scenario has not been verified on the current head' }, reasonCheckedAt: scheduleNow }, scheduleNow)
assert.equal(changedReason.outcome, 'queued-qa')
assert.equal(changedReason.updatedAt, scheduleNow, 'Changed facts update semantic time even with unchanged outcome')
const reorderedReason = Object.fromEntries(Object.entries(automaticReason).reverse())
assert.equal(checkpointPlan(oldReasonRecord, { reason: reorderedReason, reasonCheckedAt: scheduleNow }, scheduleNow).updatedAt, earlierTime, 'Reason key order and fresh assessment time do not fabricate progress')
const humanReason = { ...automaticReason, code: 'qa-credentials-unavailable', humanActionRequired: true, owner: 'repository maintainer', requiredAction: 'Grant the QA account access to the named test tenant', whyAgentCannotAct: 'Current test account receives permission denied from the required tenant endpoint', actionLocation: 'Tenant access settings', retryWhen: 'The required fixture endpoint authorizes the QA account' }
assert.equal(checkpointPlan(oldReasonRecord, { reason: humanReason }, scheduleNow).updatedAt, scheduleNow)
const reasonJournal = JSON.parse(upsertMergedJournal({ record: { ...mergedRecord, reason: { ...automaticReason, token: 'PRIVATE-DROP' }, reasonCheckedAt: scheduleNow, signals: { cr: 'pass', qa: 'pass', ci: 'pass' }, evidence: { cr: 'https://example.invalid/review', qa: 'https://example.invalid/qa', ci: 'https://example.invalid/ci' }, plan: [{ step: 'QA evidence', status: 'done', provenance: 'reused', actor: 'original reviewer', source: 'QA report', head: qaHead, completedAt: earlierTime, evidence: 'https://example.invalid/qa', token: 'PRIVATE-DROP' }] } }).jsonl)
assert.equal(reasonJournal.reason.summary, automaticReason.summary)
assert.equal(reasonJournal.reason.humanActionRequired, false)
assert.equal(reasonJournal.reason.token, undefined)
assert.equal(reasonJournal.signals.qa, 'pass')
assert.equal(reasonJournal.evidence.qa, 'https://example.invalid/qa')
assert.equal(reasonJournal.plan[0].provenance, 'reused')
assert.equal(reasonJournal.plan[0].token, undefined)
assert.match(status, /No human action needed/)
assert.match(status, /Why|why agent cannot act/)
const legacyDue = decide({ activePrs: [{ ...tracked(1), reason: undefined, nextCheckAt: futureTime }], candidates: [candidate(1, { actionable: false }), candidate(3)] })
assert.equal(legacyDue.next, 1, 'Missing reason becomes due for cheap reconciliation before a future estimate')
const contradictoryDue = decide({ activePrs: [{ ...tracked(1), outcome: 'waiting-human', nextCheckAt: futureTime }], candidates: [candidate(1, { actionable: false }), candidate(3)] })
assert.equal(contradictoryDue.next, 1, 'Contradictory waiting-human plus no-human flag is immediately inspected')
const blockedInspection = decide({ activePrs: [{ ...tracked(1), reason: undefined, outcome: 'blocked', nextCheckAt: futureTime }], candidates: [candidate(1, { actionable: false, claimable: false, inspectionAllowed: true })] })
assert.equal(blockedInspection.inspectionOnly, true, 'Blocked reason inspection never grants stage retry')
assert.notEqual(decide({ activePrs: [{ ...tracked(1), reason: undefined, nextCheckAt: futureTime }], candidates: [candidate(1, { claimable: false, inspectionAllowed: false }), candidate(3)] }).next, 1, 'Live claims still prevent reason migration takeover')
const qaRouting = read('skills/om-auto-merge-buddy/references/qa-routing.md')
const qaRouteCode = qaRouting.match(/```javascript\n([\s\S]*?)\n```/)[1]
const { resolveQaRoutingPolicy, qaRoutingDecision } = runInNewContext(`${qaRouteCode}\n({resolveQaRoutingPolicy,qaRoutingDecision})`)
assert.equal(resolveQaRoutingPolicy().defaultToHumanQa, false)
assert.equal(resolveQaRoutingPolicy({ config: { automerge: { defaultToHumanQa: true } } }).defaultToHumanQa, true)
assert.equal(resolveQaRoutingPolicy({ config: { automerge: { defaultToHumanQa: true } }, autoQa: true }).defaultToHumanQa, false)
assert.equal(resolveQaRoutingPolicy({ config: { automerge: { defaultToHumanQa: false } }, humanQa: true }).defaultToHumanQa, true)
for (const input of [{ humanQa: true, autoQa: true }, { config: { automerge: { defaultToHumanQa: 'false' } } }, { config: { automerge: { defaultToHumanQa: null } } }]) assert.throws(() => resolveQaRoutingPolicy(input), /Conflicting|Invalid/)
const routeInput = { head: qaHead, reportPass: true, approvalRequired: true, approvalPresent: false, evidence: automaticReason.evidence }
for (const number of [6477, 6724]) {
  const route = qaRoutingDecision(routeInput)
  assert.equal(route.action, 'auto-qa', `PR${number} current PASS plus missing mandatory approval routes to automatic QA`)
  assert.equal(route.outcome, 'queued-qa')
  assert.equal(route.reason.humanActionRequired, false)
}
assert.equal(qaRoutingDecision({ ...routeInput, coverageGaps: ['Override behavior', 'No-demo fixture path'] }).action, 'auto-qa')
assert.equal(qaRoutingDecision({ ...routeInput, qaFailure: 'Override scenario returns wrong catalog price on the current head' }).action, 'autofix')
assert.equal(qaRoutingDecision({ ...routeInput, stagePassed: true, selfSignoffEligible: true }).action, 'verify-signoff', 'Eligible PASS must verify actual applied approval labels')
assert.equal(qaRoutingDecision({ ...routeInput, approvalPresent: true }).action, 'reuse')
assert.equal(qaRoutingDecision({ ...routeInput, approvalRequired: false }).action, 'reuse', 'Existing PASS remains reused when no mandatory approval gap exists')
assert.equal(qaRoutingDecision({ ...routeInput, defaultToHumanQa: true }).reason.humanActionRequired, true)
assert.equal(qaRoutingDecision({ ...routeInput, selfSignoffEligible: false }).action, 'inspect-eligibility', 'A bare false eligibility flag cannot invent a generic human blocker')
assert.equal(qaRoutingDecision({ ...routeInput, automationBlocker: humanReason }).reason.whyAgentCannotAct, humanReason.whyAgentCannotAct)
assert.equal(JSON.parse(read('.ai/agentic.config.json')).automerge.defaultToHumanQa, false)
console.log('PASS: structured reasons update every current fact without duplicate progress, preserve exact human actions, and default missing approval to real QA rather than false human waits')

const formatCode = [...status.matchAll(/```javascript\n([\s\S]*?)\n```/g)][0][1]
const formatStatusReason = runInNewContext(`${formatCode}\nformatStatusReason`)
const readableStatus = formatStatusReason({ reason: automaticReason, nextAction: 'Run a fresh browser QA worker for the recorded scenario.', head: qaHead, signals: { cr: 'pass', qa: 'pass', ci: 'pending' } })
assert.match(readableStatus, /^\*\*📋 What happened: Current-head QA PASS exists; required approval is absent\*\*\n\n\*\*🔁 Next: Run a fresh browser QA worker for the recorded scenario\. No human action needed\.\*\*/)
assert.match(readableStatus, /🔍 Review: ✅ passed · 🧪 QA: ✅ passed · 🧪 CI: 📋 pending/)
const localStatus = formatStatusReason({ reason: automaticReason, nextAction: 'Recheck the host.', signals: { cr: 'pass', qa: 'n/a', ci: 'pending', localCi: 'pass' } })
assert.match(localStatus, /🔍 Review: ✅ passed · 🧪 QA: not required · 🧪 CI: ✅ local mirror passed \(hosted CI: pending\)/)
const hostedStatus = formatStatusReason({ reason: automaticReason, nextAction: 'Finish.', signals: { ci: 'pass', localCi: 'pass' } })
assert.match(hostedStatus, /CI: ✅ passed/)
assert.doesNotMatch(hostedStatus, /local mirror passed/)

assert.ok(readableStatus.indexOf('**🔁 Next:') < readableStatus.indexOf('<details>'), 'Next action must be visible before collapsed evidence')
const humanStatus = formatStatusReason({ reason: humanReason, nextAction: 'Wait for the named tenant permission to be granted.', head: qaHead })
assert.ok(humanStatus.includes(`**⚠️ Next: ${humanReason.owner}: ${humanReason.requiredAction}**`), 'Human owner and exact action belong in the bold opening')
assert.ok(humanStatus.indexOf(humanReason.requiredAction) < humanStatus.indexOf('<details>'))
assert.ok(humanStatus.includes(humanReason.whyAgentCannotAct), 'Keep the concrete blocker explanation in details')
assert.match(humanStatus, /Review: not recorded/)
const prepareStatus = formatStatusReason({ reason: { ...automaticReason, summary: 'All three signals hold; preparation is complete.' }, nextAction: 'Leave this PR ready for a maintainer to merge; automerge-prepare prevents automatic merging.' })
assert.match(prepareStatus.split('<details>')[0], /automerge-prepare prevents automatic merging/)
const unknownStatus = formatStatusReason({ reason: { summary: 'Approval status could not be read.' }, nextAction: 'Inspect approval history.' })
assert.match(unknownStatus, /reconcile whether human action is required/)
assert.doesNotMatch(unknownStatus, /No human action needed/)
assert.doesNotMatch(unknownStatus, /\*\*Resume when:/)
const waivedStatus = formatStatusReason({ reason: automaticReason, nextAction: 'Recheck the target.', signals: { ci: 'baseline failures waived', cr: 'fail' } })
assert.match(waivedStatus, /CI: baseline failures waived/)
assert.doesNotMatch(waivedStatus, /CI: ✅/)
assert.match(waivedStatus, /Review: ❌ failed/)
assert.equal((readableStatus.match(/<details>/g) ?? []).length, (readableStatus.match(/<\/details>/g) ?? []).length)
assert.throws(() => formatStatusReason({ reason: {}, nextAction: 'Inspect.' }), /Current structured reason/)
assert.equal(qaRoutingDecision({ ...routeInput, automationBlocker: { summary: 'Blocked' } }).action, 'inspect-eligibility', 'Incomplete blocker prose cannot invent a human interaction')
const commandReference = read('skills/om-auto-merge-buddy/references/dashboard-commands.md')
const commandCode = commandReference.match(/```javascript\n([\s\S]*?)\n```/)[1]
const { applyDashboardCommand, excludeDismissed } = runInNewContext(`${commandCode}\n({applyDashboardCommand,excludeDismissed})`)
const commandState = { version: 1, repository: 'open-mercato/skills', currentUser: 'pkarw', activePrs: [{ ...tracked(1), repository: 'open-mercato/skills' }, tracked(2)], queue: [{ number: 1 }, { number: 3 }], updatedAt: earlierTime }
const dismissRequest = { version: 1, requestId: '11111111-1111-4111-8111-111111111111', operation: 'dismiss', repository: 'open-mercato/skills', number: 1, expectedVersion: 'a'.repeat(64), createdAt: scheduleNow }
const commandInput = { state: commandState, command: dismissRequest, fresh: { allowed: true, ownershipKnown: true, liveClaim: false }, currentVersion: dismissRequest.expectedVersion, now: scheduleNow }
const dismissedState = applyDashboardCommand(commandInput)
assert.equal(dismissedState.ack.status, 'applied')
assert.equal(dismissedState.state.activePrs.some(row => row.number === 1), false)
assert.equal(dismissedState.state.activePrs.some(row => row.number === 2), true, 'Other focused work is preserved')
assert.equal(dismissedState.state.dismissedPrs[0].dismissal.requestId, dismissRequest.requestId)
assert.equal(excludeDismissed({ candidates: [candidate(1), candidate(3)], dismissedPrs: dismissedState.state.dismissedPrs, repository: commandState.repository }).some(row => row.number === 1), false, 'Dismissed PR never immediately reappears from tracker refresh')
assert.equal(applyDashboardCommand({ ...commandInput, state: dismissedState.state }).ack, dismissedState.ack, 'Atomic state receipt makes crash-before-ack replay idempotent')
for (const fresh of [{ allowed: false, ownershipKnown: true }, { allowed: true, ownershipKnown: false }, { allowed: true, ownershipKnown: true, liveClaim: true }]) {
  const rejected = applyDashboardCommand({ ...commandInput, fresh })
  assert.equal(rejected.ack.status, 'rejected'); assert.equal(rejected.state.activePrs.length, 2)
}
assert.equal(applyDashboardCommand({ ...commandInput, currentVersion: 'b'.repeat(64) }).ack.status, 'rejected')
for (const outcome of ['working', 'cleanup-pending']) assert.equal(applyDashboardCommand({ ...commandInput, state: { ...commandState, activePrs: [{ ...commandState.activePrs[0], outcome }] } }).ack.status, 'rejected')
const restored = applyDashboardCommand({ ...commandInput, state: dismissedState.state, command: { ...dismissRequest, requestId: '22222222-2222-4222-8222-222222222222', operation: 'restore', undoOf: dismissRequest.requestId } })
assert.equal(restored.ack.status, 'applied')
assert.equal(restored.state.dismissedPrs.length, 0)
assert.equal(excludeDismissed({ candidates: [candidate(1)], dismissedPrs: restored.state.dismissedPrs, repository: commandState.repository }).length, 1, 'Restore only makes normal re-admission eligible')
assert.throws(() => applyDashboardCommand({ ...commandInput, command: { ...dismissRequest, requestId: '../path' } }), /Invalid/)
console.log('PASS: readable status formatting and local removal/restore receipts preserve exact actions, live work, optimistic versions and reversible no-readd tombstones')

const signalRecord = dashboardModule.normalizeRecord({ ...mergedRecord, ...timingReady, outcome: 'queued-qa', reason: automaticReason, signals: { cr: 'pass', qa: 'pass', ci: 'pending' }, evidence: { cr: 'https://example.invalid/review', qa: 'https://example.invalid/qa', ci: 'javascript:alert(1)' }, qaScreenshots: [{ url: 'https://raw.githubusercontent.com/example/repo/main/qa.png', caption: 'Verified scenario', sourceCommentUrl: 'https://example.invalid/qa', head: qaHead }] })
assert.equal(signalRecord.signals.cr.status, 'pass')
assert.equal(signalRecord.signals.qa.status, 'pass')
assert.equal(signalRecord.signals.ci.status, 'pending')
assert.equal(signalRecord.signals.ci.evidence.length, 0)
assert.equal(signalRecord.reason.humanActionRequired, false, 'Report-based pass badges do not hide a separate approval-gap reason')
assert.equal(dashboardModule.normalizeRecord({ number: 1 }).signals.cr.status, 'not-recorded')
assert.equal(dashboardModule.normalizeRecord({ number: 1, head: qaHead, signals: { cr: { status: 'pass', head: 'b'.repeat(40) } } }).signals.cr.status, 'missing')
for (const image of ['http://raw.githubusercontent.com/example/x.png', 'https://attacker.invalid/x.png', 'javascript:alert(1)', 'https://github.com/settings/private.png', 'https://raw.githubusercontent.com/example/x.png?jwt=SECRET']) assert.equal(dashboardModule.safeImageUrl(image), null)
assert.equal(dashboardModule.normalizeQaScreenshots([{ url: 'https://raw.githubusercontent.com/example/repo/main/qa.png', head: 'b'.repeat(40) }], qaHead).length, 0)
assert.equal(signalRecord.qaScreenshots[0].head, qaHead)
const screenshotJournal = JSON.parse(upsertMergedJournal({ record: { ...mergedRecord, qaScreenshots: [{ url: 'https://raw.githubusercontent.com/example/repo/main/qa.png', caption: 'Verified scenario', sourceCommentUrl: 'https://example.invalid/qa', head: qaHead }, { url: 'https://attacker.invalid/private.png' }] } }).jsonl)
assert.equal(screenshotJournal.qaScreenshots.length, 1)
assert.equal(screenshotJournal.qaScreenshots[0].head, qaHead)
const concurrencyRoot = mkdtempSync(join(tmpdir(), 'merge-buddy-start-once-'))
const concurrencyPortProbe = createHttpServer()
let ownedDashboardChild
try {
  await new Promise(resolveListen => concurrencyPortProbe.listen(0, '127.0.0.1', resolveListen))
  const port = concurrencyPortProbe.address().port
  await new Promise(resolveClose => concurrencyPortProbe.close(resolveClose))
  const launches = await Promise.all(Array.from({ length: 5 }, () => dashboardModule.ensureDashboard({ root: concurrencyRoot, port })))
  assert.equal(new Set(launches.map(result => result.url)).size, 1, 'Concurrent callers all resolve the same dashboard URL')
  const owners = launches.filter(result => result.ownedChild)
  assert.equal(owners.length, 1, 'Exactly one listener owner is spawned for same-root concurrent startup')
  ownedDashboardChild = owners[0].ownedChild
  const identity = await (await fetch(launches[0].url + '/api/identity')).json()
  assert.equal(identity.owner, 'om-auto-merge-buddy')
  assert.equal((await dashboardModule.ensureDashboard({ root: concurrencyRoot, port })).reused, true)
} finally {
  if (ownedDashboardChild) { ownedDashboardChild.ref(); const exited = new Promise(done => ownedDashboardChild.once('exit', done)); ownedDashboardChild.kill('SIGTERM'); await exited }
  rmSync(concurrencyRoot, { recursive: true, force: true })
}
console.log('PASS: safe signal/evidence maps and QA thumbnails preserve real provenance; concurrent callers share one dashboard without killing foreign processes')

// Human gates are skill instructions; lock their placement and precedence across
// every shortcut that previously admitted a rejected or self-signed protected PR.
const humanGates = read('skills/om-auto-merge-buddy/references/human-gates.md')
for (const document of [skill, signals, stages, reconcile,
  read('skills/om-auto-merge-buddy/references/entrance.md'),
  read('skills/om-auto-merge-buddy/references/qa-routing.md'),
  read('skills/om-auto-merge-buddy/references/qa-evidence.md'), override]) {
  assert.match(document, /references\/human-gates\.md/, 'Every signal shortcut must consult human gates')
}
assert.doesNotMatch(signals, /qa-failed[^\n]*only a hint/)
assert.doesNotMatch(stages, /do-not-merge[^\n]*deliberately not consulted/)
assert.match(humanGates, /`qa-failed` or `do-not-merge` is a hard stop by itself/)
assert.match(humanGates, /unresolved human QA \*\*NO-GO\*\* is a hard stop without any label/)
assert.match(humanGates, /case-insensitive explicit verdict/)
assert.match(humanGates, /Quoted text, code examples, negation, historical references/)
assert.match(humanGates, /Verify a human[\s\S]*repository write\/maintain\/admin author/)
assert.match(humanGates, /Each rejecting human must explicitly withdraw\/resolve their own verdict/)
assert.match(humanGates, /Evaluate all unresolved verdicts/)
assert.match(humanGates, /deletion, an edit erasing the verdict, or unavailable history is not clearance/)
assert.match(humanGates, /invalidate QA[\s\S]*clear current `readyAt`\/`readyHead`\/`readyPolicy`/)
assert.match(humanGates, /count no stage[\s\S]*attempt/)
assert.match(humanGates, /Do not promote, prepare, merge, close[\s\S]*as obsolete or create a replacement/)
assert.match(stages, /Recheck the original for vetoes/)
for (const area of ['Migrations', 'Permissions or tenant isolation', 'Money', 'Architecture changes', 'Backward-incompatible changes']) assert.ok(humanGates.includes(area))
assert.match(humanGates, /effective per-PR[\s\S]*`RISK_CHECKS_SKIPPED=false`/)
assert.match(humanGates, /Never pass `--skip-risk-checks` to any child/)
assert.match(humanGates, /QA cannot be `n\/a` here[\s\S]*`qaGate: false`/)
assert.match(humanGates, /Require `qa-approved` plus a \*\*verified human QA reviewer's explicit sign-off\*\*/)
assert.match(humanGates, /`QA head: <current-full-sha>`/)
assert.match(humanGates, /posted under a human account,[\s\S]*cannot satisfy this gate/)
assert.match(humanGates, /automatic carry-forward is insufficient/)
assert.match(humanGates, /Ordinary fixes outside these areas keep the existing automatic\/override policy/)
assert.match(humanGates, /Human action: <rejecting reviewer/)
assert.match(humanGates, /Never leave `Risk checks: skipped` or `ready` describing a protected PR/)
assert.match(humanGates, /## Gate map/)
assert.match(humanGates, /## 2b\. Human-only work by policy/)
assert.match(humanGates, /`automerge\.humanOnlyLabels`[\s\S]*`automerge\.humanOnlyAuthors`/)
assert.match(humanGates, /`--force` and\s+`automerge-force` cannot waive it/)
assert.match(read('skills/om-auto-merge-buddy/references/stages.md'), /Pass `--complex` to every `om-auto-qa-pr` invocation/)
assert.match(read('skills/om-auto-merge-triage/references/eligibility.md'), /\| 7 \| Human lane \|/)
assert.match(humanGates, /\*\*Tightening is not widening\.\*\*/)
assert.match(humanGates, /When it is unclear whether[\s\S]*treat it as protected/)
assert.match(humanGates, /\*\*Evidence-review sign-off\.\*\*[\s\S]*re-running at least[\s\S]*one negative case/)
assert.match(humanGates, /\*\*Clean backports\.\*\*[\s\S]*Conflict resolutions, extra commits or differing hunks/)
assert.match(humanGates, /A new refusal for input that was already invalid/)
console.log('PASS: human veto and protected-risk gates precede bootstrap, automatic QA reuse, override propagation, replacements and both finish modes')
assert.match(humanGates, /behavior-preserving refactor within existing boundaries is not an[\s\S]*architecture change/)
assert.match(humanGates, /An additive API is not backward-incompatible/)
assert.match(humanGates, /require \*\*explicit human[\s\S]*technical approval\*\*/)
assert.match(humanGates, /even when independent native review is disabled/)
assert.match(humanGates, /full current head SHA, the affected architecture\/contracts/)
assert.match(humanGates, /same qualified human may provide both only[\s\S]*explicitly covers both technical approval and actual QA/)
assert.match(humanGates, /missing required[\s\S]*compatibility path remains a blocker/)
assert.match(humanGates, /no human QA note, risk waiver or merge bypass cancels it/)
assert.match(humanGates, /never automatically carry a technical decision to a new revision or target/)
assert.match(humanGates, /changed boundary[\s\S]*or broken contract, missing path and required approval in the status comment/)
console.log('PASS: architecture and backward-incompatible changes retain human technical/QA gates and the repository compatibility path, with ordinary compatible refactors excluded')
console.log('Merge buddy regressions passed.')

// Exercise the shipped item-policy decision against mixed queues and fresh reads.
const itemPolicy = read('skills/om-auto-merge-buddy/references/item-policy.md')
const itemCode = itemPolicy.match(/```javascript\n([\s\S]*?)\n```/)[1]
const { resolveAutomergeItemPolicy: item } = runInNewContext(`${itemCode}\n({resolveAutomergeItemPolicy})`)
const queued = (...modifiers) => ['automerge', ...modifiers]
assert.equal(item({ labels: queued() }).mode, 'prepare-and-merge')
assert.equal(item({ labels: queued('automerge-prepare'), mode: 'prepare-and-merge' }).mode, 'prepare-to-merge')
assert.equal(item({ labels: queued('automerge-force'), mode: 'prepare-to-merge' }).mode, 'prepare-to-merge')
for (const labels of [queued('automerge-force'), queued('automerge-force', 'automerge-prepare')]) {
  assert.equal(item({ labels }).riskChecksSkipped, true)
  assert.equal(item({ labels }).stageFlags.join(' '), '--orchestrated --skip-risk-checks')
  assert.equal(item({ labels, protectedArea: true }).riskChecksSkipped, false)
  assert.equal(item({ labels, protectedArea: true }).stageFlags.join(' '), '--orchestrated')
}
assert.equal(item({ labels: queued('automerge-force', 'automerge-prepare') }).mode, 'prepare-to-merge')
for (const flags of [{ force: true }, { skipRiskChecks: true }, { force: true, skipRiskChecks: true }]) {
  assert.equal(item({ labels: queued(), ...flags }).riskChecksSkipped, true)
  assert.equal(item({ labels: queued(), protectedArea: true, ...flags }).riskChecksSkipped, false)
}
for (const labels of [[], ['automerge-force'], ['automerge-prepare'], ['automerge-force', 'automerge-prepare']]) {
  const result = item({ labels, force: true })
  assert.equal(result.authorized, false)
  assert.equal(result.stageFlags.length, 0)
}
assert.equal(item({ labels: ['ship', 'automerge-prepare'], queueLabel: 'ship' }).mode, 'prepare-to-merge')
assert.equal(item({ labels: ['ship', 'automerge-force'], queueLabel: 'ship' }).riskChecksSkipped, true)
// Label changes on the same head and a following ordinary worker cannot inherit policy.
assert.equal(item({ labels: queued('automerge-force') }).riskChecksSkipped, true)
assert.equal(item({ labels: queued() }).riskChecksSkipped, false)
assert.equal(item({ labels: queued('automerge-prepare') }).mode, 'prepare-to-merge')
assert.equal(item({ labels: queued() }).mode, 'prepare-and-merge')
assert.equal(item({ labels: queued(), force: true }).riskChecksSkipped, true)
for (const labels of [undefined, null, {}, [null]]) assert.throws(() => item({ labels }), /Incomplete label read/)
assert.throws(() => item({ labels: queued(), mode: 'automerge-prepare' }), /Invalid invocation mode/)
assert.match(itemPolicy, /never child `--force`/)
assert.match(itemPolicy, /block merging\nif transfer cannot be verified/)
assert.match(stages, /resolve the effective per-item mode\/risk/)
console.log('PASS: per-item force/prepare precedence, mixed queues, removal, protected gates and child arguments')

// Existing children must still recognize the force marker without upgrades.
assert.ok(override.includes('`Risk checks: skipped — operator --force`'))
for (const child of ['om-auto-review-pr', 'om-auto-qa-pr', 'om-auto-fix-pr']) {
  assert.ok(read(`skills/${child}/references/orchestrated-mode.md`).includes('`Risk checks: skipped — operator --force`'))
}
assert.match(signals, /effective risk override is eligible under the current item policy/)
console.log('PASS: per-item overrides preserve child provenance and strict CR invalidation contracts')

// A final evidence comment is an audit artifact, never authorization to merge.
const mergeSummary = read('skills/om-auto-merge-buddy/references/merge-summary.md')
const finishMerge = stages.split('- **`prepare-and-merge`**')[1].split('\n  - **Refused merge**')[0]
assert.match(skill, /one final evidence summary[\s\S]*references\/merge-summary\.md/)
assert.match(finishMerge, /refresh the status[\s\S]*one additional evidence summary[\s\S]*confirm its write[\s\S]*recheck all final gates\/ownership before \*\*merge-pr\*\*/)
assert.match(mergeSummary, /Never post it for prepare-only, waiting, blocked, obsolete/)
assert.match(mergeSummary, /entire process, including[\s\S]*earlier visits\/runs[\s\S]*original\/replacement chain/)
assert.match(mergeSummary, /distinguish work the buddy performed from pre-existing evidence it reused/)
assert.match(mergeSummary, /Verification claims[\s\S]*must cover the final head/)
assert.match(mergeSummary, /legacy bare-skill spelling/)
assert.match(mergeSummary, /copied[\s\S]*outsider marker is never authoritative/)
assert.match(mergeSummary, /Search the full comment history/)
assert.match(mergeSummary, /Incomplete or unreadable history[\s\S]*stops creation and merging/)
assert.match(mergeSummary, /cannot be updated, do not post a duplicate/)
assert.match(mergeSummary, /inability to confirm the one summary parks the PR `ready` without[\s\S]*merging/)
assert.match(mergeSummary, /Immediately after the confirmed summary write, re-read head\/target, queue and[\s\S]*modifier labels, human vetoes\/approvals and signal evidence/)
assert.match(mergeSummary, /No new\s+producing stage or unrelated work belongs\s+between summary and merge/)
assert.match(mergeSummary, /Publish and confirm the current signal labels and existing status comment[\s\S]*?same summary below for scheduled and immediate merges/)
assert.match(mergeSummary, /Confirm that the\s+signal labels and status still match the evaluated head, target and policy/)
assert.match(mergeSummary, /the evidence bullets and the signal labels on the merged PR/)

assert.match(mergeSummary, /Confirm the merge via \*\*get-pr\*\*/)
assert.match(mergeSummary, /failed post-merge edit[\s\S]*never a reason to retry a confirmed merge/)
assert.match(mergeSummary, /2–6 short factual bullets/)
assert.match(mergeSummary, /Distinguish QA[\s\S]*not required from QA passed/)
assert.match(mergeSummary, /Never call waived red CI green/)
assert.match(mergeSummary, /\*\*🚀 Merging now: `<head>` into `<target>` — squash merge\.\*\*/)
console.log('PASS: one whole-process pre-merge summary follows status, preserves evidence truth and rechecks gates before guarded merge')

// Execute the shipped policy loaders, including absence and invalid explicit values.
const buddySetup = read('skills/om-auto-merge-buddy/references/agentic-setup.md')
const triageSetup = read('skills/om-auto-merge-triage/references/agentic-setup.md')
const configFields = read('skills/om-setup-agent-pipeline/references/config-capabilities.md')
const setupSkill = read('skills/om-setup-agent-pipeline/SKILL.md')
const policyTmp = mkdtempSync(join(tmpdir(), 'human-lane-policy-'))
try {
  for (const source of [buddySetup, triageSetup, configFields]) {
    const names = source === triageSetup ? ['HUMAN_ONLY_LABELS','HUMAN_ONLY_AUTHORS'] : ['HUMAN_ONLY_LABELS','HUMAN_ONLY_AUTHORS','COMPLEX_QA']
    for (const name of names) {
      const line = source.split('\n').find(line => line.startsWith(`${name}=`))
      assert.ok(line, `Missing ${name}`)
      for (const [policy, expected] of name === 'COMPLEX_QA'
        ? [[{},'always'],[{complexQa:'never'},'never'],[{complexQa:'needs-qa'},'needs-qa'],[{complexQa:'always'},'always'],[{complexQa:'typo'},null],[{complexQa:null},null],[{complexQa:false},null]]
        : [[{},'[]'],[{[name === 'HUMAN_ONLY_LABELS' ? 'humanOnlyLabels' : 'humanOnlyAuthors']:['feature']},'["feature"]'],[{[name === 'HUMAN_ONLY_LABELS' ? 'humanOnlyLabels' : 'humanOnlyAuthors']:false},null],[{[name === 'HUMAN_ONLY_LABELS' ? 'humanOnlyLabels' : 'humanOnlyAuthors']:[1]},null]]) {
        const config = join(policyTmp,'config.json')
        writeFileSync(config, JSON.stringify({automerge:policy}))
        const result = spawnSync('bash',['-eu'], {input:`${line}\nprintf '%s' "$${name}"`,env:{...process.env,CONFIG:config},encoding:'utf8'})
        if (expected === null) assert.notEqual(result.status,0, `${name} rejects ${JSON.stringify(policy)}`)
        else { assert.equal(result.status,0,result.stderr); assert.equal(result.stdout,expected) }
      }
    }
  }
} finally { rmSync(policyTmp,{recursive:true,force:true}) }
for (const key of ['humanOnlyLabels','humanOnlyAuthors','complexQa']) {
  assert.ok(setupSkill.includes(`"${key}"`))
  assert.ok(configFields.includes(`automerge.${key}`))
}
const humanLane = read('skills/om-auto-merge-triage/references/human-lane.md')
const eligibility = read('skills/om-auto-merge-triage/references/eligibility.md')
assert.match(eligibility,/references\/human-lane\.md/)
assert.doesNotMatch(eligibility,/its human-gates reference/)
for (const area of ['Migrations','Permissions or tenant isolation','Money','Architecture changes','Backward-incompatible changes']) assert.ok(humanLane.includes(area))
assert.match(humanLane,/No companion skill or its reference files are required/)
assert.match(stages,/`always` is the default/)
assert.match(stages,/pass `--basic`/)
console.log('PASS: human policy loaders reject invalid settings; complex defaults always; standalone triage owns its classification')

// Optional narrower QA gate label (`qaGateLabel`): every loader validates it the
// same way, and no automated path can clear a PR carrying it.
{
  const loaderFiles = ['om-approve-merge-pr','om-merge-buddy','om-open-pr','om-setup-agent-pipeline']
    .map(name => `skills/${name}/references/agentic-setup.md`)
    .concat('skills/om-setup-agent-pipeline/references/config-capabilities.md')
  const gateTmp = mkdtempSync(join(tmpdir(), 'qa-gate-label-'))
  try {
    for (const file of loaderFiles) {
      const line = read(file).split('\n').map(text => text.trim()).find(text => text.startsWith('QA_GATE_LABEL='))
      assert.ok(line, `${file} loads QA_GATE_LABEL`)
      for (const [config, expected] of [[{}, 'needs-qa'], [{qaGateLabel:'needs-human-qa'}, 'needs-human-qa'], [{qaGateLabel:''}, null], [{qaGateLabel:null}, null], [{qaGateLabel:7}, null]]) {
        const path = join(gateTmp, 'config.json')
        writeFileSync(path, JSON.stringify(config))
        const result = spawnSync('bash', ['-eu'], {input:`${line}\nprintf '%s' "$QA_GATE_LABEL"`, env:{...process.env, CONFIG:path}, encoding:'utf8'})
        if (expected === null) assert.notEqual(result.status, 0, `${file} rejects ${JSON.stringify(config)}`)
        else { assert.equal(result.status, 0, result.stderr); assert.equal(result.stdout, expected, file) }
      }
    }
  } finally { rmSync(gateTmp, {recursive:true, force:true}) }
  assert.match(humanGates, /A present one is a human-QA\s+request whoever applied it/)
  assert.match(humanGates, /self-sign-off never satisfies it/)
  assert.match(signals, /a narrower human QA gate label need pinned human QA/)
  assert.match(read('skills/om-auto-qa-pr/SKILL.md'), /run or a PR\s+carrying a narrower QA gate label \(`qaGateLabel` ≠ `needs-qa`\)/)
  assert.match(read('skills/om-auto-qa-pr/references/orchestrated-mode.md'), /does not carry a QA gate label narrower than `needs-qa`/)
  const reviewLabels = read('skills/om-auto-review-pr/references/verdict-and-labels.md')
  assert.doesNotMatch(reviewLabels, /as defined in the `om-auto-merge-buddy`/, 'The review skill classifies protected areas without another skill')
}
console.log('PASS: qaGateLabel loaders validate; a narrower gate label is never cleared by automatic QA or self-sign-off')

// `qaSelfSignoffRiskHigh`: self-QA on risk-high stays withheld unless the PR's
// base branch opts in. Every place that states the exclusion names the opt-in,
// so no skill keeps one half of the rule.
for (const path of [
  'skills/om-auto-qa-pr/SKILL.md',
  'skills/om-auto-qa-pr/references/orchestrated-mode.md',
  'skills/om-auto-merge-buddy/references/signals.md',
  'skills/om-auto-fix-pr/references/automerge-mode.md',
  'skills/om-auto-fix-issue/references/automerge-mode.md',
  'skills/om-approve-merge-pr/SKILL.md',
  'SDLC.md',
  'skills/om-setup-agent-pipeline/references/sdlc-template.md',
  'skills/om-setup-discovery-pipeline/references/sdlc-template.md',
]) {
  assert.match(read(path), /qaSelfSignoffRiskHigh|QA_RISK_HIGH_SELF/, `${path} must state the risk-high self-QA opt-in`)
}
for (const path of ['skills/om-setup-agent-pipeline/references/sdlc-template.md', 'skills/om-setup-discovery-pipeline/references/sdlc-template.md']) {
  assert.match(read(path), /No self-QA on `risk-high` by default/, `${path}: the exclusion stays the default`)
}
const riskHighLoader = read('skills/om-auto-qa-pr/references/agentic-setup.md').match(/jq -e '(\.qaSelfSignoffRiskHigh[^']*)'/)[1]
for (const [config, expected] of [['{}', false], ['{"qaSelfSignoffRiskHigh":false}', false], ['{"qaSelfSignoffRiskHigh":"true"}', false], ['{"qaSelfSignoffRiskHigh":1}', false], ['', false], ['not json', false], ['{"qaSelfSignoffRiskHigh":true}', true]]) {
  const result = spawnSync('jq', ['-e', riskHighLoader], { input: config, encoding: 'utf8', timeout: 5000 })
  assert.equal(result.status === 0, expected, `qaSelfSignoffRiskHigh loader: ${config}`)
}
assert.match(read('skills/om-auto-qa-pr/references/agentic-setup.md'), /git show FETCH_HEAD:\.ai\/agentic\.config\.json/, 'the opt-in is read from the PR base branch')
console.log('PASS: risk-high self-QA is off by default and opts in only through the base-branch config')

{
  const shared = path => read(path).split(/\n## om-auto-[a-z-]+ specifics\n/)[0]
  const [reviewCopy, ...others] = ['om-auto-review-pr', 'om-auto-fix-pr', 'om-auto-merge-buddy']
    .map(name => shared(`skills/${name}/references/qa-verdicts.md`))
  for (const copy of others) assert.equal(copy, reviewCopy, 'qa-verdicts.md shared text must be identical in every copy')
  assert.match(reviewCopy, /This rule removes only `needs-qa`/)
  assert.match(reviewCopy, /carries `skip-qa`, swap it out first/)
  for (const name of ['om-auto-fix-issue', 'om-auto-fix-pr']) {
    const mode = read(`skills/${name}/references/automerge-mode.md`)
    assert.match(mode, /`qaGateLabel` names a label other than `needs-qa` and the PR carries\s+it/, `${name}: the human QA gate label withholds signal 2`)
    assert.match(mode, /unless it carries\s+`qa-approved` or `qa-failed`/, `${name}: QA n/a excludes human verdicts`)
  }
  for (const path of ['skills/om-setup-agent-pipeline/references/trackers/github.md', '.ai/trackers/github.md']) {
    assert.match(read(path), /The only permitted retry is one plain guarded squash/, `${path}: merge-pr documents the automerge-force fallback`)
  }
}
console.log('PASS: qa-verdicts copies stay in sync; automerge arming honors the human QA gate label and the merge-pr fallback contract')

{
  const now = 'automerge-now'
  const force = 'automerge-force'
  const prepare = 'automerge-prepare'
  const strict = { requireIndependentReview: true, protectedArea: true }
  const immediate = labels => item({ ...strict, labels })
  assert.equal(immediate([force]).authorized, false)
  assert.equal(immediate([now]).authorized, true)
  assert.equal(item({ ...strict, queueLabel: 'custom-queue', labels: [now] }).authorized, true)
  assert.equal(immediate([now]).requiresNativeReview, true)
  assert.match(skill, /Recheck queue authorization under `references\/item-policy\.md` before every stage/)
  assert.match(stages, /Before launching a stage, re-read \*\*get-pr\*\* and resolve the same authorization predicate as admission/)
  assert.match(stages, /If neither the configured `AUTOMERGE_LABEL` nor `automerge-now` remains, end the visit as \*stopped\*/)
  assert.match(stages, /replacement is open[\s\S]*?has queue authorization under `references\/item-policy\.md`/)
  assert.equal(item({ ...strict, labels: [now], skipRiskChecks: true }).automationOnly, false)
  assert.equal(immediate([now, force]).automationOnly, true)
  assert.equal(immediate([now, force]).requiresNativeReview, false)
  assert.equal(immediate([now, force]).riskChecksSkipped, true)
  assert.equal(immediate([now, force, prepare]).mode, 'prepare-to-merge')
  assert.equal(item({ labels: [now, force], mode: 'prepare-to-merge' }).mode, 'prepare-to-merge')

  // Recompute policy with unchanged head evidence after either label is removed.
  assert.equal(immediate([now]).riskChecksSkipped, false)
  assert.equal(immediate([now]).requiresNativeReview, true)
  assert.equal(immediate([force]).authorized, false)
  assert.equal(immediate(queued(force)).automationOnly, false)
  assert.equal(immediate(queued(force)).riskChecksSkipped, false)
  assert.equal(immediate(queued(force)).requiresNativeReview, true)

  const nowPolicy = read('skills/om-auto-merge-buddy/references/automerge-now.md')
  const decisionCode = [...nowPolicy.matchAll(/```javascript\n([\s\S]*?)\n```/g)].map(match => match[1]).join('\n')
  const { immediateQaDecision, immediateCiDecision } = runInNewContext(
    `${decisionCode}\n({ immediateQaDecision, immediateCiDecision })`
  )
  assert.equal(immediateQaDecision({ labels: ['skip-qa'] }), 'n/a')
  assert.equal(immediateQaDecision({ labels: ['needs-qa'], coveredAutoPass: false }), 'missing',
    'Blocked auto-QA leaves required evidence missing')
  assert.equal(immediateQaDecision({ labels: ['needs-qa'], coveredAutoPass: true }), 'pass',
    'A covered auto-QA PASS can satisfy the two-label policy without approval labels')
  const [, twoLabelQa, ordinaryQa] = stages.match(/\*\*Two-label policy\.\*\*([\s\S]+?)\*\*Ordinary policy\.\*\*([\s\S]+?)\*\*Both policies\.\*\*/)
  assert.match(twoLabelQa, /grant signal 2 from the report, even without `qa-approved`/)
  assert.match(twoLabelQa, /keep signal 2 missing[\s\S]*?condition for retrying auto-QA/)
  assert.doesNotMatch(twoLabelQa, /child-applied/)
  assert.match(twoLabelQa, /narrower `qaGateLabel` → signal 2 also needs the human sign-off[\s\S]*?`waiting-human`/)
  assert.match(ordinaryQa, /read back the eligible child-applied `qa-approved`/)
  assert.match(ordinaryQa, /end the visit `waiting-human` with that reason and route to a human QA reviewer/)
  assert.equal(immediateQaDecision({ labels: ['qa', 'needs-qa'], coveredAutoPass: true }), 'waiting-human')
  for (const labels of [['needs-qa'], ['qa-approved']]) {
    assert.equal(immediateQaDecision({ labels, qaGateLabel: 'needs-human-qa' }), 'missing')
    assert.equal(immediateQaDecision({ labels, qaGateLabel: 'needs-human-qa', coveredAutoPass: true }), 'pass')
  }
  for (const labels of [['needs-human-qa', 'skip-qa'], ['needs-human-qa', 'needs-qa']]) {
    assert.equal(immediateQaDecision({ labels, qaGateLabel: 'needs-human-qa', coveredAutoPass: true }), 'waiting-human',
      'The two-label policy never waives an active human-QA label')
  }
  assert.equal(immediateQaDecision({ labels: ['needs-human-qa', 'skip-qa'], qaGateLabel: 'needs-human-qa', humanSignoff: true }), 'pass')
  assert.equal(immediateQaDecision({ labels: ['needs-human-qa', 'needs-qa'], qaGateLabel: 'needs-human-qa', humanSignoff: true }), 'missing',
    'Human sign-off on the human lane still leaves needs-qa to automatic QA')
  assert.equal(immediateQaDecision({ labels: ['needs-human-qa', 'needs-qa'], qaGateLabel: 'needs-human-qa', humanSignoff: true, coveredAutoPass: true }), 'pass')
  for (const extra of [{ humanOnly: true }, { localCoverageRequired: true }]) {
    assert.equal(immediateQaDecision({ labels: ['needs-human-qa'], qaGateLabel: 'needs-human-qa', humanSignoff: true, ...extra }), 'missing',
      'Human sign-off never replaces automatic QA the two-label policy still requires')
    assert.equal(immediateQaDecision({ labels: ['needs-human-qa'], qaGateLabel: 'needs-human-qa', humanSignoff: true, coveredAutoPass: true, ...extra }), 'pass')
  }
  assert.equal(immediateQaDecision({ labels: ['needs-human-qa', 'qa-approved'], qaGateLabel: 'needs-human-qa', humanSignoff: true }), 'pass',
    'The qa-approved of the human sign-off does not add an automatic QA requirement')
  assert.equal(immediateQaDecision({ labels: [], humanOnly: true }), 'missing')
  assert.equal(immediateQaDecision({ labels: [], localCoverageRequired: true }), 'missing')
  assert.equal(immediateQaDecision({ labels: ['needs-qa'], qaGate: false }), 'n/a')
  assert.equal(immediateCiDecision({ hostReadComplete: true, hostedPassed: true }), 'host')
  assert.equal(immediateCiDecision({ hostReadComplete: true, localMirrorPassed: true }), 'local')
  const heldWorkflowWithNoJobs = {
    hostReadComplete: true,
    unresolvedWorkflowApprovalHold: true,
    currentHostFailure: false,
    hostedPassed: false,
    localMirrorPassed: true,
  }
  assert.equal(immediateCiDecision(heldWorkflowWithNoJobs), 'approval-held')
  assert.equal(immediateCiDecision({ ...heldWorkflowWithNoJobs, hostedPassed: true }), 'approval-held')
  assert.equal(immediateCiDecision({ ...heldWorkflowWithNoJobs, unresolvedWorkflowApprovalHold: false }), 'local')
  assert.equal(immediateCiDecision({ hostReadComplete: true, currentHostFailure: true, localMirrorPassed: true }), 'missing')
  assert.equal(immediateCiDecision({ hostReadComplete: false, localMirrorPassed: true }), 'missing')
  assert.equal(immediateCiDecision({ hostReadComplete: true }), 'missing')

  assert.match(nowPolicy, /The protected-area check is skipped and automatic QA can satisfy `needs-qa`/)
  assert.match(nowPolicy, /An active human-QA label still needs a human sign-off/)
  assert.match(nowPolicy, /Both labels, ownership and current evidence must still hold/)
  assert.match(nowPolicy, /On loss of either label, reconcile the ordinary gates/)
  for (const name of ['om-auto-fix-pr', 'om-auto-fix-issue']) {
    const entry = read(`skills/${name}/SKILL.md`)
    const mode = read(`skills/${name}/references/automerge-mode.md`)
    assert.doesNotMatch(entry + mode, /--automerge-force|\*\*merge-pr\*\*/)
    assert.match(mode, /om-auto-merge-buddy --pr \{PR_NUMBER\} --window 0 --no-dashboard/)
    assert.match(mode, /Do not run A1–A5 first/)
  }
  const issueMode = read('skills/om-auto-fix-issue/references/automerge-mode.md')
  assert.match(issueMode, /Transfer `automerge-force` only if \*\*both labels\*\* are still present/)
  assert.match(issueMode, /pre-existing lone PR\s+force label/)
  assert.match(issueMode, /Release the PR claim and its local ownership before invoking/)
  assert.match(stages, /including same-head revocations/)
  assert.match(stages, /An unresolved workflow approval hold returns\s+`approval-held` and prevents either finish action/)
  for (const policyPath of [
    'SDLC.md',
    'skills/om-setup-agent-pipeline/references/sdlc-template.md',
    'skills/om-setup-discovery-pipeline/references/sdlc-template.md',
  ]) {
    const policy = read(policyPath)
    assert.match(policy, /auto-QA PASS satisfies `needs-qa` without `qa-approved`/)
    assert.match(policy, /Active `qa` blocks both policies/)
  }
  assert.match(stages, /recheck the confirmed PR notice and actual automation evidence/)
}
console.log('PASS: immediate label handoffs and two-label policy enforce revocation, prepare-only, CR provenance, auto-QA and real CI')

{
  const stages = read('skills/om-auto-merge-buddy/references/stages.md')
  const now = read('skills/om-auto-merge-buddy/references/automerge-now.md')
  const scheduler = read('skills/om-auto-merge-buddy/references/scheduler.md')
  const hostReview = now.split('## Host review protection')[1].split('## Local CI mirror')[0]
  assert.match(stages, /End `merged` only after the tracker confirms the PR merged/)
  assert.match(stages, /Refused merge[\s\S]*?verified host review refusal under[\s\S]*?Host review protection/)
  assert.match(hostReview, /all final gates pass, use the\s+current descriptor's authorized guarded squash in the same visit/)
  assert.match(hostReview, /required review or an active\s+change request as the merge refusal, record \*\*waiting-human\*\*/)
  assert.match(hostReview, /Aggregate review state\s+alone is insufficient/)
  assert.match(hostReview, /Preserve the exact-head automated\s+signals that still apply and release the owned claim/)
  assert.match(hostReview, /unchanged refusal gets a cheap inspection and no new merge attempt/)
  assert.match(hostReview, /A verified host review refusal already\s+explains why a plain squash would fail/)
  assert.match(scheduler, /For a `host-review-required` reason[\s\S]*?If no relevant change\s+can be verified, keep the wait/)
  for (const path of ['.ai/trackers/github.md', 'skills/om-setup-agent-pipeline/references/trackers/github.md']) {
    const merge = read(path).split('#### merge-pr\n')[1].split('#### mark-pr-ready')[0]
    assert.match(merge, /actor must have\s+bypass rights for the applicable repository branch protection and rulesets/)
    assert.match(merge, /installation token acts as the app/)
    assert.match(merge, /outstanding required review must be surfaced as a host review\s+blocker/)
  }
}
console.log('PASS: two-label merges distinguish host review refusals from retryable merge failures')
