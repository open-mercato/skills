import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const reference = read('skills/om-auto-qa-pr/references/complex-mode.md')
const code = reference.match(/```javascript\n([\s\S]*?)\n```/)[1]
const verdict = runInNewContext(`${code}\ncomplexQaVerdict`)
for (const mode of ['standalone', 'orchestrated']) {
  for (const missing of ['second actor', 'permission check']) {
    assert.equal(verdict([{result:'PASS'}, {name:missing,result:'not exercised',reason:'account unavailable'}]), 'PARTIAL', `${mode}: ${missing}`)
  }
  assert.equal(verdict([{result:'PASS'}, {result:'PASS'}]), 'PASS', `${mode}: fully exercised`)
  assert.equal(verdict([{result:'PASS'}, {result:'FAIL'}]), 'FAIL')
  assert.equal(verdict([{result:'PASS'}, {applicable:false,reason:'single language product'}]), 'PASS')
  assert.equal(verdict([]), 'NOT_EXECUTED')
  assert.equal(verdict([{result:'not exercised',reason:'no browser'}]), 'NOT_EXECUTED', `${mode}: nothing ran`)
}
const proof = { baseSha: 'abc', baseReproduction: 'PUT /api/orders 400 on base', issue: 'https://tracker/1' }
const preExisting = { step: 2, result: 'PRE_EXISTING', ...proof }
const repeat = { step: '2b', repeats: 2, result: 'PASS' }
assert.equal(verdict([{result:'PASS'}, preExisting, repeat]), 'PASS', 'a proven base-branch bug does not fail the PR')
assert.equal(verdict([{result:'PASS'}, preExisting]), 'PARTIAL', 'the check behind a base-branch bug was never shown to work')
assert.equal(verdict([{result:'PASS'}, preExisting, { ...repeat, result: 'FAIL' }]), 'FAIL')
for (const missing of Object.keys(proof)) {
  assert.equal(verdict([{result:'PASS'}, { ...preExisting, [missing]: undefined }]), 'FAIL', `PRE_EXISTING without ${missing}`)
  assert.equal(verdict([{result:'PASS'}, { ...preExisting, [missing]: '   ' }]), 'FAIL', `PRE_EXISTING with blank ${missing}`)
}
assert.equal(verdict([preExisting]), 'PARTIAL', 'nothing about the PR itself was shown to work')
assert.equal(verdict([{result:'FAIL'}, {result:'PASS',name:'2b workaround'}]), 'FAIL', 'a workaround never replaces the failed step')
assert.match(reference, /PARTIAL cannot grant `selfqa=eligible`, `qa-approved` or `qa-self-verified`/)
const skill = read('skills/om-auto-qa-pr/SKILL.md')
assert.match(skill, /Use complex depth unless `--basic` is explicit/)
assert.match(skill, /Load `references\/complex-mode.md` before scoping/)
assert.match(skill, /reject both depth flags together/)
assert.match(skill, /`om-prepare-issue`/)
assert.match(skill, /\*\*search-issues\*\*/)
const orchestrated = read('skills/om-auto-qa-pr/references/orchestrated-mode.md')
assert.match(orchestrated, /Complex depth is the default under `--orchestrated`/)
assert.match(orchestrated, /`PRE_EXISTING` base-branch bugs are found or filed directly/)
const driving = read('skills/om-auto-qa-pr/references/driving-scenario.md')
assert.match(skill, /\*\*Freeze the plan\*\*/)
assert.match(driving, /Collect errors from \*\*every\*\* run in the session/)
assert.match(driving, /Never loosen an expected outcome after it failed/)
assert.match(driving, /an existing `FAIL` is never downgraded to `PARTIAL`/)
assert.match(driving, /separate temporary worktree and environment/)
assert.match(driving, /without asking the user/)
assert.match(driving, /record `wrong` and `corrected`/)
assert.match(driving, /a refusal missing from the plan stays `FAIL`/)
assert.match(reference, /\*\*A new refusal is a behavior change\.\*\*/)
assert.match(reference, /\*\*Write that evidence into the plan\*\*/)
assert.match(driving, /\| `ENVIRONMENT` \| A 502 or 503/)
assert.match(driving, /\*\*A check behind a `PRE_EXISTING` error is repeated\.\*\*/)
assert.match(driving, /\*\*Set up the environment so it adds no errors\.\*\*/)
assert.match(driving, /\*\*A failed step outside the diff still needs the base branch\.\*\*/)
assert.match(driving, /a 400, 404, 405, 415 or 422/)
assert.match(reference, /make its\n   dependency fail once/)
const templates = read('skills/om-auto-qa-pr/references/report-templates.md')
assert.match(templates, /### ⚠️ Deviations and unexpected errors/)
assert.match(templates, /<!-- qa-result v1\n/)
console.log('Complex QA defaults and required-step verdict regressions passed.')
