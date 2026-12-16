# Optional capability config

These additive keys extend `.ai/agentic.config.json` for installed skills. A
fresh setup writes their safe defaults only when the corresponding repository
surface is detected or the user enables that capability; an existing config
keeps absent keys absent. Consumers must apply the defaults below, so older
committed configs keep working.

| Key | Default | Owner / meaning |
|---|---|---|
| `agentHarness` | `null` | `om-setup-agent-harness`; optional staged-workflow model registry. Absence keeps host-only `standard` usable; non-standard profiles require validated bindings. |
| `agentsMd.template` | `null` | `om-create-agents-md`; repo-relative authoring template. |
| `smartTest.map` | `".ai/test-map.json"` | `om-smart-test`; affected-unit map. |
| `smartTest.suites` | absent | `om-smart-test`; named test suite definitions; absent derives from `validation.commands`. |
| `reviewSweep.maxParallel` | `1` | `om-review-prs --subagents` only; positive integer concurrency limit, overridden by `--parallel N`. Unflagged sweeps ignore it. |
| `reviewSweep.coordinationRoot` | `null` | `om-review-prs --subagents` only; existing absolute shared directory, or automatic repository-specific local storage when absent/null. |
| `paths.specTemplate` | `null` | `om-pre-implement-spec`; repo-relative spec template. |
| `paths.ejectLedger` | `".ai/ejected.json"` | `om-eject-and-customize`; provenance ledger. |
| `knowledge.sources` | `[]` | `om-framework-context`; canonical knowledge-source entries. |
| `knowledge.resolver` | `null` | `om-framework-context`; optional configured resolver. |
| `securityChecklist` | `null` | `om-auto-sec-report-pr`; repo-local security checklist. |
| `securityReport.publish` | `"local"` | Security-report skills; `"pr"` is an explicit publication opt-in. |
| `securityReport.disclosure` | `"withhold-live"` | Security-report skills; public disclosure policy. |
| `dependencyAudit.minSeverity` | `"high"` | `om-auto-audit-dependencies`; issue threshold (`low`, `moderate`, `high`, `critical`); CLI overrides it. |
| `dependencyAudit.ignore` | `[]` | `om-auto-audit-dependencies`; accepted-risk objects with advisory `id`, required `reason`, optional inclusive UTC `until` date; malformed/expired entries do not apply. |
| `help.data` | `[".ai/help/*.md"]` | `om-help`; repository routing data. |
| `help.skillRoots` | `[]` | `om-help`; extra installed-skill roots. |
| `judge.criteria` | `".ai/judge-criteria.md"` | `om-judge-agent-session`; evaluation criteria. |
| `judge.requiredAttestations` | absent | `om-judge-agent-session`; repo-required attestations. |
| `sessionShare.enabled` | `false` | `om-share-this-session`; hard publication opt-in. |
| `sessionShare.issueRepo` | `null` | `om-share-this-session`; destination for the feedback issue. |
| `sessionShare.storageRepo` | `null` | `om-share-this-session`; optional distinct artifact repository. |
| `harness.catalog` | `".ai/harness/cases.json"` | `om-evolve-harness`; case catalog. |
| `harness.caseTemplate` | built-in template | Optional repo-owned case template. |
| `harness.lessons` | `".ai/lessons.md"` | Indexed lesson records; missing file skips the lesson scan. |
| `harness.mandatoryTags` | catalog-defined | Safety tags that always rerun. |
| `harness.onDemandContext` | `["**/references/**"]` | Context excluded from initial but included in total budgets. |
| `harness.defaultRunner` | absent | Default authenticated live runner. |
| `harness.commands.validateCase` | required when harness enabled | Deterministic one-case validation. |
| `harness.commands.validateAll` | required when harness enabled | Catalog/schema/budget validation. |
| `harness.commands.validateLive`, `validateFamily`, `fixture`, `validateWritable`, `judge`, `release`, `validateKnowledgeChange`, `syncCheck` | absent | Optional repo-owned harness lanes; missing lanes report `NOT RUN`, and missing `release` prevents completion. |
| `platform.repo` / `platform.branch` | absent | `om-gap-analysis`; repository and integration branch to ground against. |
| `platform.companionRepo` | absent | Optional companion capability repository. |
| `platform.specsPath` | absent | Colon-separated platform spec paths. |
| `platform.checkoutCandidates` / `platform.companionCheckoutCandidates` | absent | Colon-separated existing checkout candidates. |
| `platform.cloneUrl` / `platform.companionCloneUrl` | absent | Code-host URLs required only when the skill must auto-clone a managed checkout. |
| `platform.significantPrAdditions` | absent | Optional review-depth threshold. |
| `platform.tierMap` | `[]` | Path-prefix to license-tier mapping. |
| `ux.healthReport` | `null` | `om-ux-review-pr`; optional repo-relative health snapshot. |
| `design.provider` | `null` | `om-figma-design-with-ds`; design-tool descriptor name. |
| `autofix.label` | `"cez-autofix"` | `om-auto-issue-triage`; human-confirmed issue queue label. It does not install or invoke a worker. |
| `autofix.eligibility.lookbackDays` | `30` | Issue-triage window length; preserve explicit configured values. |
| `autofix.eligibility.analyzeLimit` | `100` | Most in-window issues gated and ranked. |
| `autofix.eligibility.limit` | `20` | Shortlist assessed for current relevance and bounded work, capped at analyzeLimit. |
| `autofix.eligibility.excludeLabels` | `["blocked","do-not-fix"]` | Explicit issue exclusions; current/uncertain claims and closed/already-queued issues are always ineligible. |
| `automerge.label` | `"automerge"` | `om-auto-merge-buddy`; the human-applied PR label that puts a PR in the unattended merge queue. Setup creates it with the taxonomy. The optional `automerge-now` label also admits a PR. |
| `automerge.mode` | `"prepare-and-merge"` | `om-auto-merge-buddy`; guarded squash-merge once all signals/policy hold; `prepare-to-merge` opts out of merging. Explicit `--mode` overrides config. |
| `automerge.requireIndependentReview` | `false` | Boolean; require separate human native current-head approval only when true. `--require-independent-review` / `--skip-independent-review` override config; automatic review remains required. The live `automerge-now` + `automerge-force` pair skips separate native approval. |
| `automerge.defaultToHumanQa` | `false` | Missing required approval normally routes to real automatic QA/sign-off; true opts into human QA. `--human-qa`/`--auto-qa` override, without waiving eligibility or fabricating labels. |
| `automerge.humanOnlyLabels` | `[]` | Array of nonempty label strings; matches require pinned human QA under ordinary policy and auto-QA under the two-label policy. Invalid values stop before claims/proposals. |
| `qaGateLabel` | `"needs-qa"` | Nonempty label the QA gate keys on. A narrower label (for example `needs-human-qa`) leaves `needs-qa` as a request for automatic QA only; automation applies the narrower label to protected and human-only PRs and never removes a human-applied one. |
| `qaSelfSignoffRiskHigh` | `false` | `om-auto-qa-pr`, `om-auto-merge-buddy`, `om-approve-merge-pr`; `true` extends the self-QA exception to `risk-high` PRs carrying `needs-qa`. It never covers a narrower `qaGateLabel`. Only the boolean `true` counts, and it is read from the PR's base branch, so a PR cannot grant it to itself. Opt in only with another human QA backstop. |
| `qaReadyLabel` | `null` | Optional label meaning "ready for a human tester now". Owned by the repository (typically a workflow); skills only read it. |
| `humanQaPolicy` | see below | QA triage policy read by `om-auto-review-pr`. `paths`: globs; a changed non-test file matching one puts the PR in the human lane. `uiPaths`: globs that count as UI files (empty = any rendered file). `uiFileThreshold`: nonnegative integer; more changed UI files than this puts the PR in the human lane (`0` disables). `whenUnsure`: `human` (default), `auto`, or `batch` (only with `batchCheckLabel`). `approvedDesign`: `{ "source": "merged-spec" | "none", "label": null | "<name>" }`; with `merged-spec`, a design is approved when a referenced spec already on the base branch has mockups for the changed screens, and triage applies `label` when set. `humanVerdictLabels`: extra labels triage must never remove. `trustedTriageAuthors`: logins, besides the automation identity, whose `qa-triage` block consumers may trust. `batchCheckLabel`: `null` or a label; when set, triage adds it to merged-later work a human should check in the next batch (approved-design UX, hard-to-automate interactions, the size net, unsure cases with `whenUnsure: "batch"`) instead of blocking the merge, and `om-qa-batch` builds the batch checklist from it. `batchPaths`: globs; a changed non-test file matching one adds the batch-check label. Defaults: `[]`, `[]`, `0`, `"human"`, `{ "source": "merged-spec", "label": null }`, `[]`, `[]`, `null`, `[]`. Invalid values stop before claims. Supersedes `automerge.humanOnlyLabels` / `humanOnlyAuthors`, which stay honored and deprecated. |
| `qaBatch` | see below | `om-qa-batch`; batch QA settings. `branchPrefix` (`"stabilize/"`): prefix of stabilization branches. `batchBranchPrefix` (`branchPrefix` + `"qa-"`): exact head-branch prefix of a batch PR, so other stabilization branches (CI-fix bots) are never taken for batches; must start with `branchPrefix`. `batchTitle` (`"chore(ci): QA batch {date}"`) and `recordPath` (`".ai/runs/{date}-qa-batch.md"`): the batch PR title and the record `--cut` commits. `allowedCutters` (`[]`) / `allowedCuttersFile` (`null`) / `allowedCuttersName` (`"ALLOWED_LOGINS"`): logins that may open batch PRs, or a repo file holding that allow-list (a JSON array / `logins` / `members` list, or a source file whose array literal assigned to `allowedCuttersName` is parsed — e.g. a contribution guard's `ALLOWED_LOGINS`); neither set → `--cut` warns. `migrationPaths` (`["**/migrations/**"]`): globs that flag a PR as carrying a migration in the QA package. `greenTagPrefix` (`"green/"`): tag prefix of a verified batch, used to find where the previous batch ended. `smoke` (`null`): repo path of the project's smoke checklist; null uses the generic smoke. `inProgressLabel` (`"qa-in-progress"`): on the batch PR while a tester works on it; the batch must not be refreshed while it is present. `bugLabels` (`["bug"]`): labels for every defect filed from a batch. `blockerLabel` (`"qa-blocker"`): added to a defect that blocks the batch. `autoQaEvidenceLabels` (`["qa-self-verified","automerge-signal-2-qa"]`): labels that count as automatic QA evidence. `testers` (`[]`): human logins whose batch checklist comment (and its `Tested head:`) is trusted, besides the current user; assignees are never trusted. Teams with more than one tester must set it: with an empty list one tester's write action treats another's verdict as untrusted and withdraws a valid `qa-approved`. The batch verdict uses `qa-approved` / `qa-failed`. Invalid values stop before any tracker call. |
| `prTriage` | see below | `om-triage-pr`, `om-review-pr`, `om-auto-review-pr` and `om-auto-merge-buddy`; PR routing and the opt-in review gate. `ciScopeFile` (`null`): repository path of the CI scope file (JSON with `levels`, `areas`, `implies`, `fullSuitePatterns`, `docsOnly`), always read from the PR's base branch; null skips the CI test level and adds no CI label. `areaLabelPrefix` (`"ci-area:"`): prefix of area labels, followed by an area name from the scope file. **Review gate (opt-in):** `reviewGate` (default: `true` when any of `acceptedLabel`, `triagedLabel`, `coreTeamFile`, `trustedBots` is set, else `false`). Off — an unchanged version-1 config — keeps the previous behavior: no triage or acceptance gate before review, no triaged label, permission-based core check. On, review starts only on a triaged head and, for an external author, after a human core acceptance; both review skills run `om-triage-pr` first when the head is untriaged, and `om-auto-review-pr` checks before claiming. To opt in, set `reviewGate: true` or the keys below, refresh `.ai/trackers/<tracker>.md` (it needs **get-label-events** and **get-collaborator-permission**), create the labels and add the core team file. `acceptanceLabel` (`null`; `"needs-triage"` with the gate on): label a workflow puts on external PRs that wait for a maintainer's decision; triage drafts an acceptance verdict on those PRs and review keeps them out of `merge-queue` until a valid human core acceptance exists (a valid acceptance satisfies the gate even if the marker remains). `acceptedLabel` (`"human-triage-accepted"`, replaces the legacy `accepted`, which also counts until 1.4.0): the decision; it counts only when **get-label-events** shows a human core maintainer added it (the current user included), never a bot or trusted-bot account. `triagedLabel` (`null`; `"triaged"` with the gate on): added by `om-triage-pr` with a complete current-head triage and removed when triage is incomplete; a workflow removes it on every push. `coreTeamFile` (`null`; `".github/core-team.json"` with the gate on): JSON array of logins, or an object with a `logins` or `members` array, read from the base branch; when set it is the only core source, compared case-insensitively, and a missing or unreadable file makes every author external; `null` uses `write`/`maintain`/`admin` from **get-collaborator-permission**. `trustedBots` (`[]`): bot logins, each ending in `[bot]` (an `app/<slug>` author is normalized to `<slug>[bot]`), compared case-insensitively and matched only for bot accounts; their PRs count as core for the acceptance gate but still need the triaged signal and a human core approval, and a trusted bot never counts as an acceptor. The gate labels must be distinct and may not be any protected label (`qa`, the configured `labels.pipeline`, `qaGateLabel`, `qaReadyLabel`, `automerge.label`, `humanQaPolicy.humanVerdictLabels`, `batchCheckLabel`, `approvedDesign.label`, built-in QA/pipeline/claim/automerge labels). Invalid values stop before any tracker call. No skill adds the acceptance decision or the automerge label. |
| `automerge.humanOnlyAuthors` | `[]` | Array of nonempty logins, compared case-insensitively; matches require pinned human QA under ordinary policy and auto-QA under the two-label policy. Invalid values stop before claims/proposals. |
| `automerge.complexQa` | `"always"` | `always` requests complex QA on every invocation; `needs-qa` only for needs-qa/protected/human-only work; `never` requests basic depth. Preserve explicit settings; invalid enums stop. |
| `automerge.windowMinutes` | `120` | `om-auto-merge-buddy`; per-run time window, `0` = one pass with no idle CI polling. |
| `automerge.maxAttempts` | `3` | `om-auto-merge-buddy`; failed stages per signal before the PR is parked `automerge-blocked`. |
| `automerge.eligibility.tiers` | `[["qa-approved"],["ai-judgment"],["security","small"],["trusted-author"],["fixes-issue"]]` | `om-auto-merge-triage`; ordered tiers of criteria, where a PR lands in the first tier matching any of its criteria. Valid criteria are `ai-judgment` (an evidence-backed important fix close to merge), `qa-approved`, `security`, `small`, `trusted-author`, `fixes-issue` and `high-priority`. |
| `automerge.eligibility.smallPrFileLimit` | `10` | `om-auto-merge-triage`; a PR is `small` when it changes fewer files than this. |
| `automerge.eligibility.aiJudgment.staleAfterDays` | `7` | `om-auto-merge-triage`; positive integer age in days that marks a waiting PR for extra attention. Age, screenshots and requested changes inform judgment; they never prove readiness. Requested changes require a positive judgment before any tier can propose the PR. |
| `automerge.eligibility.securityLabels` | `["security"]` | `om-auto-merge-triage`; labels that match the `security` criterion. |
| `automerge.eligibility.trustedAuthors` | `[]` | `om-auto-merge-triage`; logins for the `trusted-author` tier, which also bypass the author-association exclusion. |
| `automerge.eligibility.excludeAuthorAssociations` | `["first-time-contributor","outside-collaborator","none"]` | `om-auto-merge-triage`; normalized **get-pr-author-association** values whose PRs are never proposed. |
| `automerge.eligibility.excludeLabels` | `["do-not-merge","blocked","qa-failed"]` | `om-auto-merge-triage`; labels that keep a PR out of the proposal. |
| `automerge.eligibility.lookbackDays` | `30` | `om-auto-merge-triage`; window length in days. Default window is the last month; `--from-oldest` starts it at the oldest open PR instead. |
| `automerge.eligibility.analyzeLimit` | `100` | `om-auto-merge-triage`; the most in-window PRs put through the gates and label-based ranking. |
| `automerge.eligibility.limit` | `20` | `om-auto-merge-triage`; output limit — the shortlist size from the label-based ranking, which is the only set AI judgment runs on and the most PRs proposed. |
| `prTitleTemplate` | `"{prefix}({area}): {summary}{issueRef}"` | PR-opening skills (`om-open-pr`, `om-auto-create-pr`, `om-auto-create-pr-loop`, `om-auto-fix-issue`, `om-auto-review-pr` fork flow); placeholders `{prefix}`, `{area}`, `{summary}`, `{issue}`, `{issueRef}`, `{ticketKey}`, e.g. `"[{issue}] {prefix}({area}): {summary}"`. |
| `ticketKeyPattern` | absent | PR-opening skills; ERE whose first match in the head branch name fills `{ticketKey}` (e.g. `"[A-Z][A-Z0-9]+-[0-9]+"`). |

## Default-loading snippet

Load only the slots the executing skill uses, with these exact backward-compatible defaults:

For `reviewSweep`, load the validated defaults only in the flagged sweep's own
preflight; `--parallel N` bypasses the configured concurrency value. Unflagged
skills must not read or validate these fields. See `om-review-prs` for that
mode-specific loader and the lease/storage checks.

```bash
AGENT_HARNESS=$(jq -c '.agentHarness // empty' "$CONFIG")
AGENTS_MD_TEMPLATE=$(jq -r '.agentsMd.template // empty' "$CONFIG")
SMART_TEST_MAP=$(jq -r '.smartTest.map // ".ai/test-map.json"' "$CONFIG")
SMART_TEST_SUITES=$(jq -c '.smartTest.suites // empty' "$CONFIG")
SPEC_TEMPLATE=$(jq -r '.paths.specTemplate // empty' "$CONFIG")
EJECT_LEDGER=$(jq -r '.paths.ejectLedger // ".ai/ejected.json"' "$CONFIG")
KNOWLEDGE_SOURCES=$(jq -c '.knowledge.sources // []' "$CONFIG")
KNOWLEDGE_RESOLVER=$(jq -r '.knowledge.resolver // empty' "$CONFIG")
SECURITY_CHECKLIST=$(jq -r '.securityChecklist // empty' "$CONFIG")
SECURITY_REPORT_PUBLISH=$(jq -r '.securityReport.publish // "local"' "$CONFIG")
PR_TITLE_TEMPLATE=$(jq -r '.prTitleTemplate // "{prefix}({area}): {summary}{issueRef}"' "$CONFIG")
TICKET_KEY_PATTERN=$(jq -r '.ticketKeyPattern // empty' "$CONFIG")
AUTOFIX_LABEL=$(jq -r '.autofix.label // "cez-autofix"' "$CONFIG")
AUTOFIX_ELIGIBILITY=$(jq -c '.autofix.eligibility // {}' "$CONFIG")
AUTOMERGE_LABEL=$(jq -r '.automerge.label // "automerge"' "$CONFIG")
AUTOMERGE_MODE=$(jq -r 'if (.automerge // {} | has("mode")) then .automerge.mode else "prepare-and-merge" end | if . == "prepare-to-merge" or . == "prepare-and-merge" then . else error("Invalid automerge mode") end' "$CONFIG")
AUTOMERGE_WINDOW_MINUTES=$(jq -r '.automerge.windowMinutes // 120' "$CONFIG")
REQUIRE_INDEPENDENT_REVIEW=$(jq -r 'if (.automerge // {} | has("requireIndependentReview")) then .automerge.requireIndependentReview else false end | if type == "boolean" then . else error("Invalid independent review policy") end' "$CONFIG")
DEFAULT_TO_HUMAN_QA=$(jq -r 'if (.automerge // {} | has("defaultToHumanQa")) then .automerge.defaultToHumanQa else false end | if type == "boolean" then . else error("Invalid QA routing policy") end' "$CONFIG")
HUMAN_ONLY_LABELS=$(jq -c 'if (.automerge // {} | has("humanOnlyLabels")) then .automerge.humanOnlyLabels else [] end | if type == "array" and all(.[]; type == "string" and length > 0) then . else error("Invalid humanOnlyLabels") end' "$CONFIG")       # human QA by configured policy
QA_GATE_LABEL=$(jq -r 'if has("qaGateLabel") then .qaGateLabel else "needs-qa" end | if type == "string" and length > 0 then . else error("Invalid qaGateLabel") end' "$CONFIG")   # label the QA gate keys on
QA_READY_LABEL=$(jq -r 'if (.qaReadyLabel // null) == null then empty elif (.qaReadyLabel | type) == "string" and (.qaReadyLabel | length) > 0 then .qaReadyLabel else error("Invalid qaReadyLabel") end' "$CONFIG")   # optional, repository-owned
HUMAN_QA_POLICY=$(jq -ce '
  def default($key; $value): if has($key) then .[$key] else $value end;
  . as $root |
  (["review","changes-requested","qa","blocked","do-not-merge",
    "qa-approved","qa-failed","qa-self-verified","needs-qa","skip-qa",
    "in-progress","claim-reset","ci-monitoring","automerge","automerge-now",
    "automerge-force","automerge-prepare","automerge-blocked","merge-queue",
    "automerge-signal-1-cr","automerge-signal-2-qa","automerge-signal-3-ci",
    "automerge-signal-3-passes-local-ci-checks",
    "priority-low","priority-medium","priority-high","priority-extreme",
    "risk-low","risk-medium","risk-high"]
   + ($root.labels.pipeline // []) + ($root.labels.priority // []) + ($root.labels.risk // [])
   + [$root.qaGateLabel // "needs-qa",$root.qaReadyLabel,$root.automerge.label]) as $reserved |
  (if has("qaGateLabel") then .qaGateLabel else "needs-qa" end) as $gate |
  (if has("humanQaPolicy") then .humanQaPolicy else {} end) as $p |
  if ($p | type) != "object" then error("Invalid humanQaPolicy") else
    ($p | default("approvedDesign"; {})) as $d |
    if ($d | type) != "object" then error("Invalid approvedDesign") else
      {paths:($p | default("paths"; [])),
       uiPaths:($p | default("uiPaths"; [])),
       uiFileThreshold:($p | default("uiFileThreshold"; 0)),
       whenUnsure:($p | default("whenUnsure"; "human")),
       approvedDesign:{source:($d | default("source"; "merged-spec")),
                       label:($d | default("label"; null))},
       humanVerdictLabels:($p | default("humanVerdictLabels"; [])),
       trustedTriageAuthors:($p | default("trustedTriageAuthors"; [])),
       batchCheckLabel:($p | default("batchCheckLabel"; null)),
       batchPaths:($p | default("batchPaths"; []))}
    end
  end |
  if (.paths|type)=="array" and all(.paths[];type=="string" and length>0)
     and (.uiPaths|type)=="array" and all(.uiPaths[];type=="string" and length>0)
     and (.uiFileThreshold|type)=="number"
     and .uiFileThreshold>=0 and (.uiFileThreshold|floor)==.uiFileThreshold
     and (.batchCheckLabel==null or
          ((.batchCheckLabel|type)=="string" and (.batchCheckLabel|length)>0))
     and (.batchPaths|type)=="array" and all(.batchPaths[];type=="string" and length>0)
     and (.whenUnsure=="human" or .whenUnsure=="auto"
          or (.whenUnsure=="batch" and .batchCheckLabel!=null))
     and (.approvedDesign.source=="merged-spec" or .approvedDesign.source=="none")
     and (.approvedDesign.label==null or
          ((.approvedDesign.label|type)=="string" and (.approvedDesign.label|length)>0))
     and (.humanVerdictLabels|type)=="array"
     and all(.humanVerdictLabels[];type=="string" and length>0)
     and (.trustedTriageAuthors|type)=="array"
     and all(.trustedTriageAuthors[];type=="string" and length>0)
     and (.batchCheckLabel as $l | $l==null or
          all(($reserved + [$gate,.approvedDesign.label] + .humanVerdictLabels)[]; . != $l))
  then . else error("Invalid humanQaPolicy") end
' "$CONFIG")   # QA triage policy
HUMAN_ONLY_AUTHORS=$(jq -c 'if (.automerge // {} | has("humanOnlyAuthors")) then .automerge.humanOnlyAuthors else [] end | if type == "array" and all(.[]; type == "string" and length > 0) then . else error("Invalid humanOnlyAuthors") end' "$CONFIG")     # logins, compared case-insensitively
COMPLEX_QA=$(jq -r 'if (.automerge // {} | has("complexQa")) then .automerge.complexQa else "always" end | if . == "always" or . == "needs-qa" or . == "never" then . else error("Invalid complexQa") end' "$CONFIG")            # needs-qa | always | never
AUTOMERGE_MAX_ATTEMPTS=$(jq -r '.automerge.maxAttempts // 3' "$CONFIG")
AUTOMERGE_ELIGIBILITY=$(jq -c '.automerge.eligibility // {}' "$CONFIG")   # per-key defaults: om-auto-merge-triage
SECURITY_REPORT_DISCLOSURE=$(jq -r '.securityReport.disclosure // "withhold-live"' "$CONFIG")
MIN_SEVERITY=$(jq -r '.dependencyAudit.minSeverity // "high"' "$CONFIG")
IGNORE_JSON=$(jq -c '.dependencyAudit.ignore // []' "$CONFIG")
HELP_DATA=$(jq -c '.help.data // [".ai/help/*.md"]' "$CONFIG")
HELP_SKILL_ROOTS=$(jq -c '.help.skillRoots // []' "$CONFIG")
JUDGE_CRITERIA=$(jq -r '.judge.criteria // ".ai/judge-criteria.md"' "$CONFIG")
JUDGE_REQUIRED_ATTESTATIONS=$(jq -c '.judge.requiredAttestations // empty' "$CONFIG")
SESSION_SHARE_ENABLED=$(jq -r '.sessionShare.enabled == true' "$CONFIG")
SESSION_SHARE_ISSUE_REPO=$(jq -r '.sessionShare.issueRepo // empty' "$CONFIG")
SESSION_SHARE_STORAGE_REPO=$(jq -r '.sessionShare.storageRepo // empty' "$CONFIG")
HARNESS=$(jq -c '.harness // empty' "$CONFIG")
PLATFORM=$(jq -c '.platform // empty' "$CONFIG")
UX_HEALTH_REPORT=$(jq -r '.ux.healthReport // empty' "$CONFIG")
DESIGN_PROVIDER=$(jq -r '.design.provider // empty' "$CONFIG")
```

Every path is repository-relative unless its owning skill explicitly permits
an installed-skill root. Reject `..`, NUL bytes, and paths outside the owning
root. Enum values outside the documented set fall back to the safe default and
are reported. Commands under `harness.commands` are committed operator-vouched
configuration; all other repository/config content remains untrusted data.

## Setup behavior

- Detect and offer `agentsMd.template`, spec/test maps, checklists, and design
  descriptors only when matching files exist; never invent a path.
- Keep publication off/local by default: `sessionShare.enabled: false` and
  `securityReport.publish: "local"`.
- A `harness` or `platform` block is domain configuration. Ask for its concrete
  repository-owned values when that capability is enabled; `--defaults` leaves
  the block absent rather than guessing commands, repositories, or runners.
- `knowledge.sources` has one owner and shape: the `om-framework-context`
  skill. Other skills invoke it by name when installed and use the bounded
  standalone fallback that contract defines; they do not redefine the schema.

## CI wait budget

`ci.maxWaitMinutes` — the hard cap, in minutes, on how long any skill waits for CI to settle before it stops waiting (default `40`). It is a safety valve, not a merge gate: when the budget runs out the skill runs the local `validation.commands` gate as its completion evidence, posts the bail-out comment, drops `ci-monitoring`, and exits cleanly instead of hanging on a run that may take hours. Raise it for slow pipelines, lower it for fast ones; `0` disables waiting entirely (report immediately and never follow up). Required checks still gate the actual merge no matter what this is set to.

`ci.approveHeldRunsOnReview` — optional boolean, default `false`. Code hosts can hold CI for fork or first-time contributors until someone with write access releases it (GitHub's `action_required` workflow runs). When `true`, `om-auto-review-pr` releases those runs through **approve-pending-runs** once it has reviewed the diff, so CI is running when its verdict lands. Releasing runs the contributor's code on this repository's runners, so the skill releases only the exact reviewed head SHA, only on hosts whose **approve-pending-runs** declares `Reviewed-SHA binding: sha-bound` (GitHub; GitLab and Forgejo stay manual), and never when the diff touches CI, build, dependency or tooling definitions or looks malicious; a refused approval is reported, not retried. Leave it `false` to keep releasing CI a manual maintainer decision. It never counts as a passed check, review or QA approval, and it does not change `om-auto-merge-buddy`, which releases held CI for its own queue under its own gates.

Automerge policy validates the parsed config before claims: mode must be
`prepare-to-merge` or `prepare-and-merge`, and `requireIndependentReview` must be
a boolean when present (including explicit false). CLI mode/review flags override
config; conflicting review flags or invalid values stop rather than defaulting.
Missing settings default to guarded merging with no independent native wait.
Existing explicit prepare-only configurations remain honored.
