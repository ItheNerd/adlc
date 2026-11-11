<img src="assets/icon.svg" width="64" height="64" alt="">

# ADLC

ADLC runs a development session through explicit gates. Git stores tickets,
session history and proof; agents supply stage output and humans approve intent.

M1 supports one clone: `ticket`, `start`, `next`, `advance`, `regress`, `proof`,
`wait`, `approve`, `status`. The implemented loop ends at entry to verify.
Independent review, merge, hooks, environment provisioning and remote handoff
arrive in later milestones.

## Quickstart (PowerShell 7, Node 24.11+ or 26, Git 2.40+)

Build and install from this ADLC checkout:

```powershell
$adlcSource = (Get-Location).Path
npm ci --ignore-scripts
npm run pack
npm install -g .\dist\adlc-loop-0.0.0.tgz --offline --ignore-scripts
adlc --version
```

Create a fresh demo repository and local origin. Its check uses Node directly;
no package.json or dependency install is needed in the demo worktree.
For an existing project, configure real checks and commit and push adlc.yaml
to its default branch before starting. Gates read that origin copy.

```powershell
$demoRoot = Join-Path $env:TEMP ('adlc-demo-' + [guid]::NewGuid())
New-Item -ItemType Directory $demoRoot | Out-Null
git init --bare --initial-branch=main "$demoRoot/origin.git"
git init --initial-branch=main "$demoRoot/clone"
Set-Location "$demoRoot/clone"
git config user.name 'ADLC Demo'
git config user.email 'demo@example.invalid'
git remote add origin "$demoRoot/origin.git"
$config = Get-Content "$adlcSource/adlc.yaml" -Raw
$verify = @'
verify:
  checks:
    unit: { run: [node, --input-type=module, -e, "import assert from 'node:assert/strict'; import * as app from './src/greeting.mjs'; assert.equal(app.greeting, 'hello');"] }
  profiles: { code: [unit] }
  rules: []
  fallback: code
'@
[regex]::Replace($config, '(?ms)^verify:\r?\n.*?(?=^land:)', $verify + "`n") | Set-Content -Encoding utf8 adlc.yaml
git add adlc.yaml
git commit -m 'Configure greeting check'
git push -u origin main
adlc ticket new "Print a greeting" --size xs --body "Add a greeting export."
adlc start t-1
Set-Location "$demoRoot/clone.wt/t-1"
adlc next t-1 --card
```

Open one agent chat in the printed worktree. Install dependencies there only
if your project's checks need them (for ADLC itself, npm ci --ignore-scripts).
Read skills/adlc/SKILL.md in the installed package, or give the agent its card.
The builtin slot uses the card itself; M1 installs no agent host.

Keep input files outside the worktree so proof stays clean. Submit the Brief:

```powershell
$inputPath = Join-Path $demoRoot 'adlc-input.yaml'
@'
brief: |
  Problem: No greeting export
  Outcome: Consumers can import a greeting
  Non-goals: Networking
  AC1: `src/greeting.mjs` exports the value `hello`
  Size: xs
  Disposition: proceed
'@ | Set-Content -Encoding utf8 $inputPath
adlc advance t-1 --input $inputPath
# Exit 4: stop the agent. A human shell (ADLC_AGENT absent or not 1) runs:
adlc approve t-1
```

Gather from the committed config, then record the factual decision:

```powershell
@'
evidence: |
  E1 | Project config is committed | adlc.yaml:1 | verified
'@ | Set-Content -Encoding utf8 $inputPath
adlc advance t-1 --input $inputPath
@'
decisions: |
  D1 (fact) Q: Export location? A: Source module. by: agent cite: E1
'@ | Set-Content -Encoding utf8 $inputPath
adlc advance t-1 --input $inputPath
```

Commit a task per AC with its configured check, then approve its scope:

```powershell
New-Item -ItemType Directory -Force openspec/changes/t-1 | Out-Null
$tasks = 'openspec/changes/t-1/tasks.md'
'- [ ] T1 Export greeting and check its value [AC1] (check: unit)' | Set-Content -Encoding utf8 $tasks
git add openspec/changes/t-1/tasks.md
git commit -m "Plan greeting"
'scope: ["src/**"]' | Set-Content -Encoding utf8 $inputPath
adlc advance t-1 --input $inputPath
New-Item -ItemType Directory -Force src | Out-Null
"export const greeting = 'hello';" | Set-Content -Encoding utf8 src/greeting.mjs
node --input-type=module -e "import assert from 'node:assert/strict'; import * as app from './src/greeting.mjs'; assert.equal(app.greeting, 'hello');"
(Get-Content $tasks) -replace '^- \[ \]', '- [x]' | Set-Content -Encoding utf8 $tasks
git add src openspec/changes/t-1/tasks.md
# In a project with tests, also add its test paths.
git commit -m "Implement greeting"
git push origin HEAD
adlc proof t-1 unit
adlc advance t-1
adlc status t-1
```

Build refuses unfinished/rewritten tasks, stale checks, out-of-scope paths,
oversized changes, empty change diffs, dirty trees and unpublished work.
Small tasks need no independent plan review; m/l stop at the plan gate until
M3 provides that mandatory cold read.

For questions, batch `adlc wait t-1 --reason reserved -q "…"`; a human replies
with `adlc approve t-1 -m "…"`. Corrections use
`adlc regress t-1 plan --kind material --reason "…"`, or narrow repairs target
build. Material office-hours regression clears Brief approval.

Every refusal prints a next command. `--json` emits one envelope with `ok`,
`code`, `data`, `next`, `problems`; check output goes to stderr. Exit 4 waits
for a human, 5 preserves a conflict, 7 reports an unavailable dependency and 8
denies an agent's human-only operation. Dirty or HEAD-moving checks are
diagnostic and never produce gate proof rows.

See [CONTRIBUTING.md](CONTRIBUTING.md) for checks and
[DESIGN.md](docs/design/DESIGN.md) for the full protocol.

Created in [T3 Code](https://t3.codes).
