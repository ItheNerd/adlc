<img src="assets/icon.svg" width="64" height="64" alt="">

# ADLC

ADLC runs a development session through explicit gates. Git stores tickets,
session history and proof; agents supply stage output and humans approve intent.

M1 supports one clone: `ticket`, `start`, `next`, `advance`, `regress`, `proof`,
`wait`, `approve`, `status`. The implemented loop ends at entry to verify.
Independent review, merge, hooks, environment provisioning and remote handoff
arrive in later milestones.

## Quickstart (PowerShell 7, Node 24.11+ or 26, Git 2.40+)

Build and install the local package:

```powershell
npm ci --ignore-scripts
npm run pack
npm install -g .\adlc-loop-0.0.0.tgz --offline --ignore-scripts
adlc --version
```

Use a repository with a reachable `origin` and a default branch. Copy this
repo's `adlc.yaml` to its root, pin `requires` to `adlc --version`, and configure
real check argv under `verify.checks`. Commit and push that config to the
default branch first: every gate reads the origin default branch's copy.
For this repo, the supplied checks run `npm run check` and `npm test`.
Set `git config adlc.machine laptop` if using its configured machine label.

```powershell
adlc ticket new "Print a greeting" --size xs --body "Add a greeting export."
adlc start t-1
# Follow the printed cd command. Open one agent chat in that worktree.
npm ci --ignore-scripts # Install this repo's checks in the new worktree.
adlc next t-1 --card
```

Read `skills/adlc/SKILL.md` in the installed package, or give the agent the
printed card. Configure a third-party method through `slots`; `builtin` uses
the card itself. No agent host or skill is installed by M1.

Submit stage input as YAML or JSON. Keep input files outside the worktree so
they do not make the proof tree dirty. These commands assume the session
worktree and a ticket whose implementation belongs in `src/**` and `test/**`:

```powershell
$inputPath = Join-Path $env:TEMP 'adlc-input.yaml'
@'
brief: |
  Problem: No greeting export
  Outcome: Consumers can import a greeting
  Non-goals: Networking
  AC1: `src/greeting.ts` exports the value `hello`
  Size: xs
  Disposition: proceed
'@ | Set-Content -Encoding utf8 $inputPath
adlc advance t-1 --input $inputPath
# Exit 4: stop the agent. A human shell (ADLC_AGENT absent or not 1) runs:
adlc approve t-1
```

Gather evidence from committed source. Replace `src/cli.ts:1` with a real
path and line at HEAD in your project:

```powershell
@'
evidence: |
  E1 | CLI entry exists | src/cli.ts:1 | verified
'@ | Set-Content -Encoding utf8 $inputPath
adlc advance t-1 --input $inputPath
@'
decisions: |
  D1 (fact) Q: Export location? A: Source module. by: agent cite: E1
'@ | Set-Content -Encoding utf8 $inputPath
adlc advance t-1 --input $inputPath
```

Commit `openspec/changes/t-1/tasks.md` with a task for every AC and a configured
check for every task. This repo configures `unit`:

```markdown
- [ ] T1 Export greeting and test its value [AC1] (check: unit)
```

```powershell
git add openspec/changes/t-1/tasks.md
git commit -m "Plan greeting"
'scope: ["src/**", "test/**"]' | Set-Content -Encoding utf8 $inputPath
adlc advance t-1 --input $inputPath
# Implement and test. Flip only [ ] to [x] in the approved tasks.
git add src test openspec/changes/t-1/tasks.md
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
