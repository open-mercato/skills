#!/usr/bin/env node
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const listMd = dir =>
  readdirSync(new URL('../' + dir, import.meta.url), { withFileTypes: true }).flatMap(entry => {
    const p = `${dir}/${entry.name}`
    if (entry.isDirectory()) return listMd(p)
    return entry.name.endsWith('.md') ? [p] : []
  })

const loaderOf = path => {
  const match = read(path).match(/PR_TRIAGE=\$\(jq -ce '([^']+)' "\$CONFIG"\)   # PR triage policy/)
  assert.ok(match, `${path} must load prTriage with the shared loader`)
  return match[1]
}

const triageSetup = 'skills/om-triage-pr/references/agentic-setup.md'
const reviewSetup = 'skills/om-review-pr/references/agentic-setup.md'
const autoReviewSetup = 'skills/om-auto-review-pr/references/agentic-setup.md'
const buddySetup = 'skills/om-auto-merge-buddy/references/agentic-setup.md'
const filter = loaderOf(triageSetup)
assert.equal(loaderOf(reviewSetup), filter, 'om-triage-pr and om-review-pr must load prTriage identically')
assert.equal(loaderOf(autoReviewSetup), filter, 'om-triage-pr and om-auto-review-pr must load prTriage identically')
assert.equal(loaderOf(buddySetup), filter, 'om-triage-pr and om-auto-merge-buddy must load prTriage identically')

const load = value => spawnSync('jq', ['-ce', filter], { input: JSON.stringify(value), encoding: 'utf8', timeout: 5000 })
const ok = value => { const result = load(value); assert.equal(result.status, 0, result.stderr); return JSON.parse(result.stdout) }
const rejected = value => assert.notEqual(load(value).status, 0, `must reject ${JSON.stringify(value)}`)

// Version-1 configs (no gate keys) resolve reviewGate: false and keep the pre-gate behavior.
const defaults = ok({})
assert.deepEqual(defaults, {
  ciScopeFile: null, areaLabelPrefix: 'ci-area:', reviewGate: false, acceptanceLabel: null,
  acceptedLabel: 'human-triage-accepted', legacyAcceptedLabel: 'accepted', triagedLabel: null, coreTeamFile: null,
  trustedBots: []
})
assert.deepEqual(ok({ prTriage: {} }), defaults)
const legacyV1 = { version: 1, prTriage: { ciScopeFile: null, areaLabelPrefix: 'ci-area:', acceptanceLabel: null } }
assert.deepEqual(ok(legacyV1), defaults, 'an unchanged version-1 prTriage keeps the gate off')
assert.deepEqual(ok({ prTriage: { acceptanceLabel: 'needs-triage' } }), { ...defaults, acceptanceLabel: 'needs-triage' }, 'acceptanceLabel alone does not opt in')
const gateOn = ok({ prTriage: { reviewGate: true } })
assert.deepEqual(gateOn, {
  ciScopeFile: null, areaLabelPrefix: 'ci-area:', reviewGate: true, acceptanceLabel: 'needs-triage',
  acceptedLabel: 'human-triage-accepted', legacyAcceptedLabel: 'accepted', triagedLabel: 'triaged', coreTeamFile: '.github/core-team.json',
  trustedBots: []
})
for (const key of ['acceptedLabel', 'triagedLabel', 'coreTeamFile', 'trustedBots']) {
  const value = { acceptedLabel: 'human-triage-accepted', triagedLabel: 'triaged', coreTeamFile: '.github/core-team.json', trustedBots: [] }[key]
  assert.equal(ok({ prTriage: { [key]: value } }).reviewGate, true, `configuring ${key} opts in`)
}
assert.equal(ok({ prTriage: { reviewGate: false, triagedLabel: 'triaged' } }).reviewGate, false, 'an explicit reviewGate: false wins')
const full = {
  ciScopeFile: '.github/ci-scope.json', areaLabelPrefix: 'ci-area:', acceptanceLabel: 'waiting-for-maintainer',
  acceptedLabel: 'maintainer-accepted', triagedLabel: 'triage:done', coreTeamFile: '.github/maintainers.json',
  trustedBots: ['open-mercato-maintenance[bot]', 'open-mercato-assistant[bot]', 'dependabot[bot]']
}
assert.deepEqual(ok({ prTriage: full }), { ...full, reviewGate: true, legacyAcceptedLabel: 'accepted' })
assert.deepEqual(ok({ prTriage: { ciScopeFile: null } }), defaults)
assert.deepEqual(ok({ prTriage: { coreTeamFile: null } }), { ...gateOn, coreTeamFile: null }, 'coreTeamFile null falls back to permission')
assert.deepEqual(ok({ prTriage: { reviewGate: true, acceptanceLabel: null } }), { ...gateOn, acceptanceLabel: null }, 'acceptanceLabel null disables the draft')
console.log('PASS: prTriage defaults and a full configuration load')

for (const prTriage of [
  [], 'x', null,
  { ciScopeFile: '' }, { ciScopeFile: '/etc/ci.json' }, { ciScopeFile: '../ci.json' },
  { ciScopeFile: 'ci/../../x.json' }, { ciScopeFile: 'ci scope.json' }, { ciScopeFile: '.github/ci.json\n' }, { ciScopeFile: 5 },
  { areaLabelPrefix: '' }, { areaLabelPrefix: null }, { areaLabelPrefix: 'ci area:' }, { areaLabelPrefix: 'ci-area:\nfoo' },
  { acceptanceLabel: '' }, { acceptanceLabel: false },
  { acceptanceLabel: 'needs triage' }, { acceptanceLabel: 'needs\ntriage' }, { acceptanceLabel: 'needs;triage' },
  { acceptanceLabel: 'qa-approved' }, { acceptanceLabel: 'qa-failed' }, { acceptanceLabel: 'merge-queue' },
  { acceptanceLabel: 'review' }, { acceptanceLabel: 'changes-requested' }, { acceptanceLabel: 'blocked' },
  { acceptanceLabel: 'do-not-merge' }, { acceptanceLabel: 'in-progress' },
  { acceptanceLabel: 'needs-qa' }, { acceptanceLabel: 'skip-qa' },
  { acceptedLabel: null }, { acceptedLabel: '' }, { acceptedLabel: 'human accepted' }, { acceptedLabel: 'merge-queue' }, { acceptedLabel: 7 },
  { triagedLabel: null }, { triagedLabel: '' }, { triagedLabel: 'tri;aged' }, { triagedLabel: 'review' }, { triagedLabel: 'in-progress' },
  { acceptedLabel: 'triaged' }, { triagedLabel: 'needs-triage' }, { acceptanceLabel: 'human-triage-accepted' },
  { coreTeamFile: '' }, { coreTeamFile: '/etc/team.json' }, { coreTeamFile: '../team.json' }, { coreTeamFile: 'a/../../b.json' },
  { coreTeamFile: 'core team.json' }, { coreTeamFile: false },
  { trustedBots: null }, { trustedBots: 'dependabot[bot]' }, { trustedBots: [''] }, { trustedBots: ['bad bot'] },
  { trustedBots: ['x;rm'] }, { trustedBots: [5] }, { trustedBots: ['bot[bot]\n'] },
  { trustedBots: ['dependabot'] }, { trustedBots: ['matgren'] }, { trustedBots: ['app/dependabot'] }, { trustedBots: ['[bot]'] },
  { reviewGate: 'yes' }, { reviewGate: null }, { reviewGate: 1 },
  { triagedLabel: 'qa' }, { acceptedLabel: 'qa' }, { acceptanceLabel: 'qa' }, { reviewGate: true, triagedLabel: 'qa' },
  { triagedLabel: 'ci-monitoring' }, { triagedLabel: 'claim-reset' }, { triagedLabel: 'automerge-blocked' },
  { triagedLabel: 'automerge-signal-1-cr' }, { triagedLabel: 'qa-self-verified' }, { triagedLabel: 'accepted' }, { acceptanceLabel: 'accepted' }
]) rejected({ prTriage })
// Configured protected labels: pipeline, QA gate/ready, human verdicts, batch, approved design, automerge
for (const config of [
  { labels: { pipeline: ['review', 'testing'] }, prTriage: { triagedLabel: 'testing' } },
  { labels: { pipeline: ['review', 'testing'] }, prTriage: { reviewGate: true, acceptanceLabel: 'testing' } },
  { qaGateLabel: 'qa-human', prTriage: { triagedLabel: 'qa-human' } },
  { qaReadyLabel: 'qa-ready', prTriage: { acceptedLabel: 'qa-ready' } },
  { humanQaPolicy: { humanVerdictLabels: ['ux-ok'] }, prTriage: { triagedLabel: 'ux-ok' } },
  { humanQaPolicy: { batchCheckLabel: 'batch-check' }, prTriage: { acceptedLabel: 'batch-check' } },
  { humanQaPolicy: { approvedDesign: { label: 'design-ok' } }, prTriage: { triagedLabel: 'design-ok' } },
  { automerge: { label: 'ship-it' }, prTriage: { triagedLabel: 'ship-it' } }
]) rejected(config)
assert.equal(ok({ labels: 'not-an-object', prTriage: { reviewGate: true } }).triagedLabel, 'triaged', 'a malformed labels block does not crash the protected-label read')
console.log('PASS: invalid prTriage values stop the run')

const triage = read('skills/om-triage-pr/SKILL.md')
const triageTemplates = read('skills/om-triage-pr/references/report-templates.md')
const triageCiLevel = read('skills/om-triage-pr/references/ci-level.md')
const triageAcceptance = read('skills/om-triage-pr/references/acceptance.md')
const review = read('skills/om-review-pr/SKILL.md')
const reviewTemplates = read('skills/om-review-pr/references/report-templates.md')
const reviewProcedure = read('skills/om-review-pr/references/review-procedure.md')
const reviewCiLevel = read('skills/om-review-pr/references/ci-level.md')
const merge = read('skills/om-review-pr/references/merge-ready.md')
const reviewGate = read('skills/om-review-pr/references/review-gate.md')
const autoReview = read('skills/om-auto-review-pr/SKILL.md')
const autoReviewGate = read('skills/om-auto-review-pr/references/review-gate.md')
const autoOrchestrated = read('skills/om-auto-review-pr/references/orchestrated-mode.md')
const buddyGate = read('skills/om-auto-merge-buddy/references/review-gate.md')
const buddyStages = read('skills/om-auto-merge-buddy/references/stages.md')
const fixOrchestrated = read('skills/om-auto-fix-pr/references/orchestrated-mode.md')

// Self-contained standalone installs: no cross-skill references/ pointers
for (const file of [...listMd('skills/om-triage-pr'), ...listMd('skills/om-review-pr')]) {
  assert.doesNotMatch(read(file), /om-[a-z-]+\/references\//, `${file} must not point into another skill's references/`)
}
assert.match(triage, /references\/qa-triage\.md/, 'triage must use its local QA lane rules')
assert.match(reviewProcedure, /references\/review-checklist\.md/, 'review-procedure must use its local review checklist')

// Triage contracts: fail-closed CI-Triage-Head, raise-only, allowed removals, no commit status
assert.match(triageTemplates, /<!-- qa-triage v1/, 'the triage comment must carry the qa-triage block')
assert.match(triageTemplates, /\nCI-Triage-Head: <full head sha>\n````/, 'CI-Triage-Head must be the last line of the triage comment')
assert.match(triage, /omit\s+`CI-Triage-Head:`/, 'triage must fail closed and omit CI-Triage-Head when incomplete')
assert.match(triage, /LABELS_ENABLED=true/, 'triage must require LABELS_ENABLED=true before emitting CI-Triage-Head')
assert.match(triage, /apply_label/, 'triage must check apply_label skips before emitting CI-Triage-Head')
assert.match(triage, /never\s+lowers one/, 'triage must state the raise-only rule')
assert.match(triage, /Never remove the human QA\s+label/, 'triage must never remove the human QA label')
assert.match(triage, /approvedDesign\.label/, 'triage Rules must include approvedDesign.label in allowed removals')
assert.doesNotMatch(triage, /lower CI level label when\s+it raises the CI level/, 'triage Rules must not remove lower CI level labels')
assert.match(triage, /leave any lower\s+level label in place/, 'triage Rules must leave lower CI level labels in place on raise')
assert.match(triage, /never posts a\s+commit status \(such as `ci-triage`\)/, 'triage must never post a ci-triage commit status')

// Skip daily batch PRs (same-repo only), stabilization fix PRs, and release-line backport PRs in both skills
for (const [name, content] of [['om-triage-pr', triage], ['om-review-pr', review]]) {
  assert.match(content, /qaBatch\.branchPrefix/, `${name} must skip daily batch PRs matching qaBatch.branchPrefix`)
  assert.match(content, /head repository\s+equals base repository/, `${name} must restrict batch PR skip to same-repository PRs`)
  assert.match(content, /stabilization fix\s+PRs and release-line backport PRs/, `${name} must name stabilization fix PRs and release-line backport PRs`)
  assert.match(content, /BASE_BRANCH/, `${name} must skip PRs whose base branch is not BASE_BRANCH`)
  assert.match(content, /backport\.yml/, `${name} must skip release-line backport PRs`)
}

// ci-level.md contracts: base-branch-only reads, fail-closed, implies same-run labels, raise-only (leave lower level in place)
for (const [name, content] of [['om-triage-pr', triageCiLevel], ['om-review-pr', reviewCiLevel]]) {
  assert.match(content, /origin\/\$PR_BASE:\$CI_SCOPE_FILE/, `${name} ci-level.md must read ciScopeFile from origin/$PR_BASE`)
  assert.match(content, /never from the PR head/, `${name} ci-level.md must forbid reading ciScopeFile from the PR head`)
  assert.match(content, /omit\s+`CI-Triage-Head:`/, `${name} ci-level.md must fail closed on invalid/missing scope file`)
  assert.match(content, /added earlier\s+in the same run.*risk-high.*ci-area:\*/s, `${name} ci-level.md must count implies labels added earlier in the same run (risk-high, ci-area:*)`)
  assert.match(content, /leave any lower level label in place/, `${name} ci-level.md must leave lower level labels in place on raise`)
  assert.doesNotMatch(content, /two level labels at once/, `${name} ci-level.md must not report two level labels as a typo`)
}

// acceptance.md contracts: outside-contribution acceptance and automerge limits
assert.match(triageAcceptance, /never adds the acceptance decision, the automerge label or an\s+approval/, 'acceptance.md must forbid adding acceptance, automerge, or approval')
assert.match(triageAcceptance, /automation is never the only path\s+to merge/, 'acceptance.md must require maintainer decision for outside contributions')

// review-procedure.md contracts: follows om-code-review without local validation.commands
assert.match(reviewProcedure, /om-code-review/, 'review-procedure.md must follow om-code-review')
assert.match(reviewProcedure, /does not run `validation\.commands` locally/, 'review-procedure.md must not run local validation commands')
assert.match(reviewProcedure, /origin\/\$PR_BASE/, 'review-procedure.md must read repo checklists from base branch')

// Trusted-author checks on CI-Triage-Head and CURRENT_USER-only update-comment marker lookups
assert.match(review, /CI-Triage-Head:/, 'review must look for current-head triage')
assert.match(review, /trustedTriageAuthors/, 'review must verify trusted author on CI-Triage-Head')
assert.match(triageTemplates, /comment by a trusted identity/, 'triage report-templates must document trusted-author check on CI-Triage-Head')
assert.match(triageTemplates, /author being `CURRENT_USER`/, 'triage update-comment lookup must match only CURRENT_USER')
assert.match(triageTemplates, /HTTP 403/, 'triage report-templates must post with comment-pr instead of editing another trusted login')
assert.match(reviewTemplates, /author being\s+`CURRENT_USER`/, 'review update-comment lookup must match only CURRENT_USER')

// Merge-queue gates: re-read labels and withhold merge-queue after raising CI/QA labels, action_required non-green
assert.match(review, /re-read the\s+PR's labels/, 'review must re-read labels after raising routing labels')
assert.match(merge, /no CI or QA routing label was\s+raised in this run/, 'merge-ready must withhold merge-queue in the same run after raising CI/QA labels')
assert.match(merge, /action_required/, 'merge-ready must treat action_required fork runs as non-green')
assert.match(merge, /Current-head trusted triage/, 'merge-ready must require current-head trusted triage')
assert.match(merge, /never\s+count `om-review-pr`'s own approval toward `merge-queue`/, 'merge-ready must not count om-review-pr own approval for external authors')
assert.match(merge, /Never count an `acceptedLabel` \(or legacy `accepted`\) added by a bot or a\s+trusted bot toward `merge-queue`/, 'merge-ready must require a human acceptedLabel for external authors')
assert.match(merge, /legacy `accepted` label counts like `acceptedLabel`, with the\s+same checks \(removed in 1\.4\.0\)/, 'merge-ready bridges the legacy accepted label for one release')
assert.match(merge, /\(`mergeAcceptance`\), with or without the review gate/, 'merge gate 5 uses the shared decision filter')
assert.match(merge, /verified from the\s+label's\s+timeline\s+event;\s+fail\s+closed\s+when\s+unverifiable/, 'merge-ready must verify acceptedLabel via timeline events and fail closed when unverifiable')
assert.match(merge, /prTriage\.coreTeamFile`[\s\S]*?only source[\s\S]*?only when it is unset,\s+repository\s+permission/, 'merge-ready must use the core team file first and permission only when it is unset')
assert.match(merge, /fail closed to external/, 'merge-ready must fail closed to external')
assert.match(merge, /author in `prTriage\.trustedBots`\s+\(case-insensitive, verified as a bot account\) counts as core/, 'merge-ready must exempt trusted bots as authors')
assert.match(merge, /core maintainer — not a bot account and not a `prTriage\.trustedBots`\s+login/, 'gate 5 must exclude bots and trusted bots as acceptors')
assert.doesNotMatch(merge, /who is not\s+a bot, a trusted bot or the skill's account\/automation identity/, 'gate 5 must not exclude the current user as acceptor')
assert.match(merge, /\*\*and for a trusted-bot author\*\*[\s\S]*?\*\*human\*\*\s+approving review on the current head from a core user/, 'gate 3 must still require a human core approval for trusted-bot authors')
assert.match(merge, /blocks this gate only\s+while no valid acceptance exists: a valid human core acceptance satisfies\s+it even when the marker is still on the PR/, 'gate 5 must not block forever on a leftover acceptance marker')
assert.doesNotMatch(merge, /5\. \*\*External PR acceptance\*\*: the PR must not carry/, 'gate 5 must not require the marker to be removed')
assert.match(merge, /never `author_association`/, 'merge-ready must forbid using author_association to classify core vs external authors')
assert.doesNotMatch(merge, /require an `accepted` label/, 'merge-ready must not require the legacy accepted label')
assert.equal((review.match(/\*\*get-pr-author-association\*\*/g) || []).length, 1, 'review names get-pr-author-association only as the gate-off fallback')
assert.match(review, /with the gate off, the documented owner-only \*\*get-pr-author-association\*\*/, 'that one mention is the gate-off fallback')
assert.match(review, /never count this\s+skill's own approval or an `acceptedLabel` added by a bot or a\s+`prTriage\.trustedBots` account/, 'review Rules must forbid counting own approval or bot acceptedLabel for external PRs')
assert.match(review, /`prTriage\.acceptedLabel` \(or, until 1\.4\.0, the legacy `accepted`\)/, 'review Rules bridge the legacy label')
for (const gate of ['qa-failed', 'changes-requested', 'blocked', 'do-not-merge', 'the human QA label without `qa-approved`', 'acceptanceLabel', 'triagedLabel']) {
  assert.ok(merge.includes(gate), `merge gates must include ${gate}`)
}

// Neither skill ever invokes merge-pr
for (const file of [...listMd('skills/om-triage-pr'), ...listMd('skills/om-review-pr')]) {
  assert.doesNotMatch(read(file), /merge-pr/, `${file} must not reference merge-pr`)
}
console.log('PASS: triage and review keep the routing, raise-only, self-contained and merge-gate contracts')

const capabilities = read('skills/om-setup-agent-pipeline/references/config-capabilities.md')
assert.match(capabilities, /\| `prTriage` \|/, 'config-capabilities must document prTriage')
const roster = read('skills/om-setup-agent-pipeline/references/skill-coverage.md')
for (const name of ['om-triage-pr', 'om-review-pr']) assert.ok(roster.includes(` ${name} `), `roster must list ${name}`)
console.log('PASS: prTriage is documented and both skills are on the roster')

// A configured "auto" must resolve before the non-default-target skip decision.
for (const path of [triageSetup, reviewSetup]) {
  const setup = read(path)
  assert.match(setup, /resolve `BASE_BRANCH`[\s\S]*?`auto`[\s\S]*?\*\*default-branch\*\*/, `${path} must resolve auto through the tracker`)
  assert.match(setup, /git check-ref-format --branch/, `${path} must validate resolved branches`)
}
const setupSkill = read('skills/om-setup-agent-pipeline/SKILL.md')
const schema = JSON.parse(setupSkill.match(/```json\n([\s\S]*?)\n```/)[1])
assert.deepEqual(ok({ prTriage: schema.prTriage }), defaults, 'fresh setup publishes a version-1 prTriage with the review gate off')

// Review raises invalidate old CI evidence; step 2 is a read-only gate.
assert.match(merge, /Count every step 6 \(review\) raise; step 2 is a\s+read-only gate and raises nothing \(with `reviewGate: false`, its legacy\s+entry delegates to triage: count those raises too\)/, 'review raises (and legacy-entry triage raises) invalidate old CI evidence')
assert.match(merge, /selected\s+CI level and areas/i, 'hosted CI evidence must cover the final routing labels')
assert.match(merge, /404[\s\S]*all reported checks as required/, 'legacy descriptors must retain branch-protection 404 fallback')
assert.match(merge, /QA head: <current-full-sha>/, 'QA approval must be pinned to the current head')
assert.match(merge, /NO-GO/, 'an unresolved human QA veto must block queue admission')
assert.match(merge, /latest.*changes.requested/i, 'other reviewers requested changes must not be overwritten by approval')
assert.match(review, /\*\*get-lock\*\*/, 'read-only reviews must inspect authoritative atomic claims')
assert.match(review, /any one.*signal/i, 'claim signals must be independent rather than conjunctive')
const qaGateFilter = read(reviewSetup).match(/QA_GATE=\$\(jq -r '([^']+)' "\$CONFIG"\)/)[1]
for (const [config, expected] of [[{}, 'true'], [{ qaGate: false }, 'false'], [{ qaGate: true }, 'true']]) {
  const result = spawnSync('jq', ['-r', qaGateFilter], { input: JSON.stringify(config), encoding: 'utf8', timeout: 5000 })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), expected)
}
for (const qaGate of [null, 'false', 0]) {
  assert.notEqual(spawnSync('jq', ['-r', qaGateFilter], { input: JSON.stringify({ qaGate }), encoding: 'utf8', timeout: 5000 }).status, 0)
}
assert.match(merge, /QA_GATE=false[\s\S]*advisory[\s\S]*vetoes/, 'disabled QA gate must remain advisory without waiving human vetoes')
assert.match(review, /`do-not-merge`, `blocked`, `qa-failed`, or an active `qa`[\s\S]*?skip `set_pipeline_label`/, 'review must preserve do-not-merge, blocked, qa-failed and active qa holds without calling set_pipeline_label')
assert.match(merge, /no `qa-failed`, active `qa`[\s\S]*?`blocked`,\s+`do-not-merge`/, 'merge-ready Gate 4 must include active qa alongside qa-failed, blocked and do-not-merge')
assert.match(merge, /`do-not-merge`, `blocked`,\s+`qa-failed`, or an active `qa` label\), preserve it and skip\s+`set_pipeline_label`/, 'merge-ready must preserve hard pipeline holds and skip set_pipeline_label')
assert.match(read(reviewSetup), /PIPELINE_LABELS=\$\(jq -r '\.labels\.pipeline \/\/ \[\] \| join\(" "\)' "\$CONFIG"\)/, 'review agentic-setup must load PIPELINE_LABELS for set_pipeline_label')
console.log('PASS: auto base resolution, schema defaults, claims, routing CI, pipeline holds and current-head QA gates')

// Triaged label: added only with a complete CI-Triage-Head comment, removed when incomplete
assert.match(triage, /only after the comment carrying\s+`CI-Triage-Head: <head sha>` was written successfully, add\s+`prTriage\.triagedLabel`/, 'triage must add triagedLabel only after a complete head-marker comment')
assert.match(triage, /do not add it,\s+and remove it when the PR already carries it/, 'triage must remove a stale triagedLabel when incomplete')
assert.match(triage, /The only removals this skill\s+makes:[\s\S]*?`prTriage\.triagedLabel` when\s+triage of the current head is incomplete/, 'triagedLabel must be on the only-removals list')
assert.match(triage, /Never add or remove\s+`prTriage\.acceptedLabel` or `prTriage\.acceptanceLabel`/, 'triage must never touch the acceptance labels')
assert.match(triageTemplates, /Triaged label:\*\* added after this comment is written/, 'triage templates must document the triaged label')
assert.match(triageAcceptance, /A workflow adds `prTriage\.acceptanceLabel`/, 'acceptance.md: a workflow marks the PR')
assert.match(triageAcceptance, /adds `prTriage\.acceptedLabel`/, 'acceptance.md: the decision is acceptedLabel from a human')
assert.match(triageAcceptance, /This step only drafts the answer/, 'acceptance.md: the skill only drafts')
console.log('PASS: triage adds the triaged label only with a complete head marker and only drafts acceptance')

// Review gate: current-head triage + external acceptance, before any review or claim
assert.doesNotMatch(review, /run\s+`om-triage-pr` on this PR now/, 'review must not run om-triage-pr inline')
assert.match(review, /2\. \*\*Review gate\*\* \(opt-in: `PR_TRIAGE\.reviewGate`; when `false`, run the\s+legacy triage-first entry/, 'review step 2 is the opt-in gate with a legacy entry')
assert.match(reviewGate, /## Gate off \(legacy entry\)[\s\S]*run `om-triage-pr` on this PR now[\s\S]*do not move the PR to\s+`merge-queue` \(fail closed\)/, 'gate off keeps the pre-gate triage-first entry')
assert.match(review, /do not review: report the PR as skipped with the missing signal\(s\) and\s+the exact next action/, 'review gate must report skipped with next action')
assert.match(review, /write nothing else/, 'review gate must write nothing else on failure')
assert.match(autoReview, /0a\. \*\*Review gate, before any claim\*\* \(opt-in `prTriage\.reviewGate`; not under `--triage-only`\)/, 'auto review gate must run before the claim and skip under --triage-only')
assert.ok(autoReview.indexOf('0a. **Review gate') < autoReview.indexOf('1. **Claim the PR.**'), 'auto review gate must precede step 1 claim')
assert.match(autoReview, /skipped unclaimed \(no `in-progress`, review or label\)/, 'auto review gate failure must not claim')
assert.match(autoReview, /run `om-triage-pr` on an untriaged head, then re-check/, 'auto review must run om-triage-pr before giving up on triage')
assert.match(autoReview, /`--triage-only` then jumps to 12, 14/, '--triage-only must keep working')
assert.match(autoReviewGate, /Skipped entirely under `--triage-only`/, 'the gate must not run under --triage-only')
assert.match(autoOrchestrated, /outcome=<pass\|fail\|pending\|blocked\|waiting-triage\|waiting-acceptance>/, 'orchestrated grammar must carry the gate outcomes')
assert.match(autoOrchestrated, /A miss is a wait, never `blocked`/, 'a gate miss must not return blocked')
assert.doesNotMatch(autoReviewGate, /outcome=blocked/, 'the gate must not return blocked')
assert.match(autoReviewGate, /outcome=waiting-triage[\s\S]*outcome=waiting-acceptance/, 'the gate must return waiting-triage / waiting-acceptance')
assert.match(autoReviewGate, /run `om-triage-pr \{prNumber\}` now[\s\S]*?check signal 1 again/, 'the auto gate must run om-triage-pr then re-check')
const signal1 = text => text.slice(text.indexOf('## Signal 1'), text.indexOf('## Signal 2'))
assert.equal(signal1(autoReviewGate), signal1(reviewGate), 'Signal 1 (triage first) must be identical in both review gates')
assert.match(review, /Without\s+current-head triage, run `om-triage-pr` first and re-check/, 'om-review-pr runs om-triage-pr first when the head is untriaged')
assert.doesNotMatch(review, /this skill never\s+invokes it/, 'om-review-pr Chaining must not deny invoking om-triage-pr')
assert.match(reviewGate, /Under `--dry-run`, run `om-triage-pr --dry-run`/, 'dry runs triage without writing')
assert.match(buddyStages, /outcome=<pass\|fail\|pending\|blocked\|waiting-triage\|waiting-acceptance>/, 'buddy must parse the gate outcomes')
assert.match(buddyStages, /\| `waiting-triage` \/ `waiting-acceptance` \| [^\n]*wait and revisit: no attempt charged, no `automerge-blocked`, no parking/, 'buddy must treat gate misses as wait-and-revisit')
assert.match(buddyStages, /With `prTriage\.reviewGate` on, re-check acceptance with `references\/review-gate\.md` \(At the finish\)/, 'buddy must re-check acceptance at finish')
assert.match(buddyGate, /same-head revocation/, 'buddy gate must catch a same-head acceptance removal')
assert.match(buddyGate, /no merge, no `merge-queue`, no `automerge-blocked`, no attempt charged/, 'a revoked acceptance must wait, not park')
assert.match(fixOrchestrated, /returns `waiting-triage` or `waiting-acceptance`[\s\S]*?same outcome/, 'om-auto-fix-pr must propagate gate outcomes')
const signal2 = text => text.slice(text.indexOf('## Signal 2'), text.search(/\n## (Outcome|At the finish)/))
assert.ok(signal2(reviewGate).length > 500, 'review gate must have a Signal 2 section')
assert.equal(signal2(autoReviewGate), signal2(reviewGate), 'om-auto-review-pr Signal 2 must equal om-review-pr')
assert.equal(signal2(buddyGate), signal2(reviewGate), 'om-auto-merge-buddy Signal 2 must equal om-review-pr')
for (const [name, gate] of [['om-review-pr', reviewGate], ['om-auto-review-pr', autoReviewGate], ['om-auto-merge-buddy', buddyGate]]) {
  if (name !== 'om-auto-merge-buddy') {
    assert.match(gate, /carries `triagedLabel`/, `${name} gate must require triagedLabel`)
    assert.match(gate, /`CI-Triage-Head: <sha>` equal to the full `HEAD_SHA`/, `${name} gate must require current-head CI-Triage-Head`)
    assert.match(gate, /trustedTriageAuthors/, `${name} gate must trust only trusted triage authors`)
    assert.match(gate, /Next: (fix the triage gap and )?run `om-triage-pr \{n\}`/, `${name} gate must name the triage next action`)
    assert.match(gate, /Next: waiting for a maintainer to add `\{acceptedLabel\}`/, `${name} gate must name the acceptance next action`)
  }
  assert.match(gate, /never from the\s+PR head\. It is the only source: the login is core when it matches an\s+entry case-insensitively/, `${name} gate must read the core team file from the base, as the only source, case-insensitively`)
  assert.match(gate, /do not fall back to permission/, `${name} gate must not fall back to permission when the file is set`)
  assert.match(gate, /`coreTeamFile` is `null`: core when \*\*get-collaborator-permission\*\*\s+returns `write`, `maintain` or `admin`/, `${name} gate must fall back to permission only when unset`)
  assert.match(gate, /Fail closed: when neither source gives an answer, the login is\s+\*\*external\*\*/, `${name} gate must fail closed to external`)
  assert.match(gate, /latest `labeled` event for it, from \*\*get-label-events\*\*/, `${name} gate must check who applied acceptedLabel`)
  const s2 = signal2(gate)
  assert.match(s2, /with one rule; nothing else \(no `author_association` beyond\s+the owner-only gate-off fallback in Decision, no\s+`humanQaPolicy\.trustedTriageAuthors`, no current-user check\) decides it/, `${name} author classification must use only coreTeamFile, permission and trustedBots`)
  assert.match(s2, /not a bot account \(a `\[bot\]`\s+or `app\/<slug>` login, `is_bot: true` or type `Bot`\) and not a\s+`PR_TRIAGE\.trustedBots` login/, `${name} gate must exclude only bots and trusted bots as acceptors`)
  assert.match(s2, /A core maintainer who accepts the PR and\s+then runs a review in their own session still counts/, `${name} gate must count a maintainer reviewing in their own session`)
  assert.doesNotMatch(s2, /not the current user/, `${name} gate must not exclude the current user as acceptor`)
  assert.match(s2, /an `app\/<slug>` login[\s\S]*?becomes `<slug>\[bot\]`/, `${name} gate must normalize app/<slug> authors`)
  assert.match(s2, /`is_bot: true` or type `Bot`\) —\s+a human account never matches/, `${name} gate must check is_bot for trusted bots`)
  assert.match(s2, /still needs the triaged signal and a human core approval/, `${name} trusted bots still need a human core approval`)
  assert.match(gate, /That actor is \*\*core\*\*/, `${name} gate must require a core labeler`)
  assert.match(gate, /Trusted bots are exempt as authors\.\*\*[\s\S]*?`PR_TRIAGE\.trustedBots`\s+case-insensitively[\s\S]*?no `acceptedLabel` is needed[\s\S]*?a trusted bot never counts as an acceptor/, `${name} gate must exempt trusted bots as authors only`)
  assert.doesNotMatch(gate, /Our bots are exempt/, `${name} gate must use trustedBots only`)
  assert.match(gate, /\*\*Legacy label bridge\.\*\* For one release cycle the legacy `accepted` label\s+\(`legacyAcceptedLabel`\) counts exactly like `acceptedLabel`, with the same\s+human and core provenance checks\. The bridge is removed in release 1\.4\.0\./, `${name} gate must bridge the legacy accepted label`)
  assert.match(gate, /\*\*get-label-events\*\*[\s\S]*\*\*get-collaborator-permission\*\*/, `${name} gate must use the named tracker reads`)
  assert.match(gate, /tracker descriptor too old/, `${name} gate must fail closed on an old descriptor`)
  assert.doesNotMatch(gate, /om-[a-z-]+\/references\//, `${name} gate must stay self-contained`)
}
assert.match(read('skills/om-review-prs/SKILL.md'), /review gate[\s\S]*?count it as skipped/, 'the sweep must count gate failures as skipped')
console.log('PASS: review waits for current-head triage and human core acceptance of external PRs')

// Core team file parser: identical in both gates; plain array, `logins` (open-mercato's real shape) and `members`
const coreParserOf = text => {
  const match = text.match(/CORE_LOGINS=\$\(git show "origin\/\$PR_BASE:\$CORE_TEAM_FILE" \| jq -ce '([^']+)'\)   # core team logins/)
  assert.ok(match, 'review gate must carry the core team parser')
  return match[1]
}
const coreParser = coreParserOf(reviewGate)
assert.equal(coreParserOf(autoReviewGate), coreParser, 'both review gates must parse the core team file identically')
assert.equal(coreParserOf(buddyGate), coreParser, 'the merge buddy must parse the core team file identically')
const parseCore = value => spawnSync('jq', ['-ce', coreParser], { input: typeof value === 'string' ? value : JSON.stringify(value), encoding: 'utf8', timeout: 5000 })
const coreOk = value => { const r = parseCore(value); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout) }
assert.deepEqual(coreOk({ source: 'https://github.com/orgs/open-mercato/teams/core', updated: '2026-11-28', logins: ['matgren', 'PKarw'] }), ['matgren', 'pkarw'], 'the real open-mercato shape with logins must parse')
assert.deepEqual(coreOk(['Alice', 'bob']), ['alice', 'bob'])
assert.deepEqual(coreOk({ members: ['Alice', { login: 'Bob' }] }), ['alice', 'bob'])
for (const bad of [{}, { logins: 'alice' }, { logins: [5] }, { members: [{ name: 'x' }] }, '"alice"', '5', 'null', 'not json']) {
  assert.notEqual(parseCore(bad).status, 0, `core parser must reject ${JSON.stringify(bad)} (fail closed to external)`)
}
console.log('PASS: core team file parses as array, logins or members; trusted bots exempt authorship only')

// --- Provider-to-consumer integration: raw host responses → descriptor normalizers → gate decision ---
const fixture = name => read(`scripts/fixtures/review-gate/${name}`)
const trackerDir = 'skills/om-setup-agent-pipeline/references/trackers'
const descriptors = {
  github: read(`${trackerDir}/github.md`), gitlab: read(`${trackerDir}/gitlab.md`), forgejo: read(`${trackerDir}/forgejo.md`),
  linear: read(`${trackerDir}/linear.md`), jira: read(`${trackerDir}/jira.md`), template: read(`${trackerDir}/TEMPLATE.md`)
}
assert.equal(read('.ai/trackers/github.md'), descriptors.github, 'the installed GitHub descriptor must match the shipped one')
for (const op of ['get-label-events', 'get-collaborator-permission']) {
  for (const name of ['github', 'gitlab', 'forgejo', 'linear', 'jira']) assert.match(descriptors[name], new RegExp(`^#### ${op}$`, 'm'), `${name} must define ${op}`)
  for (const name of ['linear', 'jira']) assert.match(descriptors[name], new RegExp(`Delegate to GitHub \\*\\*${op}\\*\\*`), `${name} must delegate ${op} to GitHub`)
  assert.match(descriptors.template, new RegExp(`\\*\\*${op}\\*\\* — `), `the template must define ${op}`)
}
assert.match(descriptors.template, /An unreadable or partial history is an error \(non-zero exit\), never `\[\]`/, 'label history must fail loudly')
const normalizerOf = (text, marker) => {
  const match = text.match(new RegExp(` -ce (--arg \\w+ "\\$\\d" (?:--argjson \\w+ "\\$\\w+" )?)'([^']+)'   # ${marker}`))
  assert.ok(match, `missing ${marker}`)
  return match[2]
}
const jqRun = (filter, input, args = []) => {
  const r = spawnSync('jq', ['-ce', ...args, filter], { input, encoding: 'utf8', timeout: 5000 })
  return { status: r.status, value: r.status === 0 ? JSON.parse(r.stdout) : null, stderr: r.stderr }
}
const events = {
  github: label => jqRun(normalizerOf(descriptors.github, 'label-events normalizer'), fixture('github-issue-events.json'), ['--arg', 'label', label]),
  gitlab: label => {
    // Simulate the descriptor's shell: pick users without a bot flag, look each up (GET /users/:id), then normalize
    const idsFilter = descriptors.gitlab.match(/bot_ids=\$\(printf '%s' "\$label_raw" \| jq -r --arg label "\$2" '([^']+)'\)/)[1]
    const userFilter = descriptors.gitlab.match(/gl_get "users\/\$uid" -c '([^']+)'\)/)[1]
    const ids = spawnSync('jq', ['-r', '--arg', 'label', label, idsFilter], { input: fixture('gitlab-resource-label-events.json'), encoding: 'utf8', timeout: 5000 }).stdout.split('\n').filter(Boolean)
    const users = { 3: '{"id": 3, "username": "project_42_bot_abc", "bot": true}', 7: fixture('gitlab-user-7.json'), 8: '{"id": 8, "username": "service_account_group_9_x1"}', 9: fixture('gitlab-user-9.json') }
    const bots = Object.assign({}, ...ids.map(id => jqRun(userFilter, users[id]).value))
    return jqRun(normalizerOf(descriptors.gitlab, 'label-events normalizer'), fixture('gitlab-resource-label-events.json'), ['--arg', 'label', label, '--argjson', 'bots', JSON.stringify(bots)])
  },
  forgejo: label => jqRun(normalizerOf(descriptors.forgejo, 'label-events normalizer'), fixture('forgejo-timeline.json'), ['--arg', 'label', label])
}
for (const [name, read] of Object.entries(events)) {
  const r = read('human-triage-accepted')
  assert.equal(r.status, 0, `${name} label events: ${r.stderr}`)
  assert.ok(r.value.every(e => ['labeled', 'unlabeled'].includes(e.action) && e.label === 'human-triage-accepted' && typeof e.actor.login === 'string' && 'isBot' in e.actor), `${name} must emit the normalized shape`)
  assert.deepEqual(r.value.map(e => e.createdAt), [...r.value.map(e => e.createdAt)].sort(), `${name} must sort oldest first`)
  assert.equal(r.value.at(-1).action, 'labeled', `${name}: the latest event re-adds the label`)
  assert.equal(r.value.at(-1).actor.login.toLowerCase(), 'matgren', `${name}: the latest labeler is the core maintainer`)
}
assert.deepEqual(events.github('accepted').value, [{ label: 'accepted', action: 'labeled', actor: { login: 'open-mercato-maintenance[bot]', isBot: true }, createdAt: '2026-11-21T09:00:00Z' }])
assert.ok(!fixture('gitlab-resource-label-events.json').includes('"bot"'), 'the GitLab fixture mirrors real label events: no bot field')
assert.deepEqual(events.gitlab('human-triage-accepted').value.map(e => e.actor.isBot), [true, false, false], 'gitlab: project bot by name, humans by GET /users/:id')
assert.deepEqual(events.gitlab('accepted').value.filter(e => e.action === 'labeled').map(e => [e.actor.login, e.actor.isBot]), [['service_account_group_9_x1', true], ['ci-helper', true]], 'gitlab: service accounts by name, other bots by GET /users/:id')
assert.notEqual(jqRun(normalizerOf(descriptors.github, 'label-events normalizer'), '{"message":"Not Found"}', ['--arg', 'label', 'x']).status, 0, 'github: an unreadable history must fail, not read as empty')
const perms = {
  github: jqRun(normalizerOf(descriptors.github, 'permission normalizer'), fixture('github-permission-maintainer.json'), ['--arg', 'login', 'MatGren']).value,
  githubReader: jqRun(normalizerOf(descriptors.github, 'permission normalizer'), fixture('github-permission-reader.json'), ['--arg', 'login', 'drive-by']).value,
  gitlab: jqRun(normalizerOf(descriptors.gitlab, 'permission normalizer'), fixture('gitlab-members-all.json'), ['--arg', 'login', 'matgren', '--argjson', 'uid', '7']).value,
  forgejo: jqRun(normalizerOf(descriptors.forgejo, 'permission normalizer'), fixture('forgejo-permission-owner.json'), ['--arg', 'login', 'matgren']).value
}
assert.deepEqual(jqRun(normalizerOf(descriptors.github, 'permission normalizer'), fixture('github-permission-custom-role.json'), ['--arg', 'login', 'MatGren']).value, { login: 'MatGren', permission: 'write' }, 'github: a custom repository role falls back to its base permission')
assert.match(descriptors.forgejo, /answers only a repository admin or the user being asked about[\s\S]*?with `prTriage\.coreTeamFile: null` every author and labeler is treated as external/, 'forgejo: document the admin-token requirement')
assert.deepEqual(perms, { github: { login: 'MatGren', permission: 'maintain' }, githubReader: { login: 'drive-by', permission: 'triage' }, gitlab: { login: 'matgren', permission: 'maintain' }, forgejo: { login: 'matgren', permission: 'admin' } })
assert.notEqual(jqRun(normalizerOf(descriptors.github, 'permission normalizer'), '{"message":"Bad credentials"}', ['--arg', 'login', 'x']).status, 0, 'github: an unreadable permission must fail')

// The decision filter, identical in all three gates
const decisionOf = text => { const m = text.match(/GATE_DECISION=\$\(jq -ce '([^']+)'\)   # review gate decision/); assert.ok(m, 'missing GATE_DECISION'); return m[1] }
const decision = decisionOf(reviewGate)
assert.equal(decisionOf(autoReviewGate), decision); assert.equal(decisionOf(buddyGate), decision)
const coreLogins = coreOk(JSON.parse(fixture('core-team.json')))
const head = 'a'.repeat(40)
const openMercatoConfig = { version: 1, prTriage: { acceptanceLabel: 'needs-triage', acceptedLabel: 'human-triage-accepted', triagedLabel: 'triaged', coreTeamFile: '.github/core-team.json', trustedBots: ['open-mercato-maintenance[bot]', 'open-mercato-assistant[bot]', 'dependabot[bot]'] } }
const decide = (config, facts) => {
  const r = jqRun(decision, JSON.stringify({ gate: ok(config), head, labels: [], triageHeads: [head], author: { login: 'drive-by', isBot: false }, core: { logins: coreLogins }, labelEvents: {}, ...facts }))
  assert.equal(r.status, 0, r.stderr); return r.value
}
const githubEvents = { 'human-triage-accepted': events.github('human-triage-accepted').value, accepted: events.github('accepted').value }
// Opted-in config through review entry
let d = decide(openMercatoConfig, { labels: ['triaged', 'human-triage-accepted'], labelEvents: githubEvents })
assert.deepEqual([d.review, d.accepted, d.authorCore, d.missing], [true, true, false, []], 'accepted by a core human (GitHub history)')
for (const provider of ['gitlab', 'forgejo']) {
  d = decide(openMercatoConfig, { labels: ['triaged', 'human-triage-accepted'], labelEvents: { 'human-triage-accepted': events[provider]('human-triage-accepted').value } })
  assert.equal(d.review, true, `accepted by a core human (${provider} history)`)
}
d = decide(openMercatoConfig, { labels: ['triaged', 'human-triage-accepted'], labelEvents: { 'human-triage-accepted': events.gitlab('human-triage-accepted').value.slice(0, 1) } })
assert.deepEqual([d.review, d.missing, d.acceptance[0].reason], [false, ['acceptance'], 'added by a bot'], 'rejected: added by a bot')
d = decide(openMercatoConfig, { labels: ['triaged', 'human-triage-accepted'], labelEvents: { 'human-triage-accepted': events.forgejo('human-triage-accepted').value.slice(0, 1) } })
assert.deepEqual([d.review, d.acceptance[0].reason], [false, 'added by a non-core account'], 'rejected: added by a non-core account')
d = decide(openMercatoConfig, { labels: ['triaged', 'human-triage-accepted'], labelEvents: { 'human-triage-accepted': null } })
assert.deepEqual([d.review, d.acceptance[0].reason], [false, 'history unreadable'], 'rejected: unreadable history')
d = decide(openMercatoConfig, { labels: ['triaged', 'human-triage-accepted'] })
assert.deepEqual([d.review, d.acceptance[0].reason], [false, 'history unreadable'], 'rejected: descriptor without get-label-events')
d = decide(openMercatoConfig, { labels: ['triaged', 'human-triage-accepted'], labelEvents: githubEvents, core: { logins: null } })
assert.equal(d.review, false, 'an unreadable core team file makes the labeler non-core')
d = decide(openMercatoConfig, { labels: ['triaged', 'human-triage-accepted'], labelEvents: { 'human-triage-accepted': [{ label: 'human-triage-accepted', action: 'labeled', actor: { login: 'open-mercato-assistant[bot]', isBot: null }, createdAt: '2026-11-21T08:00:00Z' }] }, core: { logins: [...coreLogins, 'open-mercato-assistant[bot]'] } })
assert.equal(d.review, false, 'a trusted bot never counts as an acceptor, even when listed as core')
d = decide(openMercatoConfig, { labels: ['human-triage-accepted'], labelEvents: githubEvents })
assert.deepEqual([d.review, d.missing], [false, ['triage']], 'missing triaged label')
d = decide(openMercatoConfig, { labels: ['triaged', 'human-triage-accepted'], labelEvents: githubEvents, triageHeads: ['b'.repeat(40)] })
assert.deepEqual([d.review, d.missing], [false, ['triage']], 'a triage marker for an older head is not triage')
d = decide(openMercatoConfig, { labels: ['triaged'], author: { login: 'pkarw', isBot: false } })
assert.deepEqual([d.review, d.authorCore], [true, true], 'core author needs no acceptance')
// Trusted bots: authorship only, bot accounts only, app/<slug> normalized
assert.equal(decide(openMercatoConfig, { labels: ['triaged'], author: { login: 'dependabot[bot]', isBot: true } }).review, true)
assert.equal(decide(openMercatoConfig, { labels: ['triaged'], author: { login: 'app/dependabot', isBot: null } }).trustedBot, true)
assert.equal(decide(openMercatoConfig, { labels: ['triaged'], author: { login: 'dependabot[bot]', isBot: false } }).trustedBot, false, 'a human account never matches a trusted bot')
assert.deepEqual(decide(openMercatoConfig, { labels: [], author: { login: 'dependabot[bot]', isBot: true } }).missing, ['triage'], 'trusted bots still need triage')
// Legacy label bridge: same provenance checks
const legacyByCore = { accepted: [{ label: 'accepted', action: 'labeled', actor: { login: 'matgren', isBot: false }, createdAt: '2026-11-21T08:00:00Z' }] }
d = decide(openMercatoConfig, { labels: ['triaged', 'accepted'], labelEvents: legacyByCore })
assert.deepEqual([d.review, d.acceptance[0].label], [true, 'accepted'], 'legacy accepted from a core human counts')
d = decide(openMercatoConfig, { labels: ['triaged', 'accepted'], labelEvents: githubEvents })
assert.deepEqual([d.review, d.acceptance[0].reason], [false, 'added by a bot'], 'legacy accepted from a bot does not count')
// The maintainer reviewing in their own session still counts (no current-user exclusion exists in the decision)
assert.doesNotMatch(decision, /currentUser|CURRENT_USER|trustedTriageAuthors/, 'the decision must not exclude the current user or triage authors')
// Unchanged version-1 config through review entry: no gate, legacy permission-based merge acceptance
d = decide(legacyV1, { labels: [], triageHeads: [], core: { permissions: { 'drive-by': 'triage' } } })
assert.deepEqual([d.reviewGate, d.review, d.missing, d.mergeAcceptance], [false, true, [], false], 'version-1 config: review starts, merge still needs acceptance')
d = decide(legacyV1, { labels: ['accepted'], triageHeads: [], core: { permissions: { 'drive-by': 'triage', matgren: 'maintain' } }, labelEvents: legacyByCore })
assert.deepEqual([d.review, d.mergeAcceptance], [true, true], 'version-1 config: a human maintainer\'s legacy accepted still satisfies gate 5')
d = decide(legacyV1, { labels: [], triageHeads: [], author: { login: 'MatGren', isBot: false }, core: { permissions: { matgren: perms.github.permission } } })
assert.equal(d.mergeAcceptance, true, 'version-1 config: a write/maintain author is core, as before')
d = decide(legacyV1, { labels: [], triageHeads: [], author: { login: 'MatGren', isBot: false }, core: { permissions: { matgren: null } } })
assert.equal(d.mergeAcceptance, false, 'an unreadable permission is not core')
// Gate off on an older descriptor (no get-collaborator-permission): author association fallback keeps core authors queueable
// Gate off on an older descriptor (no get-collaborator-permission): only a repository owner counts as core
d = decide(legacyV1, { labels: [], triageHeads: [], author: { login: 'MatGren', isBot: false }, core: { authorAssociation: 'owner' } })
assert.deepEqual([d.review, d.mergeAcceptance, d.refreshDescriptor], [true, true, false], 'gate off + old descriptor: the repository owner is core via get-pr-author-association')
for (const association of ['member', 'collaborator', 'outside-collaborator', 'contributor', 'first-time-contributor', 'none', null]) {
  d = decide(legacyV1, { core: { authorAssociation: association } })
  assert.deepEqual([d.mergeAcceptance, d.refreshDescriptor], [false, true], `association ${association} may lack write access: stays out of merge-queue and asks for a descriptor refresh`)
}
assert.equal(decide(legacyV1, { labels: ['accepted'], core: { authorAssociation: 'none' } }).mergeAcceptance, false, 'gate off + old descriptor: external acceptance stays unverifiable (no label history)')
assert.deepEqual(['mergeAcceptance', 'refreshDescriptor'].map(k => decide(legacyV1, { core: { permissions: { 'drive-by': null }, authorAssociation: 'owner' } })[k]), [false, false], 'a failed permission read on a current descriptor never falls back')
assert.equal(decide(legacyV1, { core: { permissions: { 'drive-by': 'write' } } }).refreshDescriptor, false, 'a current descriptor never asks for a refresh')
for (const association of ['owner', 'member']) {
  assert.equal(decide(openMercatoConfig, { labels: ['triaged'], core: { authorAssociation: association } }).review, false, `gate on: no association fallback (${association})`)
  assert.equal(decide({ prTriage: { reviewGate: true, coreTeamFile: null } }, { labels: ['triaged'], core: { authorAssociation: association } }).review, false, `gate on with permissions: no association fallback (${association})`)
}
assert.match(decision, /\(\(\$in\.core\.authorAssociation \/\/ null\) == "owner"\)/, 'the fallback counts only owner')
assert.doesNotMatch(decision, /"member"|"collaborator"/, 'the fallback never counts member or collaborator')
assert.match(reviewGate, /\*\*Gate-off fallback for older descriptors:\*\*[\s\S]*?Only an `owner` author counts as\s+core/, 'the fallback is documented as owner-only')
assert.match(reviewGate, /Never classify by `author_association` here[\s\S]*?The one exception is the owner-only\s+gate-off fallback/, 'Signal 2 names the owner-only exception instead of contradicting Decision')
assert.doesNotMatch(reviewGate, /an `owner`, `member` or\s+`collaborator` author counts as core/, 'no stale member/collaborator wording')
assert.match(review, /with the gate off, the documented owner-only \*\*get-pr-author-association\*\*\s+fallback/, 'om-review-pr names the owner-only fallback in its reads')
assert.match(merge, /its fallback counts only a repository `owner`[\s\S]*?refresh the\s+tracker descriptor/, 'merge-ready documents the owner-only fallback')
assert.match(read('UPGRADE_NOTES.md'), /counts only a\s+repository `owner` \(from \*\*get-pr-author-association\*\*\) as core/, 'UPGRADE_NOTES documents the owner-only fallback')
assert.match(read('BACKWARD_COMPATIBILITY.md'), /degrades to an owner-only\s+\*\*get-pr-author-association\*\* fallback/, 'BACKWARD_COMPATIBILITY documents the owner-only fallback')
console.log('PASS: provider label history and permission reads feed the gate decision; old and opted-in configs through review entry')

// Setup text states the real defaults: gate keys default to null unless the gate is on
for (const path of [triageSetup, reviewSetup, autoReviewSetup]) {
  const text = read(path)
  assert.match(text, /With the\s+gate off \(also when `prTriage` is absent\) the defaults are\s+`acceptanceLabel: null`, `triagedLabel: null`, `coreTeamFile: null`/, `${path} must state the gate-off defaults`)
  assert.match(text, /Only with the\s+gate on do `acceptanceLabel`, `triagedLabel` and `coreTeamFile` default to\s+`needs-triage`, `triaged` and `\.github\/core-team\.json`/, `${path} must scope the gate defaults`)
}
// Shared orchestrated grammar and restored om-auto-review-pr rules
for (const path of ['skills/om-auto-qa-pr/references/orchestrated-mode.md', 'skills/om-auto-fix-pr/references/orchestrated-mode.md', 'skills/om-auto-review-pr/references/orchestrated-mode.md', 'skills/om-auto-merge-buddy/references/stages.md']) {
  assert.match(read(path), /outcome=<pass\|fail\|pending\|blocked\|waiting-triage\|waiting-acceptance>/, `${path} must carry the shared RESULT grammar`)
}
assert.match(autoReview, /The label rules in this skill's \*\*Rules\*\* section are non-negotiable\./, 'om-auto-review-pr keeps its non-negotiable label rule')
assert.match(autoReview, /reuse the current linked worktree when already inside one \(never nest\); the main worktree stays unchanged; clean up what this run created/, 'om-auto-review-pr keeps its worktree clean-up rule')

// Triaged-label cleanup touches only the triaged label: a human hold such as `qa` survives incomplete triage
const changeOf = text => { const m = text.match(/TRIAGED_LABEL_CHANGE=\$\(jq -cn [^']*'([^']+)'\)   # triaged label change/); assert.ok(m, 'missing TRIAGED_LABEL_CHANGE'); return m[1] }
const change = (t, labels, complete) => { const r = spawnSync('jq', ['-cn', '--argjson', 't', JSON.stringify(t), '--argjson', 'labels', JSON.stringify(labels), '--argjson', 'complete', String(complete), changeOf(triageTemplates)], { encoding: 'utf8', timeout: 5000 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout) }
const held = ['qa', 'triaged', 'needs-qa', 'do-not-merge']
assert.deepEqual(change(gateOn, held, false), { add: [], remove: ['triaged'] }, 'incomplete triage removes only the triaged label; qa and do-not-merge survive')
assert.deepEqual(change(gateOn, ['qa'], true), { add: ['triaged'], remove: [] })
assert.deepEqual(change(gateOn, held, true), { add: [], remove: [] })
assert.deepEqual(change(defaults, held, false), { add: [], remove: [] }, 'with the gate off triage never touches a triaged label')
rejected({ prTriage: { reviewGate: true, triagedLabel: 'qa' } })
console.log('PASS: incomplete triage never clears a human hold')
