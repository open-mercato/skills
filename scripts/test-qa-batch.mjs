#!/usr/bin/env node
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const helper = fileURLToPath(new URL('../skills/om-qa-batch/scripts/classify-batch.mjs', import.meta.url))
const run = input => spawnSync(process.execPath, [helper], { encoding: 'utf8', input: JSON.stringify(input) })
const good = input => { const result = run(input); assert.equal(result.status, 0, result.stderr); return JSON.parse(result.stdout) }

const config = {
  baseBranch: 'main',
  qaGateLabel: 'needs-human-qa',
  humanQaPolicy: {
    paths: ['app/styles/tokens.css'],
    batchCheckLabel: 'qa-batch-check',
    batchPaths: ['src/portal/**'],
    uiPaths: ['**/*.tsx'],
    uiFileThreshold: 3,
    trustedTriageAuthors: ['review-bot'],
    humanVerdictLabels: ['qa-human-ok']
  }
}
const pr = (number, values = {}) => ({ number, title: `PR ${number}`, baseRefName: 'main', author: 'dev', headSha: `sha${number}`, labels: [], files: [], comments: [], ...values })
const triage = (head, lane) => ({ author: 'review-bot[bot]', createdAt: '2026-11-25T10:00:00Z', body: `rationale\n<!-- qa-triage v1\n{"head":"${head}","lane":"${lane}","rules":["B1"]}\n-->` })

const result = good({
  config,
  batchBranch: 'stabilize/main-2026-11-26',
  automationIdentities: [],
  prs: [
    pr(1, { labels: ['needs-human-qa', 'needs-qa'] }),
    pr(2, { labels: ['needs-human-qa', 'qa-approved'], qaApproval: { head: 'sha2', human: true } }),
    pr(3, { labels: ['needs-qa', 'qa-batch-check'] }),
    pr(4, { comments: [triage('sha4', 'batch')], labels: ['needs-qa'] }),
    pr(5, { comments: [triage('stale', 'batch')], labels: ['skip-qa'] }),
    pr(6, { labels: ['needs-qa'], files: [{ path: 'src/portal/login/page.tsx', status: 'modified' }] }),
    pr(7, { labels: ['needs-qa', 'qa-self-verified'], files: [{ path: 'src/admin/List.tsx', status: 'modified' }] }),
    pr(8, { labels: ['needs-qa'], files: [{ path: 'src/admin/List.tsx', status: 'modified' }] }),
    pr(9, { labels: ['skip-qa'], files: [{ path: 'README.md', status: 'modified' }] }),
    pr(10, { baseRefName: 'stabilize/main-2026-11-26' }),
    pr(11, { baseRefName: 'release/1.x' }),
    pr(12, { labels: ['needs-qa'], files: ['a.tsx', 'b.tsx', 'c.tsx', 'd.tsx'].map(path => ({ path, status: 'modified' })) }),
    pr(13, { labels: ['needs-qa', 'qa-self-verified'], files: [{ path: 'src/admin/New.tsx', status: 'added' }] }),
    pr(14, { comments: [{ ...triage('sha14', 'human'), author: 'someone-else' }], labels: ['skip-qa'] }),
    pr(15, { comments: [triage('sha15', 'human')], labels: ['needs-qa'] }),
    pr(16, { labels: ['needs-human-qa', 'qa-failed'] }),
    pr(17, { labels: ['needs-qa'], files: [{ path: 'src/admin/__tests__/List.test.tsx', status: 'modified' }] }),
    pr(18, { labels: ['needs-human-qa', 'qa-approved', 'qa-failed'] }),
    pr(19, { labels: ['needs-human-qa', 'qa-human-ok'] }),
    pr(20, { labels: ['needs-human-qa', 'qa-approved', 'qa-self-verified'] }),
    pr(1, { labels: [] })
  ]
})
const ids = name => result.buckets[name].map(entry => entry.number)
assert.deepEqual(ids('gateMissed'), [1, 15, 16, 18, 19, 20])
assert.deepEqual(ids('coveredHuman'), [2])
assert.deepEqual(ids('batchCheck'), [3, 4])
assert.deepEqual(ids('candidates'), [6, 8, 12, 13])
assert.deepEqual(ids('coveredAuto'), [7])
assert.deepEqual(ids('noManualQa'), [5, 9, 14, 17])
assert.deepEqual(ids('stabilization'), [10])
assert.deepEqual(ids('otherBase'), [11])
assert.equal(result.counts.total, 20)
assert.match(result.buckets.candidates.find(entry => entry.number === 13).reasons.join(' '), /adds UI files/)
const edited = good({ config, prs: [pr(21, { labels: ['needs-qa'], comments: [
  { ...triage('sha21', 'batch'), createdAt: '2026-11-25T09:00:00Z', updatedAt: '2026-11-25T12:00:00Z' },
  { ...triage('sha21', 'auto'), createdAt: '2026-11-25T10:00:00Z' }
] })] })
assert.deepEqual(edited.buckets.batchCheck.map(entry => entry.number), [21], 'an edited triage comment wins by updatedAt')
const noAutoEvidence = good({ config: { ...config, qaBatch: { autoQaEvidenceLabels: [] } }, prs: [pr(7, { labels: ['skip-qa', 'qa-self-verified'] })] })
assert.deepEqual(noAutoEvidence.buckets.coveredAuto, [], 'an explicit empty autoQaEvidenceLabels must not fall back to defaults')
console.log('PASS: batch classifier buckets the human gate, batch lane, trusted triage, evidence and bases')

// A failed verdict remains must-test even after its request label was removed.
const verdicts = good({ config, prs: [
  pr(30, { labels: ['qa-failed', 'qa-self-verified'] }),
  pr(31, { labels: ['qa-failed', 'skip-qa'] }),
  pr(32, { labels: ['needs-human-qa', 'qa-approved'], qaApproval: { head: 'old-head', human: true } }),
  pr(33, { labels: ['needs-human-qa', 'qa-approved'] }),
  pr(34, { labels: ['qa-approved'], qaApproval: { head: 'sha34', human: true }, comments: [triage('sha34', 'human')] }),
  pr(35, { labels: ['qa-approved', 'qa-self-verified'], qaApproval: { head: 'old-head', human: false } })
] })
assert.deepEqual(verdicts.buckets.gateMissed.map(entry => entry.number), [30, 31, 32, 33, 35])
assert.deepEqual(verdicts.buckets.coveredHuman.map(entry => entry.number), [34])
assert.deepEqual(verdicts.buckets.coveredAuto, [])
const malformedTriage = good({ config, prs: [
  pr(36, { comments: [{ ...triage('sha36', 'human'), body: '<!-- qa-triage v1\n{"head":"sha36","lane":"human","rules":"3.2"}\n-->' }], files: ['view.tsx'] }),
  pr(37, { comments: [triage('unbound', 'human')], headSha: undefined, files: ['view.tsx'] }),
  pr(38, { comments: [{ ...triage('sha38', 'human'), body: '<!-- qa-triage v1\nnull\n-->' }], files: ['view.tsx'] })
] })
assert.deepEqual(malformedTriage.buckets.candidates.map(entry => entry.number), [36, 37, 38])
assert.deepEqual(malformedTriage.buckets.gateMissed, [])
console.log('PASS: failed/stale QA stays must-test and malformed or unbound triage is ignored')

const qaResult = (verdict, at, author = 'dev', opts = {}) => {
  const head = 'head' in opts ? opts.head : 'sha'
  const createdAt = 'createdAt' in opts ? opts.createdAt : `2026-11-25T${at}:00:00Z`
  return {
    author,
    ...(createdAt !== undefined ? { createdAt } : {}),
    ...(opts.updatedAt !== undefined ? { updatedAt: opts.updatedAt } : {}),
    body: `report\n<!-- qa-result v1\n${JSON.stringify({ ...(head !== undefined ? { head } : {}), verdict })}\n-->`
  }
}
const uiChange = [{ path: 'src/admin/List.tsx', status: 'modified' }]
const qaPr = (number, comments, values = {}) => pr(number, { labels: ['needs-qa'], files: uiChange, comments, ...values })
const autoQa = good({ config, prs: [
  qaPr(60, [qaResult('NOT_EXECUTED', '10')]),
  qaPr(61, [qaResult('FAIL', '10')]),
  qaPr(62, [qaResult('FAIL', '10')], { files: ['src/api/orders.ts'] }),
  qaPr(63, [qaResult('FAIL', '10'), qaResult('PARTIAL', '11')]),
  qaPr(64, [qaResult('FAIL', '10'), qaResult('NOT_EXECUTED', '11')], { files: ['src/api/orders.ts'] }),
  qaPr(65, [qaResult('FAIL', '10'), qaResult('PASS', '11', 'stranger')]),
  qaPr(66, [qaResult('FAIL', '10')], { labels: ['needs-qa', 'qa-self-verified'] }),
  // Unidentified author, edited older PASS, missing/invalid dates, timezone offsets, and stale/missing head must fail closed.
  qaPr(67, [qaResult('FAIL', '10', ''), qaResult('PASS', '11', '')]),
  qaPr(68, [qaResult('FAIL', '10', undefined), qaResult('PASS', '11', '[bot]')]),
  qaPr(69, [qaResult('PASS', '09', 'dev', { updatedAt: '2026-11-25T12:00:00Z' }), qaResult('FAIL', '10')]),
  qaPr(82, [qaResult('FAIL', '10', 'dev', { createdAt: undefined }), qaResult('PASS', '11')]),
  qaPr(83, [qaResult('FAIL', '10'), qaResult('PASS', '11', 'dev', { createdAt: 'not-a-date' })]),
  qaPr(84, [qaResult('FAIL', '10'), qaResult('PASS', '11', 'dev', { createdAt: '2026-11-25T11:30:00+02:00' })]),
  qaPr(85, [qaResult('FAIL', '10', 'dev', { head: 'sha85' }), qaResult('PASS', '11', 'dev', { head: 'old-head' })]),
  qaPr(86, [qaResult('FAIL', '10', 'dev', { head: undefined }), qaResult('PASS', '11', 'dev', { head: undefined })]),
  qaPr(70, [qaResult('FAIL', '10'), qaResult('PASS', '11')]),
  qaPr(71, [qaResult('FAIL', '10'), qaResult('PASS', '11', 'review-bot')]),
  qaPr(72, [qaResult('NOT_EXECUTED', '10'), qaResult('PARTIAL', '11')]),
  qaPr(73, [qaResult('PASS', '10')]),
  qaPr(74, [{ ...qaResult('FAIL', '10'), body: '<!-- qa-result v1\nnot json\n-->' }]),
  qaPr(75, [qaResult('FAIL', '10', '', { head: 'old-head' }), qaResult('PASS', '11', 'review-bot', { head: 'sha75' })]),
  qaPr(76, [qaResult('FAIL', '11'), qaResult('PASS', '10', 'dev', { createdAt: '2026-11-25T10:00:00-02:00' })]),
  qaPr(77, [qaResult('FAIL', '10', 'dev', { head: 'old-head' }), qaResult('PASS', '11', 'dev', { head: 'sha77' })]),
  qaPr(80, [qaResult('NOT_EXECUTED', '10')], { files: ['src/api/orders.ts'] }),
  qaPr(81, [qaResult('FAIL', '10')], { labels: ['qa-approved'], qaApproval: { head: 'sha81', human: true } })
] })
assert.deepEqual(autoQa.buckets.gateMissed.map(entry => entry.number), [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 82, 83, 84, 85, 86])
assert.match(autoQa.buckets.gateMissed[0].reasons.join(' '), /never ran/)
assert.match(autoQa.buckets.gateMissed[4].reasons.join(' '), /failed/)
assert.deepEqual(autoQa.buckets.candidates.map(entry => entry.number), [70, 71, 72, 73, 74, 75, 76, 77], 'a replaced, passing or malformed result changes nothing')
assert.deepEqual(autoQa.buckets.noManualQa.map(entry => entry.number), [80], 'NOT_EXECUTED without a UI change is not must-test')
assert.deepEqual(autoQa.buckets.coveredHuman.map(entry => entry.number), [81])
console.log('PASS: a standing automatic QA FAIL or NOT_EXECUTED is must-test until a qualifying later result replaces it')

const firstPassFixes = good({ config, batchBranch: 'stabilize/today', prs: [
  pr(40, { baseRefName: 'stabilize/today', labels: ['qa-failed'], files: [{ path: 'src/checkout/page.tsx', status: 'added' }] }),
  pr(41, { baseRefName: 'stabilize/today', labels: ['needs-qa'], files: [{ path: 'src/account/page.tsx', status: 'added' }] }),
  pr(42, { baseRefName: 'stabilize/today', labels: ['qa-batch-check'] }),
  pr(43, { baseRefName: 'stabilize/today', labels: ['qa-approved'], qaApproval: { head: 'sha43', human: true } })
] })
assert.deepEqual(firstPassFixes.buckets.gateMissed.map(entry => entry.number), [40])
assert.deepEqual(firstPassFixes.buckets.candidates.map(entry => entry.number), [41])
assert.deepEqual(firstPassFixes.buckets.batchCheck.map(entry => entry.number), [42])
assert.deepEqual(firstPassFixes.buckets.coveredHuman.map(entry => entry.number), [43])
assert.equal(firstPassFixes.counts.total, 4)
// A fix merged into an earlier batch after its green tag keeps normal QA buckets, never otherBase.
const earlierBatchFixes = good({ config, batchBranch: 'stabilize/today', prs: [
  pr(50, { baseRefName: 'stabilize/main-2026-11-25', labels: ['needs-qa'], files: [{ path: 'src/admin/List.tsx', status: 'modified' }] }),
  pr(51, { baseRefName: 'stabilize/main-2026-11-25', labels: ['skip-qa'] }),
  pr(52, { baseRefName: 'release/1.x', labels: ['needs-qa'] })
] })
assert.deepEqual(earlierBatchFixes.buckets.candidates.map(entry => entry.number), [50])
assert.deepEqual(earlierBatchFixes.buckets.stabilization.map(entry => entry.number), [51])
assert.deepEqual(earlierBatchFixes.buckets.otherBase.map(entry => entry.number), [52])
assert.equal(earlierBatchFixes.buckets.candidates[0].earlierBatch, 'stabilize/main-2026-11-25')
for (const bucket of Object.values(firstPassFixes.buckets)) {
  assert.ok(bucket.every(entry => entry.stabilization === true), 'stabilization remains provenance, not an exemption')
}
console.log('PASS: stabilization fixes present before the first start keep normal QA selection and failure precedence')



const collapsed = good({ config: { ...config, qaGateLabel: 'needs-qa' }, prs: [pr(1, { labels: ['needs-human-qa'] })] })
assert.equal(collapsed.gateLabel, null)
assert.deepEqual(collapsed.buckets.gateMissed, [])
for (const bad of [
  { config: { ...config, humanQaPolicy: { batchPaths: [1] } }, prs: [] },
  { config: { ...config, humanQaPolicy: { uiFileThreshold: -1 } }, prs: [] },
  { config: { ...config, qaBatch: [] }, prs: [] },
  { config, prs: [{ number: 'x' }] },
  { config: { qaGateLabel: 'needs-human-qa' }, prs: [] },
  ...['qa-approved', 'qa-failed', 'needs-qa', 'skip-qa', 'needs-human-qa', 'qa-human-ok',
    'in-progress', 'claim-reset', 'merge-queue', 'automerge-signal-1-cr', 'automerge-signal-2-qa',
    'automerge-signal-3-passes-local-ci-checks', 'risk-high', 'priority-high'].map(label =>
    ({ config: { ...config, humanQaPolicy: { ...config.humanQaPolicy, batchCheckLabel: label } }, prs: [] }))
]) assert.notEqual(run(bad).status, 0, 'must reject ' + JSON.stringify(bad).slice(0, 80))
console.log('PASS: classifier rejects malformed policy, config and PR input')

const setup = read('skills/om-qa-batch/references/agentic-setup.md')
const filter = setup.match(/QA_BATCH=\$\(jq -ce '([^']+)'/)[1]
const load = value => spawnSync('jq', ['-ce', filter], { input: JSON.stringify(value), encoding: 'utf8', timeout: 5000 })
const defaults = JSON.parse(load({}).stdout)
assert.equal(defaults.branchPrefix, 'stabilize/')
assert.equal(defaults.inProgressLabel, 'qa-in-progress')
assert.equal(defaults.blockerLabel, 'qa-blocker')
assert.deepEqual(defaults.bugLabels, ['bug'])
assert.equal(defaults.smoke, null)
assert.deepEqual(defaults.testers, [])
assert.equal(defaults.batchBranchPrefix, 'stabilize/qa-', 'batches are detected by the exact batch prefix, not every stabilize/ branch')
assert.equal(defaults.batchTitle, 'chore(ci): QA batch {date}')
assert.equal(defaults.recordPath, '.ai/runs/{date}-qa-batch.md')
assert.deepEqual(defaults.allowedCutters, [])
assert.equal(defaults.allowedCuttersFile, null)
assert.equal(defaults.allowedCuttersName, 'ALLOWED_LOGINS')
assert.deepEqual(defaults.migrationPaths, ['**/migrations/**'])
assert.equal(JSON.parse(load({ qaBatch: { branchPrefix: 'batch/' } }).stdout).batchBranchPrefix, 'batch/qa-')
const custom = { branchPrefix: 'batch/', greenTagPrefix: 'verified/', smoke: '.ai/qa/smoke.md', inProgressLabel: 'testing', bugLabels: ['bug', 'daily-qa'], blockerLabel: 'blocker', autoQaEvidenceLabels: ['qa-self-verified'], testers: ['qa-anna', 'Tester2'],
  batchBranchPrefix: 'batch/daily-', batchTitle: 'QA batch {date}', recordPath: 'notes/{date}.md', allowedCutters: ['lead'], allowedCuttersFile: 'scripts/ci/guard.ts', allowedCuttersName: 'CUTTERS', migrationPaths: ['db/migrate/**'] }
assert.deepEqual(JSON.parse(load({ qaBatch: custom }).stdout), custom)
for (const qaBatch of [[], 'x',
  ...['branchPrefix', 'greenTagPrefix', 'inProgressLabel', 'blockerLabel', 'bugLabels', 'autoQaEvidenceLabels', 'testers'].flatMap(key => [{ [key]: null }, { [key]: false }]), { branchPrefix: 'no-slash' }, { branchPrefix: '../x/' }, { bugLabels: [] }, { bugLabels: [''] }, { smoke: '' }, { blockerLabel: 'qa-approved' }, { inProgressLabel: 'qa-failed' },
  { batchBranchPrefix: 'other/qa-' }, { batchBranchPrefix: 'stabilize/../x' }, { batchTitle: 'no date' }, { recordPath: '/abs/{date}.md' }, { recordPath: '../{date}.md' }, { recordPath: 'runs/batch.md' },
  { allowedCutters: ['x[bot]'] }, { allowedCuttersFile: '../guard.ts' }, { allowedCuttersName: 'no spaces' }, { allowedCuttersName: '' }, { migrationPaths: [''] }, { migrationPaths: 'x' },
  { testers: 'qa-anna' }, { testers: [''] }, { testers: [1] }, { testers: ['ci-bot[bot]'] }, { testers: ['app/ci'] }, { testers: ['-x'] },
  ...['in-progress', 'ci-monitoring', 'needs-qa', 'skip-qa', 'merge-queue', 'qa', 'qa-self-verified',
    'automerge-signal-1-cr', 'automerge-signal-2-qa', 'automerge-signal-3-passes-local-ci-checks', 'risk-high', 'priority-high'].flatMap(label => [{ inProgressLabel: label }, { blockerLabel: label }, { bugLabels: ['bug', label] }])]) {
  assert.notEqual(load({ qaBatch }).status, 0, 'must reject qaBatch ' + JSON.stringify(qaBatch))
}
const qaBatchConfig = { qaGateLabel: 'needs-human-qa', humanQaPolicy: { batchCheckLabel: 'qa-batch-check' } }
for (const qaBatch of [{ inProgressLabel: 'needs-human-qa' }, { blockerLabel: 'qa-batch-check' }, { bugLabels: ['qa-approved'] }]) {
  assert.notEqual(load({ ...qaBatchConfig, qaBatch }).status, 0, 'must reject colliding qaBatch ' + JSON.stringify(qaBatch))
}
assert.equal(load(qaBatchConfig).status, 0)
// The release-process spec's own qaBatch settings load unchanged.
const specQaBatch = { branchPrefix: 'stabilize/', greenTagPrefix: 'green/', smoke: '.ai/qa/batch-smoke.md', inProgressLabel: 'qa-in-progress', bugLabels: ['bug', 'daily-qa'], blockerLabel: 'qa-blocker', testers: [] }
assert.equal(load({ qaGateLabel: 'needs-human-qa', humanQaPolicy: { batchCheckLabel: 'qa-batch-check', whenUnsure: 'batch' }, qaBatch: specQaBatch }).status, 0)
console.log('PASS: qaBatch loader defaults, custom values and malformed inputs')

// --cut: the QA package renderer is deterministic and never drops must-test detail.
const renderer = fileURLToPath(new URL('../skills/om-qa-batch/scripts/render-package.mjs', import.meta.url))
const render = value => spawnSync(process.execPath, [renderer], { encoding: 'utf8', input: JSON.stringify(value) })
const cutPrs = [
  pr(101, { title: 'feat(sales): quote validity', labels: ['needs-human-qa', 'risk-high', 'priority-high'], files: [{ path: 'packages/core/src/modules/sales/migrations/Migration1.ts', status: 'added' }, { path: 'packages/core/src/modules/sales/ui/Quote.tsx', status: 'modified' }],
    body: '## Summary\n\nQuotes get a **default validity** period.\n\n## Testing\n\n- Open a quote and save it', closingIssues: [7] }),
  pr(102, { title: 'fix(customers): list sort', labels: ['qa-batch-check', 'risk-low'], files: [{ path: 'packages/core/src/modules/customers/List.tsx', status: 'modified' }],
    qaSteps: { url: 'https://example.test/pr/102#c1', firstStep: 'Sort the list by date', p0: 2 } }),
  pr(103, { title: 'docs: readme', labels: ['skip-qa'], files: [{ path: 'README.md', status: 'modified' }] }),
  pr(104, { title: 'fix(ui): small tweak', labels: ['needs-qa'], files: [{ path: 'src/x/Widget.tsx', status: 'modified' }] })
]
const classified = good({ config, batchBranch: 'stabilize/qa-2026-12-10', prs: cutPrs })
const batchInfo = { name: 'stabilize/qa-2026-12-10', date: '2026-12-10', baseBranch: 'main', baseSha: 'b'.repeat(40), from: 'a'.repeat(40),
  fromNote: 'Previous batch #9 merged without a green tag; the range starts at its cut base.', stabilizer: 'lead', recordPath: '.ai/runs/2026-12-10-qa-batch.md',
  openBlockers: [{ number: 55, title: 'Login fails' }], excluded: [{ number: 9, reason: 'earlier batch' }], unmapped: [{ sha: 'c'.repeat(40), subject: 'direct push' }] }
const packageInput = { config, prs: cutPrs, classification: classified, batch: batchInfo }
const first = render(packageInput)
assert.equal(first.status, 0, first.stderr)
assert.equal(render(packageInput).stdout, first.stdout, 'same input renders byte-identical output')
const body = first.stdout
assert.match(body, /^Range: a{40}\.\.b{40}$/m)
assert.match(body, /## ⚠️ Must test \(2\)/)
assert.match(body, /- \[ \] 👤 #101 feat\(sales\): quote validity — risk high · priority high · 🗄 migration · issues #7 · steps: PR description/)
assert.match(body, /What changed: Quotes get a default validity period\./)
assert.match(body, /First step: Open a quote and save it/)
assert.match(body, /\[QA steps\]\(https:\/\/example\.test\/pr\/102#c1\) \(2×P0\)/)
const mustSection = body.split('## ⚠️ Must test')[1].split('## 🔍 Spot check')[0]
assert.ok(mustSection.indexOf('#101') !== -1 && mustSection.indexOf('#102') !== -1)
assert.ok(mustSection.indexOf('#101') < mustSection.indexOf('#102'), 'riskiest area first inside the must-test section')
assert.match(body, /\*\*Migrations\*\* \(the smoke must show them applied\): #101\./)
assert.match(body, /- \[ \] #55 Login fails/)
assert.match(body, /\(no PR found\) cccccccccc direct push/)
assert.match(body, /Excluded #9: earlier batch/)
assert.match(body, /merge commit only[^\n]*Never squash, never rebase/)
assert.match(body, /No PR — source or fix — is ever merged into this branch/)
// Many CI-only PRs with long titles: level 1 still overflows, level 2 collapses the list to numbers.
const filler = Array.from({ length: 200 }, (_, index) => pr(1000 + index, { title: `chore(tooling): ${'long title '.repeat(10)}${index}`, labels: ['skip-qa'], files: [{ path: 'README.md', status: 'modified' }] }))
const bigPrs = [...cutPrs, ...filler]
const bigInput = { config, prs: bigPrs, classification: good({ config, batchBranch: 'stabilize/qa-2026-12-10', prs: bigPrs }), batch: batchInfo }
const fullBig = render(bigInput)
assert.equal(fullBig.status, 0, fullBig.stderr)
const limit = 8000
assert.ok(fullBig.stdout.length > limit, 'fixture must overflow the limit')
const tight = render({ ...bigInput, maxChars: limit })
assert.equal(tight.status, 0, tight.stderr)
assert.ok(tight.stdout.length <= limit, `shortened package (${tight.stdout.length}) must fit maxChars`)
assert.match(tight.stdout, /List shortened to fit the PR description/, 'level 2 collapses the all-PRs list')
assert.match(tight.stdout, /- CI \+ smoke only: #103, #1000, #1001/)
assert.match(tight.stdout, /What changed: Quotes get a default validity period/, 'must-test detail survives shortening')
const level1 = render({ ...packageInput, maxChars: body.length - 1 })
assert.equal(level1.status, 0, level1.stderr)
assert.ok(level1.stdout.length <= body.length - 1)
assert.doesNotMatch(level1.stdout, /List shortened/, 'level 1 keeps the full list when it fits')
// Headings with emoji, numbering and plurals; mentions never ping; green prefix from config.
const headingPrs = [
  pr(201, { title: 'feat(a): one @someone', labels: ['qa-batch-check'], files: [{ path: 'src/a/A.tsx', status: 'modified' }], body: '## 🎯 What changes\n\nThanks @octo-cat for the idea.\n\n## 🧪 Validation\n\n- Run the flow' }),
  pr(202, { title: 'fix(b): two', labels: ['qa-batch-check'], files: [{ path: 'src/b/B.tsx', status: 'modified' }], body: '### 2. Tests\n\n1. Click save' })
]
const headingOut = render({ config: { ...config, qaBatch: { greenTagPrefix: 'verified/' } }, prs: headingPrs, classification: good({ config, prs: headingPrs }), batch: { ...batchInfo, greenTag: undefined } })
assert.equal(headingOut.status, 0, headingOut.stderr)
assert.match(headingOut.stdout, /What changed: Thanks `@octo-cat` for the idea\./)
assert.match(headingOut.stdout, /#201 feat\(a\): one `@someone`/)
assert.match(headingOut.stdout, /First step: Run the flow/)
assert.match(headingOut.stdout, /First step: Click save/)
assert.doesNotMatch(headingOut.stdout, /none written/)
assert.match(headingOut.stdout, /tag that head `verified\/2026-12-10`/)
assert.doesNotMatch(headingOut.stdout.replace(/@lead/g, ''), /(^|[^`])@[a-z]/m, 'no live mentions besides the stabilizer')
assert.doesNotMatch(read('skills/om-qa-batch/scripts/render-package.mjs'), /localeCompare/)
assert.notEqual(render({ ...packageInput, batch: { ...batchInfo, from: 'short' } }).status, 0)
assert.notEqual(render({ ...packageInput, maxChars: 100 }).status, 0)
console.log('PASS: --cut QA package renders deterministically with must-test detail kept')

// --cut: the cutter allow-list is parsed, never grepped.
const cutters = fileURLToPath(new URL('../skills/om-qa-batch/scripts/allowed-cutters.mjs', import.meta.url))
const guard = [
  "// 'mallory' was removed from the list",
  "export const DENIED_LOGINS = new Set(['eve'])",
  "export const ALLOWED_LOGINS: Set<string> = new Set([",
  "  'Lead',",
  "  /* 'trudy' */ 'qa-anna',",
  "])",
  "const fixture = { login: 'oscar' }"
].join('\n')
const allowed = (login, text = guard, name = 'ALLOWED_LOGINS', file = '-') => spawnSync(process.execPath, [cutters, file, name, login], { encoding: 'utf8', input: text }).status
assert.equal(allowed('lead'), 0)
assert.equal(allowed('qa-anna'), 0)
for (const login of ['mallory', 'eve', 'trudy', 'oscar']) assert.equal(allowed(login), 1, login + ' must not pass')
assert.equal(allowed('lead', 'const OTHER = []'), 2, 'missing list is an error, never allowed')
assert.equal(allowed('lead', guard, 'bad name'), 2)
const jsonDir = mkdtempSync(join(tmpdir(), 'cutters-'))
try {
  const jsonFile = join(jsonDir, 'core-team.json')
  writeFileSync(jsonFile, JSON.stringify({ logins: ['Lead'] }))
  assert.equal(allowed('lead', '', 'ALLOWED_LOGINS', jsonFile), 0)
  assert.equal(allowed('eve', '', 'ALLOWED_LOGINS', jsonFile), 1)
} finally { rmSync(jsonDir, { recursive: true, force: true }) }
const cut = read('skills/om-qa-batch/references/cut.md')
assert.doesNotMatch(cut, /\$\{GREEN_PREFIX\}\$\{DATE\}|open batch \$DATE|--sort=-refname/, 'one BATCH_ID for branch, record, commit and tag')
assert.match(cut, /git commit -m "docs\(runs\): open batch \$BATCH_ID"/)
assert.ok(cut.indexOf('git fetch origin "$BASE_BRANCH" --tags --prune') < cut.indexOf('git show "origin/$BASE_BRANCH:$ALLOWED_CUTTERS_FILE"'), 'fetch before reading the base')
assert.match(cut, /isCrossRepository/)
assert.match(read('skills/om-qa-batch/references/batch-window.md'), /`isCrossRepository` false/)
// The documented green-tag sort orders -10 after -9 and ignores other names.
const tagSort = cut.match(/git for-each-ref --format='%\(refname:short\)' "refs\/tags\/\$GREEN_PREFIX" \|\n([\s\S]*?)\n```/)[1]
const sorted = spawnSync('bash', ['-c', `printf '%s\\n' green/2026-12-04 green/2026-12-04-9 green/2026-12-04-10 green/2026-12-03-2 green/notes | ${tagSort}`], { encoding: 'utf8', env: { ...process.env, GREEN_PREFIX: 'green/' } })
assert.equal(sorted.stdout.trim(), 'green/2026-12-04-10', sorted.stderr)
console.log('PASS: --cut parses the cutter allow-list, keeps one batch id and ignores fork batches')

const skill = read('skills/om-qa-batch/SKILL.md')
const writes = read('skills/om-qa-batch/references/tracker-writes.md')
assert.match(skill, /Never merge, tag, push, refresh or close the batch/)
assert.match(skill, /Automation never gives a verdict/)
assert.match(writes, /`stable` is refused while \*\*search-issues\*\* finds an open issue/)
assert.match(writes, /`qaBatch\.blockerLabel`, whichever batch it names/)
assert.match(writes, /`stable`\s+is also refused when the batch head differs from the tested head/)
assert.match(writes, /`QA head: <tested head sha>`/)
assert.match(writes, /\*\*unlabel-pr\*\* `qa-approved`/)
assert.match(writes, /A verdict run skips steps 1-5/)
assert.match(writes, /recorded on the batch PR, never in a local file/)
assert.match(writes, /`stable` is refused when the tested head is unknown/)
assert.match(skill, /Skips steps 1-5/)
assert.match(read('skills/om-qa-batch/references/report-templates.md'), /^Tested head: /m)
const trust = read('skills/om-qa-batch/references/trusted-comments.md')
const window = read('skills/om-qa-batch/references/batch-window.md')
assert.match(trust, /`qaBatch\.testers`[^.]*or \*\*current-user\*\*/)
assert.match(trust, /Assignment, PR authorship and\s+repository role prove nothing/)
assert.match(trust, /\*\*Untrusted marker comments\*\* are ignored, never parsed/)
assert.match(trust, /\^\[0-9a-f\]\{40\}\$/)
assert.match(trust, /\*\*Residual risk\.\*\*/)
// Every reader of checklist or verdict comments points at the one rule and does not restate it.
for (const [name, text] of [['tracker-writes', writes], ['batch-window', window], ['SKILL', skill]]) {
  assert.match(text, /references\/trusted-comments\.md/, name + ' must point to the shared trust rule')
  assert.doesNotMatch(text, /Assignment proves nothing|\*\*Residual risk/, name + ' must not restate the trust rule')
}
// Range start follows the release-process spec: previous green tag first, then the trusted QA head.
assert.match(window, /1\. \*\*The previous green tag\*\*/)
assert.match(window, /Skip a tag that points at `TO` or at\s+any of the batch PR's own commits/)
assert.match(window, /take the newest dated before the current batch PR's\s+`createdAt`/)
assert.match(window, /%\(objecttype\) %\(taggerdate:iso-strict\)/)
assert.match(window, /annotated tag \(`objecttype` `tag`\) is dated by its\s+`taggerdate`/)
assert.match(window, /report names it\s+lightweight/)
assert.match(window, /`FROM` =\s+`git merge-base <tag> <QA head>`, which can only over-include/)
assert.doesNotMatch(window, /use the tag and report the difference/)
assert.match(window, /2\. \*\*The previous batch's tested head\*\*[\s\S]*?`QA head:` of the newest trusted verdict[\s\S]*?`references\/trusted-comments\.md`/)
assert.match(window, /skip any\s+closed without merging/)
assert.match(window, /Never start from the previous batch PR's head \(`headRefOid`\)/)
assert.match(window, /It\s+need not be an ancestor of `TO`/)
assert.doesNotMatch(window, /is an\s+ancestor of `TO`\s+\(`git merge-base --is-ancestor`\)/)
// Enumeration walks every commit, so PRs that arrive through a base merge are never dropped.
assert.doesNotMatch(window.match(/```bash\n([^`]+)```/)[1], /--first-parent/)
assert.doesNotMatch(writes.split('## `--retest`')[1], /--first-parent/)
assert.match(window, /git log --format='%H%x09%P%x09%s' "\$FROM\.\.\$TO"/)
assert.match(window, /A merge commit with no PR of its own/)
assert.doesNotMatch(skill, /every first-parent commit/)
// 2: stale approval uses the trusted verdict only.
assert.match(writes, /`QA head:` of the trusted verdict, or no trusted verdict exists/)
assert.doesNotMatch(writes, /latest verdict comment/)
// 3: the stabilizer never certifies their own batch.
assert.match(writes, /Refuse `stable` when \*\*current-user\*\* stabilized the batch/)
assert.match(writes, /`Stabilizer:` set to the `--stabilizer`\s+login or, without it, the batch PR author/)
assert.match(writes, /`--start` never changes a\s+recorded `Stabilizer:`/)
assert.match(writes, /the `Stabilizer:` login of the checklist comment \(read under\s+`references\/trusted-comments\.md`\)/)
assert.match(writes, /the author or the merger of any stabilization PR \(\*\*list-prs\*\* state\s+merged, base = batch branch/)
assert.match(writes, /the author of any commit on the batch branch/)
assert.match(writes, /teams with more\s+than one tester set `qaBatch\.testers`/)
assert.match(trust, /`Stabilizer:`\) must match/)
assert.match(read('skills/om-qa-batch/references/report-templates.md'), /^Stabilizer: /m)
assert.match(writes, /whatever `qaBatch\.testers` contains/)
// 4: a checklist comment without a Tested head line.
assert.match(writes, /It exists without a `Tested head:` line → treat\s+it as no tested head recorded/)
assert.match(writes, /Each batch has exactly one: the earliest/)
assert.match(writes, /`--start`\s+never moves it/)
assert.match(writes, /`RETEST_FROM` = the `Tested head:` of the checklist comment/)
assert.doesNotMatch(writes, /on the head they tested/)
assert.match(writes, /Refuse when \*\*current-user\*\* is a bot or automation identity/)
assert.match(writes, /stop and name who holds\s+it/)
// Release-process spec alignment.
assert.match(writes, /\*\*Merge-back conflict fix\.\*\*[\s\S]*?the verdict stays on the\s+green-tagged commit: no\s+`--retest` and no new verdict/)
assert.match(writes, /next\s+batch's range starts at that green tag, so they are\s+tested there/)
assert.match(writes, /`qa-failed` is a pipeline label: set it only through\s+the descriptor's `set_pipeline_label` guard/)
assert.match(writes, /stable → \*\*set_pipeline_label\*\* `merge-queue`/)
assert.match(writes, /Unstable → \*\*set_pipeline_label\*\* `qa-failed`/)
assert.doesNotMatch(writes, /\*\*label-pr\*\* `qa-failed`/)
assert.match(writes, /`unstable` is refused while no\s+blocker issue is open/)
assert.match(writes, /QA \(or the stabilizer\) closes the blocker issue\s+by hand/)
assert.match(trust, /never refused for a login missing from `qaBatch\.testers`/)
assert.doesNotMatch(trust, /refuse a \*\*current-user\*\* not in it/)
assert.match(skill, /merge-back conflict fix after the green tag keeps the verdict/)
// Re-review: merge holds survive, the merge-back exception is verified per commit.
assert.match(writes, /carries\s+`do-not-merge` or `blocked`, keep it and skip the pipeline change/)
assert.match(writes, /hold on the PR, skip the pipeline change in both cases and name the hold/)
assert.match(writes, /unless a `do-not-merge` or `blocked`\s+hold is on the PR/)
assert.match(writes, /-eq 3 \] \|\| exit 1   # exactly two parents/)
assert.match(writes, /git merge-base --is-ancestor "\$c\^2" "origin\/\$BASE_BRANCH"/)
assert.match(writes, /Any commit that fails → not this exception/)
assert.match(writes, /[Aa] write action under this exception removes `qa-approved`/)
assert.doesNotMatch(writes, /tester eligibility/)
assert.match(read('skills/om-qa-batch/references/report-templates.md'), /tag green\/<date> on QA head <sha> before merging/)
assert.match(window, /Any other commit after the tag[\s\S]*?was never tested: list it/)
assert.match(writes, /git merge-base --is-ancestor "\$QA_HEAD" "\$BATCH_HEAD" \|\| exit 1/)
assert.match(writes, /A stable verdict under a hold removes `qa-failed` directly/)
assert.match(writes, /An unstable verdict under a\s+hold defers `qa-failed` until the hold is lifted/)
assert.match(window, /newest green tag\s+on that batch, the same tag source 1 picks as `FROM`/)
console.log('PASS: batch skill keeps verdicts human, read-only by default, and refuses stable with open blockers')

// The write workflow must preserve the collection's claim and reporting contract.
const claim = read('skills/om-qa-batch/references/claim-pr.md')
assert.equal(claim, read('skills/om-auto-create-pr/references/claim-pr.md'), 'batch installs its own unchanged canonical claim protocol')
const rules = read('skills/om-qa-batch/references/rules.md')
assert.ok(rules.startsWith(read('skills/om-auto-create-pr/references/rules.md')), 'shared rules remain canonical before batch specifics')
assert.doesNotMatch(rules, /No claim protocol|No label rationale comment/)
assert.match(writes, /Before \*\*any\*\* mutation, including stale-approval withdrawal/)
assert.match(writes, /A refused action makes no changes/)
assert.match(writes, /action-scoped PR claim under\s+`references\/claim-pr\.md`/)
assert.match(writes, /release the exact lock SHA last, on success and failure/)
assert.match(writes, /Keep the\s+persistent `qaBatch\.inProgressLabel`/)
assert.match(read('skills/om-qa-batch/references/report-templates.md'), /🤖 `om-qa-batch` — 🏷️ label rationale/)
assert.match(read('skills/om-qa-batch/references/checklist.md'), /qaApproval/)
assert.match(window, /qualifying QA grant/)
assert.match(read('skills/om-setup-agent-pipeline/SKILL.md'), /"qaBatch": \{\}/)
const configCommands = JSON.parse(read('.ai/agentic.config.json')).validation.commands
for (const command of configCommands) assert.ok(read('SDLC.md').includes('`' + command + '`'), 'SDLC must document ' + command)
console.log('PASS: batch writes keep atomic ownership, refusal before mutation, persistent tester freeze and head-bound evidence')

// Execute the actual freeze preflight: a successful guard that skipped a label
// can no longer reach the checklist/frozen announcement.
const freezePreflight = writes.split('## `--start`')[1].match(/```bash\n([\s\S]*?)```/)[1]
for (const [available, status] of [['yes', 0], ['no', 1]]) {
  const result = spawnSync('bash', ['-c', `label_exists() { [ "$LABEL_AVAILABLE" = yes ] && [ "$1" = qa-in-progress ]; }\n${freezePreflight}\nprintf 'preflight-passed'`], {
    encoding: 'utf8', timeout: 5000,
    env: { ...process.env, QA_BATCH: JSON.stringify({ inProgressLabel: 'qa-in-progress' }), LABEL_AVAILABLE: available }
  })
  assert.equal(result.status, status, result.stderr)
  assert.equal(result.stdout.includes('preflight-passed'), available === 'yes')
}
assert.match(writes, /require that exact label and the tester\s+assignment in the read-back/)
assert.match(writes, /stop before publishing a checklist or announcing a freeze/)
assert.match(writes, /undo only this invocation.s new assignment\/freeze mutations/)
assert.match(window, /complete result set before\s+filtering/)
assert.match(window, /double it until the\s+returned count is below/)
assert.match(window, /unverifiable completeness is a discovery blocker/)
assert.match(window, /<!-- qa-result v1/)
assert.doesNotMatch(window, /state open, limit 20/)
console.log('PASS: missing freeze labels abort before success; discovery and freeze read-back require complete evidence')

// Run the published Git snippets against real merge history rather than only
// asserting their wording. A pre-start stabilization fix and a later base PR
// must both appear, including through the merge's second parent.
const historyDir = mkdtempSync(join(tmpdir(), 'qa-batch-history-'))
try {
  const git = (...args) => {
    const result = spawnSync('git', ['-c', 'tag.gpgSign=false', '-c', 'commit.gpgSign=false', ...args], { cwd: historyDir, encoding: 'utf8', timeout: 5000 })
    assert.equal(result.status, 0, result.stderr)
    return result.stdout.trim()
  }
  git('init', '-q')
  git('config', 'user.name', 'Batch QA fixture')
  git('config', 'user.email', 'qa-fixture@example.invalid')
  git('checkout', '-b', 'fixture-base')
  git('commit', '--allow-empty', '-m', 'previous tested build')
  const from = git('rev-parse', 'HEAD')
  git('tag', 'green/previous')
  git('commit', '--allow-empty', '-m', 'feat: account view (#501)')
  git('checkout', '-b', 'fixture-batch')
  git('commit', '--allow-empty', '-m', 'fix: stabilization before start (#502)')
  git('checkout', 'fixture-base')
  git('commit', '--allow-empty', '-m', 'feat: checkout from newer base (#503)')
  git('checkout', 'fixture-batch')
  git('merge', '--no-edit', 'fixture-base')
  const to = git('rev-parse', 'HEAD')
  git('tag', 'green/current', to)
  git('tag', '-a', 'green/annotated', from, '-m', 'annotated previous build')
  const logSnippet = window.match(/```bash\n([^`]+)```/)[1]
  const log = spawnSync('bash', ['-c', logSnippet], {
    cwd: historyDir, encoding: 'utf8', timeout: 5000,
    env: { ...process.env, FROM: from, TO: to }
  })
  assert.equal(log.status, 0, log.stderr)
  assert.deepEqual([...log.stdout.matchAll(/\(#(\d+)\)/g)].map(match => Number(match[1])).sort(), [501, 502, 503])
  const tagSnippet = window.match(/`(git for-each-ref [^`]+)`/)[1]
  const tags = spawnSync('bash', ['-c', tagSnippet], {
    cwd: historyDir, encoding: 'utf8', timeout: 5000,
    env: { ...process.env, GREEN_PREFIX: 'green/' }
  })
  assert.equal(tags.status, 0, tags.stderr)
  assert.match(tags.stdout, /green\/current commit /)
  assert.match(tags.stdout, /green\/annotated tag /)
  assert.equal(git('rev-parse', 'green/current^{commit}'), to)
  assert.equal(git('rev-parse', 'green/previous^{commit}'), from)

  // Exercise the newly published per-commit merge-back verifier offline.
  git('remote', 'add', 'origin', historyDir)
  git('checkout', 'fixture-base')
  git('commit', '--allow-empty', '-m', 'feat: later base change (#504)')
  git('checkout', 'fixture-batch')
  git('merge', '--no-edit', 'fixture-base')
  const validMerge = git('rev-parse', 'HEAD')
  const mergeCheck = writes.split('**Merge-back conflict fix.**')[1].match(/```bash\n([\s\S]*?)```/)[1]
  const verifyMergeBack = batchHead => spawnSync('bash', ['-c', mergeCheck], {
    cwd: historyDir, encoding: 'utf8', timeout: 5000,
    env: { ...process.env, BASE_BRANCH: 'fixture-base', QA_HEAD: to, BATCH_HEAD: batchHead }
  })
  assert.equal(verifyMergeBack(validMerge).status, 0, 'a real base merge qualifies for the historical-record exception')
  assert.notEqual(verifyMergeBack('f'.repeat(40)).status, 0, 'missing history must fail instead of acting like an empty range')
  git('commit', '--allow-empty', '-m', 'untested direct change')
  assert.notEqual(verifyMergeBack(git('rev-parse', 'HEAD')).status, 0, 'a one-parent change cannot use the exception')
  git('checkout', '-b', 'fixture-foreign', to)
  git('commit', '--allow-empty', '-m', 'unmerged feature change')
  git('checkout', '-b', 'fixture-foreign-merge', validMerge)
  git('merge', '--no-edit', 'fixture-foreign')
  assert.notEqual(verifyMergeBack(git('rev-parse', 'HEAD')).status, 0, 'a two-parent feature merge is not a base merge')

} finally {
  rmSync(historyDir, { recursive: true, force: true })
}
console.log('PASS: published history snippets retain pre-start fixes and second-parent PRs and distinguish current/annotated tags')

assert.doesNotMatch(writes, /so the stabilizer merges without it/)
assert.match(writes, /existing QA gate and exact-head approval requirements still apply/)
assert.match(writes, /scope reconfirmation on the exact current head/)
assert.match(writes, /otherwise retest the changed scope/)
console.log('PASS: a historical green-tag verdict never waives the current merge QA gate')
