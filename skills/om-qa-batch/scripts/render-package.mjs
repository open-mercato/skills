#!/usr/bin/env node
// Renders the batch PR description (the QA package) from the classifier output.
// Pure function of its input: no tracker calls, no git, no clock, no writes.
// Same input → byte-identical output. Rules: references/qa-package.md.
import { readFileSync } from 'node:fs'

const input = JSON.parse(readFileSync(0, 'utf8'))
const fail = message => { process.stderr.write(message + '\n'); process.exit(1) }
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const SHA = /^[0-9a-f]{40}$/

const batch = input.batch
const classification = input.classification
if (!isObject(batch)) fail('batch must be an object')
if (!isObject(classification) || !isObject(classification.buckets)) fail('classification must be classify-batch.mjs output')
for (const key of ['name', 'date', 'baseBranch', 'stabilizer', 'fromNote']) {
  if (typeof batch[key] !== 'string' || batch[key].length === 0) fail(`batch.${key} must be a nonempty string`)
}
if (!SHA.test(batch.baseSha ?? '') || !SHA.test(batch.from ?? '')) fail('batch.baseSha and batch.from must be full commit SHAs')
const config = isObject(input.config) ? input.config : {}
const qaBatch = isObject(config.qaBatch) ? config.qaBatch : {}
const migrationGlobs = qaBatch.migrationPaths === undefined ? ['**/migrations/**'] : qaBatch.migrationPaths
if (!Array.isArray(migrationGlobs) || migrationGlobs.some(glob => typeof glob !== 'string' || glob.length === 0)) fail('qaBatch.migrationPaths must be an array of nonempty globs')
const greenPrefix = typeof qaBatch.greenTagPrefix === 'string' && qaBatch.greenTagPrefix.length > 0 ? qaBatch.greenTagPrefix : 'green/'
const maxChars = Number.isSafeInteger(input.maxChars) && input.maxChars > 0 ? input.maxChars : 60000

const globToRegExp = glob => {
  let pattern = ''
  for (let index = 0; index < glob.length; index++) {
    const char = glob[index]
    if (char === '*') {
      if (glob[index + 1] === '*') {
        index++
        if (glob[index + 1] === '/') { index++; pattern += '(?:.*/)?' } else pattern += '.*'
      } else pattern += '[^/]*'
    } else if (char === '?') pattern += '[^/]'
    else pattern += char.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${pattern}$`)
}
const migrationMatchers = migrationGlobs.map(globToRegExp)
const isMigration = path => migrationMatchers.some(regex => regex.test(path))

// Facts per PR, keyed by number.
const facts = new Map()
for (const pr of Array.isArray(input.prs) ? input.prs : []) {
  if (!Number.isSafeInteger(pr?.number)) continue
  facts.set(pr.number, pr)
}
const labelsOf = pr => (pr?.labels ?? []).map(label => typeof label === 'string' ? label : label?.name).filter(Boolean)
const filesOf = pr => (pr?.files ?? []).map(file => typeof file === 'string' ? file : file?.path).filter(Boolean)

const RISKS = ['risk-high', 'risk-medium', 'risk-low']
const PRIORITIES = ['priority-extreme', 'priority-high', 'priority-medium', 'priority-low']
const riskOf = labels => { const found = RISKS.find(name => labels.includes(name)); return found ? found.slice(5) : 'unset' }
const riskRank = risk => ({ high: 0, medium: 1, unset: 1, low: 2 })[risk]
const priorityOf = labels => { const found = PRIORITIES.find(name => labels.includes(name)); return found ? found.slice(9) : 'unset' }
const priorityRank = priority => ({ extreme: 0, high: 1, medium: 2, unset: 2, low: 3 })[priority]

const oneLine = text => String(text ?? '')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/<[^>]+>/g, ' ')
  .replace(/[*_`>#|]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  // Neutralise mentions: a code span never notifies anyone.
  .replace(/(^|[^A-Za-z0-9_`/.])@([A-Za-z0-9](?:[A-Za-z0-9-]{0,38})(?:\/[A-Za-z0-9._-]+)?)/g, '$1`@$2`')
const clip = (text, limit) => text.length <= limit ? text : text.slice(0, limit - 1).trimEnd() + '…'

// Heading text for matching: lowercase, leading emoji / numbering / punctuation dropped.
const normalizeHeading = text => oneLine(text).toLowerCase().replace(/^[^a-z]+/, '').replace(/[:.]+$/, '').trim()
// Split a markdown body into [{heading, text}] sections; text before the first heading has heading ''.
const sections = body => {
  const out = [{ heading: '', lines: [] }]
  for (const line of String(body ?? '').replace(/\r\n/g, '\n').split('\n')) {
    const heading = line.match(/^#{1,6}\s+(.*)$/)
    if (heading) out.push({ heading: normalizeHeading(heading[1]), lines: [] })
    else out.at(-1).lines.push(line)
  }
  return out.map(section => ({ heading: section.heading, text: section.lines.join('\n') }))
}
const firstParagraph = text => {
  for (const block of String(text).split(/\n\s*\n/)) {
    const clean = oneLine(block.replace(/^\s*[-*+]\s+\[[ xX]\]\s*/gm, '').replace(/^\s*([-*+]|\d+\.)\s+/gm, ''))
    if (clean.length > 0) return clean
  }
  return ''
}
const firstListItem = text => {
  for (const line of String(text).split('\n')) {
    const item = line.match(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s*)?(.*)$/)
    if (item && oneLine(item[1]).length > 0) return oneLine(item[1])
  }
  return firstParagraph(text)
}
const WHAT = /^(summary|summaries|what('?s)? (changes?|changed)|changes?|changelog|description|why|overview|goals?|context|motivation|tl;?dr)\b/
const STEPS = /^(tests?|testing|test (plans?|steps?|notes?|instructions?)|how to (test|verify|qa|check)|qa\b|validation|verification|verify|manual (tests?|testing|qa)|steps to (test|verify|reproduce))\b/
const whatChanged = pr => {
  const parts = sections(pr?.body)
  const named = parts.find(part => WHAT.test(part.heading) && !STEPS.test(part.heading) && firstParagraph(part.text))
  const text = named ? firstParagraph(named.text) : firstParagraph(parts.find(part => !STEPS.test(part.heading) && firstParagraph(part.text))?.text ?? '')
  return text ? clip(text, 240) : 'no description; read the diff'
}
const testSteps = pr => {
  const steps = isObject(pr?.qaSteps) ? pr.qaSteps : null
  if (steps && typeof steps.url === 'string' && /^https:\/\//.test(steps.url)) {
    const p0 = Number.isSafeInteger(steps.p0) && steps.p0 > 0 ? ` (${steps.p0}×P0)` : ''
    const first = steps.firstStep ? clip(oneLine(steps.firstStep), 240) : null
    return { label: `[QA steps](${steps.url})${p0}`, first }
  }
  const part = sections(pr?.body).find(section => STEPS.test(section.heading) && firstListItem(section.text))
  if (part) return { label: 'steps: PR description', first: clip(firstListItem(part.text), 240) }
  return { label: 'steps: none written, see what changed', first: null }
}
const titleType = title => (String(title).match(/^([a-z]+)(?:\([^)]*\))?!?:/) ?? [])[1] ?? 'other'

const gateLabel = classification.gateLabel ?? null
const describe = entry => {
  const pr = facts.get(entry.number) ?? {}
  const labels = labelsOf(pr)
  const files = filesOf(pr)
  const risk = riskOf(labels)
  const priority = priorityOf(labels)
  const issues = (pr.closingIssues ?? []).filter(Number.isSafeInteger)
  return {
    number: entry.number,
    title: oneLine(entry.title || pr.title || ''),
    author: entry.author || '',
    area: entry.areas?.[0] ?? 'tooling / docs',
    reasons: entry.reasons ?? [],
    risk, priority, issues,
    human: Boolean(gateLabel && labels.includes(gateLabel)),
    migration: files.some(isMigration),
    type: titleType(entry.title || pr.title || ''),
    mergedAt: typeof pr.mergedAt === 'string' ? pr.mergedAt.slice(0, 10) : '',
    what: whatChanged(pr),
    steps: testSteps(pr)
  }
}
// Code-point order, independent of the host locale, so output stays byte-identical.
const compareText = (left, right) => left < right ? -1 : left > right ? 1 : 0
const byRisk = (left, right) => riskRank(left.risk) - riskRank(right.risk) || priorityRank(left.priority) - priorityRank(right.priority) || left.number - right.number
const groupByArea = items => {
  const groups = new Map()
  for (const item of items) groups.set(item.area, [...(groups.get(item.area) ?? []), item])
  return [...groups.entries()]
    .map(([area, list]) => ({ area, list: list.sort(byRisk) }))
    .sort((left, right) => byRisk(left.list[0], right.list[0]) || right.list.length - left.list.length || compareText(left.area, right.area))
}

const buckets = classification.buckets
const take = name => (buckets[name] ?? []).map(describe)
const mustTest = [...take('gateMissed').map(item => ({ ...item, part: 'Must test' })), ...take('batchCheck').map(item => ({ ...item, part: 'Must test' }))]
const candidates = take('candidates')
const agentJudgment = item => item.reasons.length === 1 && /agent judgment/.test(item.reasons[0])
const spot = candidates.filter(item => !agentJudgment(item)).map(item => ({ ...item, part: 'Spot check' }))
const optional = candidates.filter(agentJudgment).map(item => ({ ...item, part: 'Optional' }))
const coveredHuman = take('coveredHuman').map(item => ({ ...item, part: 'Covered by human QA' }))
const coveredAuto = take('coveredAuto').map(item => ({ ...item, part: 'Covered by automatic QA' }))
const ciOnly = [...take('noManualQa'), ...take('stabilization'), ...take('otherBase')].map(item => ({ ...item, part: 'CI + smoke only' }))
const all = [...mustTest, ...spot, ...optional, ...coveredHuman, ...coveredAuto, ...ciOnly]
const unmapped = (batch.unmapped ?? []).filter(item => SHA.test(item?.sha ?? ''))
const unavailable = (batch.unavailable ?? []).filter(Number.isSafeInteger).sort((a, b) => a - b)
const excluded = (batch.excluded ?? []).filter(item => Number.isSafeInteger(item?.number))
const blockers = (batch.openBlockers ?? []).filter(item => Number.isSafeInteger(item?.number))
const short = sha => sha.slice(0, 10)
const count = (list, key) => { const map = new Map(); for (const item of list) map.set(item[key], (map.get(item[key]) ?? 0) + 1); return [...map.entries()].sort((a, b) => b[1] - a[1] || compareText(String(a[0]), String(b[0]))) }

const flags = item => item.human ? '👤 ' : ''
const meta = item => [`risk ${item.risk}`, `priority ${item.priority}`, item.migration ? '🗄 migration' : null, item.issues.length ? `issues ${item.issues.map(n => '#' + n).join(', ')}` : null, item.steps.label].filter(Boolean).join(' · ')
const checkItem = (item, detail) => {
  const lines = [`- [ ] ${flags(item)}#${item.number} ${item.title} — ${meta(item)}`]
  if (detail) {
    lines.push(`  - Why: ${item.reasons.join('; ') || item.part}`)
    lines.push(`  - What changed: ${item.what}`)
    if (item.steps.first) lines.push(`  - First step: ${item.steps.first}`)
  }
  return lines.join('\n')
}
const areaSections = (items, detail) => groupByArea(items).map(group => `**${group.area}**\n\n${group.list.map(item => checkItem(item, detail)).join('\n')}`).join('\n\n')

const render = level => {
  // level 0: full; 1: spot/optional without detail; 2: also collapse the all-PRs list to numbers.
  const out = []
  out.push(`QA batch ${batch.date}, cut on demand from \`${batch.baseBranch}\`. No PR merges into this branch; only the stabilizer pushes fixes onto it.`)
  out.push('')
  out.push('| | |\n|---|---|')
  out.push(`| Stabilizer | \`${batch.stabilizer}\` |`)
  out.push(`| Base | \`${batch.baseBranch}\` @ ${batch.baseSha} |`)
  out.push(`| Range under QA | \`${short(batch.from)}..${short(batch.baseSha)}\`: ${all.length} PRs. ${oneLine(batch.fromNote)} |`)
  out.push(`| Batch record | \`${batch.recordPath ?? 'record file'}\` |`)
  out.push('')
  out.push(`Range: ${batch.from}..${batch.baseSha}`)
  out.push('')
  out.push('## 🧪 What QA covers')
  out.push('')
  out.push('| Part | PRs |\n|---|---|')
  for (const [part, list] of [['⚠️ Must test', mustTest], ['🔍 Spot check', spot], ['Optional', optional], ['Covered by human QA', coveredHuman], ['Covered by automatic QA', coveredAuto], ['CI + smoke only', ciOnly]]) out.push(`| ${part} | ${list.length} |`)
  if (unmapped.length || unavailable.length) out.push(`| Not classified | ${unmapped.length + unavailable.length} |`)
  out.push('')
  out.push(`- **By area:** ${count(all, 'area').map(([name, n]) => `${name} ${n}`).join(' · ') || 'none'}`)
  out.push(`- **By type:** ${count(all, 'type').map(([name, n]) => `${name} ${n}`).join(' · ') || 'none'}`)
  const top = [...mustTest, ...spot].filter(item => item.risk === 'high' || item.priority === 'extreme').sort(byRisk).slice(0, 10)
  if (top.length) out.push('', '**Top risks:**', '', ...top.map(item => `- #${item.number} ${item.area}: ${item.title}${item.migration ? ' (migration)' : ''}`))
  const migrations = all.filter(item => item.migration).map(item => item.number).sort((a, b) => a - b)
  if (migrations.length) out.push('', `**Migrations** (the smoke must show them applied): ${migrations.map(n => '#' + n).join(', ')}.`)
  out.push('', '**Order.** Smoke first, then the must-test PRs top to bottom (areas with high-risk PRs first; inside an area high risk → high priority), then spot checks.' + (mustTest.length > 15 ? ` There are ${mustTest.length} must-test PRs: split them across QA sessions on this batch and list each session in the record file.` : ''))
  out.push('', '## ⛔ Open blockers from earlier batches', '')
  out.push(blockers.length ? blockers.map(item => `- [ ] #${item.number} ${oneLine(item.title)}`).join('\n') : '- none')
  out.push('', `## ⚠️ Must test (${mustTest.length})`, '')
  out.push(mustTest.length ? (gateLabel ? `👤 marks PRs that carry \`${gateLabel}\`.\n\n` : '') + areaSections(mustTest, true) : 'none')
  out.push('', `## 🔍 Spot check (${spot.length})`, '')
  out.push(spot.length ? areaSections(spot, level === 0) : 'none')
  if (optional.length) out.push('', `<details><summary>Optional (${optional.length}): only if time remains</summary>`, '', areaSections(optional, false), '', '</details>')
  out.push('', `<details><summary>✅ All PRs in the range (${all.length})</summary>`, '')
  if (level < 2) {
    for (const group of groupByArea(all)) out.push(`**${group.area}** (${group.list.length})`, '', ...group.list.map(item => `- #${item.number} ${item.title} — ${[item.author ? 'by ' + item.author : null, item.mergedAt ? 'merged ' + item.mergedAt : null, item.part].filter(Boolean).join(' · ')}`), '')
  } else {
    for (const part of ['Must test', 'Spot check', 'Optional', 'Covered by human QA', 'Covered by automatic QA', 'CI + smoke only']) {
      const numbers = all.filter(item => item.part === part).map(item => item.number).sort((a, b) => a - b)
      if (numbers.length) out.push(`- ${part}: ${numbers.map(n => '#' + n).join(', ')}`)
    }
    out.push('', 'List shortened to fit the PR description; the batch checklist file has every PR.', '')
  }
  if (unavailable.length) out.push(`- Metadata unavailable (not classified, check by hand): ${unavailable.map(n => '#' + n).join(', ')}`)
  for (const item of unmapped) out.push(`- (no PR found) ${short(item.sha)} ${oneLine(item.subject)}`)
  for (const item of excluded) out.push(`- Excluded #${item.number}: ${oneLine(item.reason)}`)
  out.push('', '</details>')
  out.push('', '## 🚀 Lifecycle', '')
  out.push(`- **One QA pass** on this batch. Blockers become issues and a comment here mentioning @${batch.stabilizer}.`)
  out.push(`- **Fix forward:** only the stabilizer pushes fix commits onto \`${batch.name}\`. No PR — source or fix — is ever merged into this branch.`)
  out.push(`- **Green tag:** after a STABLE verdict on a head with a green full suite, tag that head \`${batch.greenTag ?? greenPrefix + batch.date}\` and push the tag. Never skip it: the next batch's range starts there.`)
  out.push(`- **Merge back** into \`${batch.baseBranch}\` with a merge commit only, pinned to the tagged head (after a merge-back conflict: to the resolved head once its full suite is green). Never squash, never rebase.`)
  return out.join('\n') + '\n'
}

let body = render(0)
if (body.length > maxChars) body = render(1)
if (body.length > maxChars) body = render(2)
if (body.length > maxChars) fail(`package is ${body.length} characters, over the ${maxChars} limit even when shortened`)
process.stdout.write(body)
