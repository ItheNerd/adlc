<img src="assets/icon.svg" width="64" height="64" alt="">

# ADLC

`adlc` runs each ticket through a fixed, gated lifecycle. Code runs the sequence, skills judge,
git holds the state, CI on the pull request is the final witness.

```
office-hours → gather → grill → plan → build → verify → land
```

- A **session** is one ticket on its own branch `adlc/<key>` and worktree. Many run at once.
- A **gate** is a CLI check, an independent review or a human stop. Every refusal prints the exact
  next command; `adlc next` always says what to do.
- **State** is markdown on the session branch, written only by the CLI. No server, no database.
- **One config**, `adlc.yaml`, read from the default branch: skills, roles, checks, guides, policy.

Contents: [Quickstart](#quickstart) · [Adoption order](#adoption-order) ·
[adlc.yaml](#adlcyaml-by-section) · [Skills](#swap-a-skill) · [Guides](#add-a-guide) ·
[Tracker adapter](#add-a-tracker-adapter) · [Commands](#commands-and-exit-codes) ·
[Recipes](#recipes) · [Known limits](#known-limits-and-unverified-platforms)

## Quickstart

Needs Node 24.11+ or 26, Git 2.40+ with an identity (`git config user.name` and `user.email`), and
`bash` on PATH (Git Bash on Windows; the hooks run in it).
GitHub pull requests also need the GitHub CLI `gh`, signed in; non-hosted origins use the human signed-merge boundary described below. The default roles
name Claude models (`haiku`, `sonnet`, `opus` in `adlc.yaml`); change them to what you can use.
Each CLI step takes about 2–4 s. Commands below are for a POSIX shell: on Windows run them in Git
Bash, not PowerShell (the heredocs are POSIX).

### 1. Install

```sh
npm i -g adlc-loop
adlc --version
```

Before the first npm release, install from a checkout of this repository instead:
`npm ci --ignore-scripts && npm run pack && npm i -g ./dist/adlc-loop-0.0.0.tgz`.
The generated Claude hooks call `adlc` from PATH, and `adlc doctor` checks that it resolves; the git
pre-commit fallback runs the node and CLI that installed it.

### 2. Set up a repository

In a clone with an `origin` remote and at least one pushed commit:

```sh
adlc init --yes
```

Signed approvals are the default (R70.1). Set up human signing before publishing or running the first ticket.
Every write command checks the published signer policy. `start` (including `ticket new --start`)
and local `doctor` also require a usable, passphrase-protected private key; they refuse missing,
invalid or unencrypted keys with the signing setup NEXT. Ticket editing and agent evidence writes
do not require the private key. `approve` and a non-hosted human `land` need it when signing.
Use a passphrase and keep this private key and the signing
profile outside agent access; never load it with `ssh-add`. Git 2.40+ and OpenSSH with SSH signing
are required (Git for Windows includes them). Run interactively in Git Bash, including on Windows. Enter and confirm a nonempty passphrase at the prompts; never create an unencrypted approval key or pass `-N ""`. Keep the passphrase secret from agents too:

```sh
mkdir -p ~/.ssh
ssh-keygen -t ed25519 -f ~/.ssh/adlc_approve
# Enter passphrase (empty for no passphrase): [enter a secret, never leave empty]
# Enter same passphrase again: [repeat it]
printf '%s namespaces="git" %s\n' 'you@example.com' "$(cat ~/.ssh/adlc_approve.pub)" >> .adlc/allowed_signers
```

`init` never generates keys. `doctor` refuses missing or unencrypted configured private keys; agent-only machines use `doctor --ci`, which verifies signatures without the private key. `init` drafts `human: {key: ~/.ssh/adlc_approve, gates: [merge]}` and a stable `approval_repository`
from origin. Keep `.adlc/allowed_signers` in `protect.paths`; add one public-key line per human in a
human-controlled base PR. Each teammate creates the same private-key filename in their own profile.
Existing configs replace the old `human: [merge]` array with this object; legacy arrays are rejected.
Approval answers use `-m "Answer"` or `--input answers.txt`; terminal stdin is reserved for typed `yes`.
PowerShell can run `ssh-keygen -t ed25519 -f "$HOME/.ssh/adlc_approve"`; append the public key as
`you@example.com namespaces="git" ssh-ed25519 AAAA...` using an editor. Paths with spaces work.
Publish the generated configuration:

```sh
git add -A && git commit -m "Configure ADLC" && git push -u origin HEAD && adlc doctor --fix
```

`approve` displays the full head/tree, Brief and diff stat, asks for typed `yes` in your terminal,
then signs and pushes an approval tag with the SSH agent socket removed. Piped input is refused.
`doctor --fix` records a clone-local base trust anchor in `adlc.trustAnchor` Git config. It never
replaces an existing anchor; doctor, land and CI refuse rewritten ancestry. Bootstrap new clones
from a base the owner trusts. For fresh CI, set the owner-managed repository variable
`ADLC_TRUST_ANCHOR` to `git config --local --get adlc.trustAnchor` from that trusted clone; the
shipped witness template installs it locally. Neither branches nor approval tags carry this anchor.
After the merge tag is pushed, rerun the existing base witness with `gh run rerun RUN_ID`, wait for
green checks, and run `adlc land t-1`. Any later tree change needs a new signature. Require the base
witness workflow with an empty bypass list and strict up-to-date checks; disable rebase and merge
queues. In GitHub Settings > Rules > Rulesets, create an active branch ruleset targeting the default
branch: require a pull request, require the base `adlc` job and project checks, require branches up to
date, block force pushes/deletions, and leave the bypass list empty (including administrators).
Signed mode also requires a workflow rule for this repository's `refs/heads/<base>` and
`.github/workflows/adlc.yml`, with an empty bypass list. Classic protection may supply PR-only updates
instead: require PR reviews, enforce for administrators, and give no users, teams or apps bypass
allowances; signed mode still requires the workflow ruleset. Run `adlc doctor`: absent protection is
a failure; unreadable protection is `unknown` with the API reason. Configure these rules immediately
after the initial policy/signers bootstrap; later base transitions must have signed merge tags.
Keep historical approval tags. A direct write is refused by land/base CI even behind a later signed
merge; the refusal names the last verified point for owner recovery. Protected policy repairs need
a signed tree even in unsigned mode. Labels and trailers grant no authority. A team explicitly choosing
`human: {unsigned: true, gates: [merge]}` gets TTY confirmation for ordinary product merges: an accident guard,
with no cryptographic approval guarantee. Every command using that policy prints a one-line warning on stderr,
including JSON commands; omitting the line keeps signed mode. Reviewer independence is advisory on both hosts.

The first `init` drafts `adlc.yaml` (checks from the `lint`, `test`, `typecheck`, `build` and `e2e`
scripts in `package.json`, a `secrets` check if `gitleaks` is installed, guides for design skills
installed in this repository's `.claude/skills` or `.agents/skills`), the skill, the agent files,
hooks, the `AGENTS.md` block, a git pre-commit fallback and the two CI workflows (base witness and configured checks), and prints what it
wrote (`wrote:`, `guides:`, `pre-commit:`). The second line is the NEXT it prints: gates read the config from the default
branch, so it must be published. Then `doctor --fix` creates the tickets branch from the published config and runs the readiness audit. Each row
has an area, a state (`ok`, `warning`, `gap`, `unknown`), an effort estimate (`minutes`, `hours`, `days`) and its fix; the table at the end gives
each area's worst state and whether `adlc doctor --fix` repairs it (`auto`) or you do (`manual`).

A new worktree has no dependencies. Name your install command as the create hook, for example
`env: { hooks: { create: [npm, ci] } }`; `adlc env up <key>` runs it, and doctor warns when a lockfile
exists but the hook is empty. `init` also adds `.adlc/` (CLI-written session files) to `.prettierignore`;
if your formatter has its own ignore file, list `.adlc/` there.

For a non-hosted markdown repository, local `doctor` exits 0 after setup and names the warning
`enforcement is local only`. `doctor --ci` still verifies signed history and every gate strictly.
Human `land` reruns the selected configured checks on the integrated tree before signing it.
Hosted repositories still require readable host protection and the required base witness
([adoption step 3](#adoption-order)); missing protection fails, and unreadable protection is unknown.

### 3. Run a ticket

```sh
adlc ticket new "Say hello" --size xs --files "src/**" --files "test/**" --body - <<'EOF'
## Problem
The greeting says hi.

## Outcome
The greeting says hello.

## Out of scope
Localisation.

## Verification
- unit: `test/greeting.test.mjs` asserts the greeting is `hello`
EOF
adlc start t-1
```

`start` claims the ticket, creates the worktree `../<repo>.wt/t-1` and prints the `cd` to it.
Open one agent chat there (Claude Code: `claude`) and say: **"Use the adlc skill on t-1."** The
agent follows `adlc next`; you are needed at the human stops, which exit 4:

| Stop                     | You run                                                 |
| ------------------------ | ------------------------------------------------------- |
| Brief approval (always)  | `adlc approve t-1`, or `adlc approve t-1 --no -m "why"` |
| A question (`adlc wait`) | `adlc approve t-1 -m "answer"`                          |
| `needs-review` (triage)  | `adlc ticket edit t-1 --label=` (keeps no other label)  |
| Merge (default policy)   | `adlc approve t-1` once CI is green on the pull request |

`adlc status --human` lists everything waiting on you. `adlc status` and `next` read cached refs without fetching or publishing. `adlc status --sync` refreshes explicitly; Structured JSON data includes `sync_age_ms`, and older snapshots get one short age line. Writes sync first. `adlc ticket list` and `adlc ticket show t-1` are read aliases.

<details>
<summary>The same ticket by hand, gate by gate (no agent)</summary>

The demo repository this assumes: `package.json` with `{ "scripts": { "test": "node --test" } }`,
`src/greeting.mjs` exporting `greeting = "hi"`, and a test importing it. With Claude Code
installed, its reviewer role is advisory; the detached human signatures supply approval authority.

```sh
cd ../app.wt/t-1                       # the worktree `adlc start t-1` printed
adlc next --card                       # the stage card: what to produce and how to submit it

adlc advance t-1 --input - <<'EOF'
brief: |
  Problem: The greeting says hi
  Outcome: The greeting says hello
  Non-goals: Localisation
  AC1: [V1] `test/greeting.test.mjs` asserts the greeting is `hello`
  Size: xs
  Disposition: proceed
EOF
adlc approve t-1                       # exit 4 above: the Brief waits for a human

adlc advance t-1 --input - <<'EOF'
evidence: |
  E1 | The greeting is exported here | src/greeting.mjs:1 | verified
EOF
adlc advance t-1 --input - <<'EOF'
decisions: |
  D1 (fact) Q: Where does the greeting live? A: src/greeting.mjs. by: agent cite: E1
EOF

mkdir -p openspec/changes/t-1
echo '- [ ] T1 Change the greeting and its test [AC1] (check: test)' > openspec/changes/t-1/tasks.md
git add -A && git commit -m "Plan t-1" && git push origin HEAD
adlc advance t-1 --input - <<'EOF'
scope: ["src/**", "test/**"]
EOF

echo 'export const greeting = "hello";' > src/greeting.mjs
cat > test/greeting.test.mjs <<'EOF'
import test from 'node:test';
import assert from 'node:assert/strict';
import { greeting } from '../src/greeting.mjs';
test('greeting', () => {
  assert.equal(greeting, 'hello');
});
EOF
# Tick the task:
echo '- [x] T1 Change the greeting and its test [AC1] (check: test)' > openspec/changes/t-1/tasks.md
git add -A && git commit -m "Say hello" && git push origin HEAD
adlc proof t-1                         # runs the configured checks and records the proof
adlc advance t-1                       # build gate: scope, size, tasks, fresh green proof

adlc review t-1 --stage code --input - <<'EOF'
findings: []
ac_confirmed: [{ ac: AC1, cite: "test/greeting.test.mjs:5" }]
EOF
# A clean code review runs the verify gate automatically; follow its NEXT if a gate refuses.
```

</details>

### 4. Land

```sh
adlc land t-1        # merges a moved base, opens the pull request, reads the required checks once
# While CI is pending, run the exact NEXT printed by land; it contains the real PR number.
adlc approve t-1     # human merge (default); land consumes a valid signature once CI is green
cd "$(git rev-parse --path-format=absolute --git-common-dir)/.."
# Run from the primary checkout; on Windows close shells/tools holding the worktree first.
adlc env down t-1 --rm                 # remove the worktree after landing
```

To pick up a repaired default branch before land, `adlc update t-1` merges it into the session
branch and moves the session's base, so the build gate counts only the session's own paths; rerun
`adlc proof t-1` afterwards. `land` refuses unless the default branch requires status checks. Without GitHub (a local or
other-host origin) human `land` confirms, signs and pushes the exact merge tree itself. Use
`land --rm` to remove the clean worktree in the same command. The merge keeps
the old base as its first parent, so subsequent lands and base CI verify its signed history.
The push marks the ticket done; repairs
(`adlc regress`) keep working. With a GitHub origin but `gh` signed out, `land` exits 7 (`gh.failed`):
run `gh auth login`, then its NEXT. An [evidence ticket](#recipes) lands with
no pull request.

## Adoption order

Each step is useful alone; stop wherever the cost stops paying.

| #   | Step                                    | What you get                                                                                                                                   |
| --- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `adlc init --yes`, hand-written tickets | The gated loop, proofs and one worktree per ticket                                                                                             |
| 2   | Hooks and `protect`                     | Agents cannot edit protected paths, the main checkout, session state, or force-push; lint and related tests after each edit (`verify.on_edit`) |
| 3   | CI and branch protection                | Merge both generated workflows, require `adlc`, `checks` and any environment/preview jobs: nothing merges red, and `land` works                |
| 4   | Checks at three levels                  | `verify.checks` for unit, integration and e2e; `profiles` and `rules` pick them by changed path                                                |
| 5   | `verify-ui`                             | `[ui]` acceptance criteria need a screenshot from a driven app (`slots.verify-ui`, `env.hooks`)                                                |
| 6   | Orchestrator                            | `adlc next --card --role orchestrator` dispatches ready tickets; start with `concurrency.max_live_sessions: 2`                                 |
| 7   | Scheduled intake                        | The host's scheduler runs the intake card ([recipes](#recipes))                                                                                |

## `adlc.yaml` by section

Gates and hooks read the copy on `origin/<default branch>`; a pull request that changes it needs
the `adlc-config` label. Unknown keys are refused, except `x-*`. Paths are repository-relative
globs with at least one literal segment. Commands are argv arrays, never shell strings;
`{key}`, `{repo}` and `{base}` are filled in.

| Section               | Sets                                                                                                                                      | Notes                                                                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`, `requires` | Schema major; the exact `adlc` version every command and hook requires                                                                    | A mismatch exits 7 with the install command; upgrade by editing and publishing `requires` before using the new CLI                                                  |
| `tracker`             | `{ kind: markdown, branch: adlc/tickets }` or `{ kind: github, repo: owner/name }`                                                        | Pick once per repository                                                                                                                                            |
| `slots`               | The skill for each judgement step: `intake`, `triage`, `office-hours`, `gather`, `grill`, `plan`, `build`, `debug`, `review`, `verify-ui` | Missing slots default to `builtin`, which uses the stage card as the method                                                                                         |
| `intake.sources`      | Hints printed on the intake card                                                                                                          | Never executed                                                                                                                                                      |
| `plan`                | `tasks`: where the plan slot writes tasks; `validate`: argv that must exit 0 at the plan gate                                             | `[]` for none                                                                                                                                                       |
| `roles`               | `explorer`, `builder`, `reviewer`: `models` (allowlist, first is rung 0), `effort`, `escalate`; reviewer independence is advisory         | Builder and reviewer models must differ                                                                                                                             |
| `human`               | `key`: private signing file, or explicit `unsigned: true`; `gates`: plan/verify/merge                                                     | Brief approval always applies; unsigned mode is an accident guard                                                                                                   |
| `risk`                | Tags `{ paths, human }`                                                                                                                   | Touching a tag adds its human gates; two tickets on one tag never run together                                                                                      |
| `protect`             | `paths` agents may not edit; `main_checkout: true` denies edits outside a session worktree; `commands` denies shell commands              | `commands` entries are substrings or `*` globs, e.g. `'migrate deploy'`; a guard against accidents, not a security boundary                                         |
| `review.axes`         | The axes a new finding must name                                                                                                          | Default `spec, standards, architecture, simplicity, security`                                                                                                       |
| `guides`              | Optional guidance per step ([below](#add-a-guide))                                                                                        | At most 16                                                                                                                                                          |
| `rounds.cap`          | Repair and cold-read rounds before a `stuck` human stop                                                                                   |                                                                                                                                                                     |
| `concurrency`         | `max_live_sessions`; `gate`: argv run once per `start`, non-zero queues                                                                   |                                                                                                                                                                     |
| `env`                 | `root` for worktrees (outside the repository), `include`, `disposable`, `hooks: { create, ready, stop }`                                  | `adlc env up <key>` reserves a port block, runs `create` then `ready`, and records a readiness receipt in `.adlc.env`; a check with `env: ready` needs that receipt |
| `machines`            | Named machines: `labels`, `ssh`, `path`, `agent` argv                                                                                     | For `adlc handoff --to` and `start --spawn`                                                                                                                         |
| `verify`              | `checks` (the only commands `adlc proof` runs), `profiles`, `rules` by path, `fallback`, `on_edit`                                        | A check may need `env: ready` or `machines: [label]`                                                                                                                |
| `land`                | `method`: squash or merge (rebase only in unsigned mode); `ci`: `required` or a list of check names; `archive` argv                       |                                                                                                                                                                     |

The full annotated example is in [DESIGN.md §6](docs/design/DESIGN.md).

## Swap a skill

A slot names the skill that does a stage's judgement. The CLI checks the stage's output, never
the method, so any skill that can produce that output fits.

```sh
npx skills add <owner/repo> --skill tdd      # or the skill's own installer; adlc installs nothing
# adlc.yaml:  slots: { build: tdd }
adlc doctor                                  # the skill must resolve under .claude/skills or .agents/skills
```

Publish the `adlc.yaml` change. From then on the build card says "Invoke the packet slot" and
the packet names `slot: tdd`; each gate records `<skill>@<content hash>`, so `adlc status
--metrics` shows outcomes per skill version. Doctor warns when a skill is missing for one agent
host, sets `disable-model-invocation`, or disagrees with `skills-lock.json`.

## Add a guide

A guide is optional guidance for a step: a skill or a committed file. `adlc next` lists every
guide in one line each and flags with `>` the ones that match this ticket, stage and role;
the agent loads a flagged one with `adlc next <key> --guide <name>`. Nothing is loaded until
asked for, and no gate depends on a guide.

```yaml
guides:
  ui-build:
    skill: impeccable
    summary: Layout, type, colour and states while building user-facing screens
    use: '<sub-command> <target> (new screen: new-work); craft-floor before edits'
    when: { labels: [ui], stages: [build] }
  ui-motion:
    skill: emil-design-eng
    summary: Motion, interaction feedback and finish details for UI components
    use: 'ask: which motion and feedback does <component> need, and why?'
    when: { labels: [ui], stages: [build] }
  api-conventions:
    file: docs/agents/api.md
    summary: API shape, versioning and error envelope for services
    when: { paths: ['src/api/**'], stages: [plan, build, verify] }
```

- `when` keys: `labels`, `paths`, `stages`, `roles`. Every key present must hold; values within a
  key are alternatives. A session counts as `ui` when its ticket has the `ui` label or a
  `GUI check:` line, or its Brief has a `[ui]` criterion.
- `skill`: the agent is told to invoke it with the `use` text. `file`: its text is printed, read
  from the default branch, at most 16 KiB.
- `adlc init` proposes the four UI guides in [templates/guides.yaml](templates/guides.yaml) when
  `impeccable` or `emil-design-eng` is installed in this repository (a skill only in your home
  folder is not a teammate's). It never edits an existing config: copy entries from that file.
- A guide's skill missing on a machine is a doctor `warning` with the install path, never a gap.
- When no guide matches the step, the list is one line (`guides: none match this step …`); the
  full list stays in `--json`.

What an agent sees on a `ui` ticket at build:

```text
guides (> = this step; load: adlc next t-12 --guide <name>):
> ui-build: Layout, type, colour and states while building user-facing screens
> ui-motion: Motion, interaction feedback and finish details for UI components
  api-conventions: API shape, versioning and error envelope for services
NEXT: adlc proof t-12  # build: submit with adlc advance t-12
```

Check a new guide with plain `adlc next <key>` on a UI, a backend and a reviewer ticket
(`--role reviewer`), and with `adlc doctor`.

## Add a tracker adapter

Tickets live behind one interface. Markdown (a branch of files) and GitHub Issues ship; another
tracker is one file and one line, and needs a core pull request.

1. Add `src/tracker/<name>.ts` with a class extending `MarkdownTracker`; override `readTickets`
   (list tickets as the `Ticket` type) and `mutate` (apply a write plan). The shared rules
   (source dedupe, human-only guards, idempotent split) stay inherited. `src/tracker/github.ts`
   is the worked example.
2. Register it in `adapters` in `src/tracker/index.ts`: `<name>: (git, config) => new YourTracker(git, config)`.
3. `tracker.kind: <name>` and `adlc init --tracker <name>` then accept it. Keys stay `t-<n>`.

The contract is the `Tracker` type in `src/tracker/index.ts`: `list`, `invalid`, `get`, `write`,
`split`, `done`, optional `closing`.

## Commands and exit codes

`adlc --help` lists every command with its arguments; `adlc <command> --help` prints that
command's flags, exit codes and an example. Add `--json` for one envelope: `{ ok, code, data, next: { cmd, why }, problems: [{ id, msg, fix }] }`.

| Exit | Meaning                             | Do                                                     |
| ---- | ----------------------------------- | ------------------------------------------------------ |
| 0    | OK                                  | Follow `next`                                          |
| 1    | Internal bug                        | Report it                                              |
| 2    | Invalid input                       | Fix it; `problems[].fix` shows the full expected shape |
| 3    | Gate refused                        | Run `next.cmd`, retry                                  |
| 4    | Waiting for a human                 | Stop; a human runs `adlc approve`                      |
| 5    | Conflict (claim held, remote moved) | Run `next.cmd`; never force                            |
| 7    | Something external is unavailable   | Retry later                                            |
| 8    | Human-only command from an agent    | Leave it to the human                                  |

Human-only: `approve`, `drop`, `take --steal`, `start --allow-overlap`, `env down --force`,
clearing `needs-review` or a blocker. They refuse when `ADLC_AGENT=1`, which the generated
`.claude/settings.json` sets in every agent shell.

## Parity shortcuts and examples

`ticket new ... --start` creates and starts a ready ticket, then submits a Brief copied from its
Problem, Outcome, Out of scope, size and Verification criteria through the ordinary gate. Complete,
checkable tickets reach Brief approval immediately. Medium/large tickets first stop for the required
human interview. Other input refusals keep the ticket/worktree and print the ordinary recovery NEXT. Supply one YAML packet
with `brief`, `evidence`, `decisions` and `scope` to `adlc advance t-1 --input packet.yaml`.
After the human approves the Brief, write the plan tasks and pass the same packet with `--commit`.
Each gate commits in order; human stops, missing prerequisites and failures stop the batch.
Passed-stage keys are ignored; the CLI never retains the packet. At build, `adlc advance t-1 --commit --prove`
commits and publishes scoped work, then runs selected proofs before evaluating the gate. After merge, `adlc land t-1 --rm` removes the clean,
pushed worktree, or prints the existing cleanup recovery command. All signature and review gates remain.

`handoff --commit [pathspec...] -m "checkpoint note"` uses that message for its scoped checkpoint.
With no pathspec it stages tracked changes only; untracked files are never swept up. Remaining dirt
keeps the claim held. A clean code review automatically evaluates the input-free verify gate;
`--advance` remains an explicit request even when findings block. Cleanup syncs before judging
state and pushes owned evidence/integration commits, while unpushed product work still needs a
deliberate push. `take` reports the verified HEAD, stage, state and claim epoch; cleanup reports done.

`adlc status --html > status.html` prints a dark offline page; `--metrics --html` includes gates
and acceptance facts. Add `--json` to keep the envelope with HTML string data. Facts are escaped;
empty and unknown values are explicit; no agent-authored report narrative is added.

Run these tested examples from this checkout after `npm run build`, or set `ADLC_CLI` to an
installed `cli.js`. Each supports `--help`; they are outside the runtime cap and add no scheduler.

| Example                                        | Command                                                                                                         | Behaviour                                                                                                                                                                  |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Wave](examples/wave/wave.mjs)                 | `node examples/wave/wave.mjs --cap 2`                                                                           | Starts ready tickets and polls published NEXTs for the host to execute. Refusals park one chain. Restart to resume; `--once` makes one sweep.                              |
| [Usage](examples/usage/usage.mjs)              | `node examples/usage/usage.mjs check --file usage.json --threshold 80 --max-age 900`                            | Exit 0 ok, 10 pause, 3 unknown. `record --file usage.json` reads stdin JSON with `used_percent` (0–100) and optional `resets_at` (epoch seconds).                          |
| [Browser](examples/browser-verify/check.mjs)   | `node examples/browser-verify/check.mjs scenario.mjs --url http://localhost:3000 --out evidence`                | Project-owned Playwright; scenario exports `async run(page)` returning `{correct, detail}`. Saves `result.png`, `console.json`, `metrics.json`; exits 0/2.                 |
| [Compare](examples/browser-verify/compare.mjs) | `node examples/browser-verify/compare.mjs baseline.json changed.json`                                           | Arrays of numeric samples or metrics objects; `--metric TaskDuration`. Median/min/max/n; inconclusive below five samples per side.                                         |
| [Latency](examples/latency/latency.mjs)        | `node examples/latency/latency.mjs`                                                                             | Reads metrics and gh timestamps; reports verify-to-CI, CI runtime and gate-to-gate durations. Offline: `--facts facts.json --checks checks-by-pr.json`.                    |
| [Payback](examples/payback/payback.mjs)        | `node examples/payback/payback.mjs --build-days 3 --day-rate 500 --revenue-per-month 500 --confidence measured` | Exact arithmetic: build through 3 months, smallest-slice through 12; weights measured 1, estimated 1/2, guessed 1/5; unknown means find-out-first. Incident chance is 0–1. |

Configure `concurrency.gate` with the usage example's `check` argv and an absolute local snapshot path.
Gate stdout is empty on legacy success, or `{state: "ok"|"pause", resets_at?: epoch_seconds}`;
exit 10 also pauses. `start` queues with a retry-after ISO comment when supplied; malformed/failed
gates queue safely. `status --ready` runs the gate with a ten-second timeout and reports usage.
Set `env.required: [API_KEY, TOKEN]` to audit names in the first existing `.env.local`/`.env` through
doctor. Present/empty/missing is reported per key; values stay local. Empty/missing keys are gaps.
For browser proof, set `BROWSER_VERIFY_PROJECT` to the project with Playwright installed and put
the verifier argv in `verify.checks`. Save under `.adlc/evidence/<key>/` and cite the image in review.

## Recipes

**Scheduled intake.** The intake card turns source items into `needs-review` tickets, once per
source link. Schedule it with whatever the host has:

```sh
# cron, weekdays 07:00
0 7 * * 1-5 cd /srv/app && claude -p --permission-mode acceptEdits "Run \`adlc next --card --role intake\` and follow it."
```

In Claude Code, a routine with the same prompt (`/schedule`). In CI, a workflow with
`on: { schedule: [{ cron: '0 7 * * 1-5' }] }` whose step runs the same command with an agent
token.

**Weekly review.** `adlc status --metrics` prints sessions and done, outcomes per gate skill
stamp, the top regress reasons and finding titles, human touches per done session, and ends with
`NEXT: adlc ticket new "promote rule: <top reason>" --label factory-repair`. Run it weekly (the
same three schedulers) and move one recurring rule into a check, an `on_edit` entry, a `protect`
path or a guide. A `factory-repair` share above 25% is the signal to simplify.

**Verify-to-CI latency.** The tested [latency example](examples/latency/latency.mjs)
implements this recipe. Stage durations are gaps between gate timestamps, including human wait,
and do not measure agent effort:

1. `adlc status --metrics --json > facts.json` (the facts are under `.data.facts`)
2. Per fact with `done` and `pr`: `gh pr checks <pr> --json name,startedAt,completedAt`
3. Latency = earliest `startedAt` − `gates.verify.at` (includes land and push time, not only
   queue wait); run time = latest `completedAt` − earliest `startedAt`. Skip empty or running
   checks; a negative value is clock skew: report 0 and flag it.

**Migration receipts.**

1. A `migrate` CI workflow runs the deploy on the default branch in a protected `staging`
   environment. The credential lives only in that environment's secrets, never in agent shells.
2. Receipt: `gh run list --commit <sha> --workflow migrate --status success --json url --jq length`
   must print more than 0; empty fails.
3. `risk: { schema: { paths: ['migrations/**'], human: [verify] } }` sequences migration tickets
   and adds a human verify.
4. `protect: { commands: ['migrate deploy'] }` stops an accidental agent run. It is not a
   security boundary: wrappers, scripts and hosts without the hook bypass it.

**Green-tag release.**

The adopter [release template](templates/release.yml) resolves a tag to its commit and requires
every named check/status to succeed on that SHA before `gh release create --generate-notes`.
It publishes a GitHub release; add your own registry/provenance/deploy job after the same gate.
Start in your **adopter project's directory**. Keep a separate ADLC checkout built with
`npm ci --ignore-scripts` and `npm run build` in that checkout. These PowerShell recipes prompt
for its path; they keep the current directory as the adopter project. Templates are shipped in
the npm package, but these examples require the checkout because `examples/` is not packaged.

```powershell
$ADLC = (Resolve-Path (Read-Host 'Path to the built ADLC checkout')).Path
New-Item -ItemType Directory -Force .github/workflows | Out-Null
Copy-Item (Join-Path $ADLC 'templates/release.yml') .github/workflows/release.yml
Copy-Item (Join-Path $ADLC 'templates/checks.yml') .github/workflows/adlc-checks.yml
```

Review `REQUIRED_CHECKS` in that copy: use exact unique job names, including your full suite and
every required matrix job. In `adlc-checks.yml`, change `push.branches: [main]` to your default
branch and add your stack's setup/install steps. Merge both workflows to that branch. Its push
runs `checks` on the new squash/merge SHA; wait for that run before tagging. The `adlc` witness
is PR-only and is not a required release-commit check. Protect release tags against replacement
and keep branch checks up to date (or use a merge queue).
Choose an unused tag matching your project's version source; for a first `v0.1.0` release:

```powershell
git tag -a v0.1.0 -m "Release v0.1.0"
git push origin v0.1.0
```

Missing, failed, skipped and unfinished checks refuse the release. Rerun the failed release workflow
in Actions after CI turns green. SemVer prerelease tags (such as `v1.0.0-rc.1`) create prereleases.
Existing releases are never overwritten. No package manager is assumed.
See [checks.yml](templates/checks.yml) for cache, matrix, slow-last and headed-browser job comments.

**Dependency audit.** Choose your ecosystem's audit command; for an npm project, run literally:

```powershell
npm audit --audit-level=high
```

For another stack, use its installed scanner (for example `pip-audit` or `cargo audit`). Wire that
same argv into `verify.checks` and your active profiles. This npm `verify` block is a complete
example; merge the entries into your existing config, retaining its other checks and profiles:

```yaml
verify:
  checks:
    unit: { run: [npm, test] }
    deps-audit: { run: [npm, audit, --audit-level=high] }
  profiles: { code: [unit, deps-audit] }
  rules: []
  fallback: code
```

Require the CI job that runs these checks. An audit reports known advisories; it does not update
dependencies. The following intake creates reviewable update work instead.

Doctor warns if required CI names (or non-environment `verify.checks` behind the required `checks`
job) do not match `audit`, `deps` or `dependabot`. This name heuristic does not prove an audit ran.
Choose your scanner; no command is forced. For a GitHub tracker, doctor also reads secret scanning
and push protection settings. Disabled warns; offline, unavailable or unreadable is `unknown`.
This advice never blocks doctor, enables settings or grants merge authority.

**Flake observations.** Save one Vitest/Jest JSON or converted JUnit JSON report per run, then use
`node examples/flakes/flakes.mjs run-1.json run-2.json run-3.json`. The ranked JSON reports per-test
intermittent failure rates, persistent failures, skips and missing runs. See
[formats and rate definition](examples/flakes/README.md). Data only: no quarantine or gate bypass.

**Maintenance intake.** Run from your initialized adopter project, using the separate built checkout:

```powershell
$ADLC = (Resolve-Path (Read-Host 'Path to the built ADLC checkout')).Path
New-Item -ItemType Directory -Force .scratch | Out-Null
try {
  npm outdated --json | Set-Content -Encoding utf8 .scratch/outdated.json
  if ($LASTEXITCODE -gt 1) { throw "npm outdated failed" }
  $intakeCliBefore = $env:ADLC_CLI
  try {
    $env:ADLC_CLI = Join-Path $ADLC 'dist/cli.js'
    node (Join-Path $ADLC 'examples/maintenance/outdated.mjs') --file .scratch/outdated.json --minor-only
    if ($LASTEXITCODE) { throw "Maintenance intake failed; rerun after fixing its error" }
  } finally { $env:ADLC_CLI = $intakeCliBefore }
} finally { Remove-Item -LiteralPath .scratch/outdated.json -ErrorAction SilentlyContinue }
```

`npm outdated` exits 1 when updates exist; per-package workspace arrays are accepted.
`--minor-only` includes stable same-major updates, restricting 0.x to patch updates within its
minor; it skips unknown/prerelease versions. Omit it to review all updates. Tickets use
`adlc:outdated:<package>:<target-version>` sources and keep `needs-review`: the same target
reuses a non-dropped ticket, while a newer target creates new work even after an earlier ticket
is done. Older unfinished intake tickets receive a superseded note and `needs-review`/`superseded`
labels, so only the current target remains for triage. Existing labels, body and completed work
are preserved. Replaying an already superseded export does not reactivate it. Schedule monthly;
rerun after partial failures to finish any supersession notes.

For backlog adoption, the [import example](examples/import/import.mjs) accepts a UTF-8 JSON array
or CSV with `title`, `url` (or `source`) and optional `body`; it copies those fields only. Quoted CSV
commas, quotes and multiline bodies are supported. From the adopter project, export then import:

```powershell
$ADLC = (Resolve-Path (Read-Host 'Path to the built ADLC checkout')).Path
New-Item -ItemType Directory -Force .scratch | Out-Null
try {
  gh issue list --state open --limit 1000 --json title,url,body | Set-Content -Encoding utf8 .scratch/issues.json
  if ($LASTEXITCODE) { throw "Issue export failed" }
  $intakeCliBefore = $env:ADLC_CLI
  try {
    $env:ADLC_CLI = Join-Path $ADLC 'dist/cli.js'
    node (Join-Path $ADLC 'examples/import/import.mjs') --file .scratch/issues.json
    if ($LASTEXITCODE) { throw "Backlog import failed; rerun after fixing its error" }
  } finally { $env:ADLC_CLI = $intakeCliBefore }
} finally { Remove-Item -LiteralPath .scratch/issues.json -ErrorAction SilentlyContinue }
```

Use `--file backlog.csv` for an existing CSV export. Both examples validate the whole input before
creating tickets, call `adlc ticket new --source` with argv and stdin rather than shell text, and
use tracker-owned source deduplication. Imported tickets need human triage before starting;
neither example starts work or fetches inputs. Delegated CLI refusals retain their reason and NEXT.
The CLI override is restored immediately after each command, including on failure.

**Batch land.** Loop over `adlc status --json` rows at stage `land`; run `adlc land <key>` for
each, in `blocked_by` order; on a refusal follow its NEXT and continue the other chains. On a
non-hosted origin the human confirms each signed merge; land pushes it and `--rm` cleans up.
Cleanup syncs itself. Keep signed mode's strict up-to-date protection and empty bypass lists.

**Browser performance.** Use the [browser verifier](examples/browser-verify/check.mjs) and
[sample comparison](examples/browser-verify/compare.mjs) as a `perf` check whose argv compares against a committed baseline and
threshold; select it with a `verify.rules` profile on UI paths; or have `verify-ui` save a trace
under `.adlc/evidence/<key>/` and cite it.

**Verify-only tickets.** Supply the complete body before starting:

```sh
adlc ticket new "Audit X" --kind evidence --size xs --files "docs/**" --body - <<'EOF'
## Problem
X needs an audit.
## Outcome
Evidence about X is recorded.
## Out of scope
Product changes.
## Verification
- unit: the configured check records the observations
EOF
```

(a ticket with no `--files` runs alone). Plan tasks are observations bound to checks; the session
changes no product file; `echo "Finding: src/app.ts:1" | adlc land <key> --input -` writes
`## Result` and ends done with no pull request.

**Task dependencies.** Order tasks by dependency inside a ticket; across tickets use
`--blocked-by`; for parallel parts `adlc split <key> --into "A" --into "B"`; anything richer goes
through `plan.validate`.

**Rule piles into guides.** Keep the safety and host bootstrap lines in `AGENTS.md`. Move each
topic's rules to a committed file under 16 KiB, add a guide with a summary and `when`, merge,
check plain `adlc next <key>` for a UI, a backend and a reviewer ticket, then delete the
duplicated text.

**More than one machine.** `adlc handoff <key> -m "note"` releases a session; `adlc take <key>`
resumes it in another clone. `adlc handoff <key> -m "note" --to <machine>` takes it over ssh and
starts that machine's `agent`. A check with `machines: [linux]` counts only from a machine with
that label.

Ticket criteria have `V<n>` ids; cite them on Brief AC lines (`AC1: [V1, V2] ...`). A deliberate drop needs `Dropped: V2 H1` with a recorded human answer. Optional `roles.<role>.start: { l: 1 }` chooses an existing escalation rung by size. `admission.solo_labels` lists labels that run alone (default `migration`, `upgrade`, `refactor`).

## Known limits and unverified platforms

The full list with what still catches each case is [DESIGN.md §15](docs/design/DESIGN.md).

- **Human authority uses signatures.** SSH-signed tags bind the Brief and exact merge tree to base-owned keys. An unlocked key, signing oracle, modified local CLI or admin token is outside this protection. Keep signing separate and require the base witness workflow with an empty bypass list. Explicit unsigned mode is only a TTY accident guard.
- **Hooks are Claude Code only.** Codex gets the `AGENTS.md` block, the skill and the git
  pre-commit fallback; bootstrap its agent shells with `ADLC_AGENT=1` yourself; reviewer independence is advisory on both hosts.
- **`protect.commands` and the deny list match command text.** Wrappers, variables and scripts
  evade them. Protect branches on the host.
- **Guides are instructed, not enforced.** Loading one is unobservable. Put an obligation in a
  slot, a check or a `[ui]` criterion. A guide file is repository text from the default branch,
  printed as labelled data; review it like code.
- **Doctor compares `skills-lock.json` by skill name only**; adlc owns no lock format and does
  not recompute installer hashes. Plugin-provided skills are unsupported; install a skill into the current host's repository/home skill directory.
- **Admission, the session cap and the usage gate are check-then-push.** Two clones starting at
  the same instant can both pass. No claim expires: a crashed holder needs `adlc take <key> --steal`.
- **A decoded image proves a file exists**, not that a step was captured or a criterion satisfied. PNG/JPEG only: 1 KiB–20 MiB, dimensions 32–16,384 px, at most 32 MP.
- **GitHub hosts pull requests; local remotes use human signed merges.** Classic branch protection binds a required check to a
  name, not a workflow file; use a ruleset "require workflows to pass" where that matters.
- **Port reservations are per OS user** (a temp directory), so two users on one machine can still
  be handed the same block; a block is released by `env down --rm` or when its worktree is gone.
- **Remote machines must be POSIX and preprovisioned.** Long Windows paths can still fail in
  child tools: keep `env.root` short.

Verified: Windows 11 with Node 26, against local bare origins and stubbed `gh`, `ssh`, `claude`
and `openspec`. **Not verified:** Linux, macOS, Node 24, live Claude Code hooks and subagents,
Codex, live GitHub (pull requests, branch protection, the hosted CI workflow), real ssh, and the
npm publish. The by-hand quickstart was run literally up to `adlc land`, and an evidence ticket
to done.

## More

[CONTRIBUTING.md](CONTRIBUTING.md) · [DESIGN.md](docs/design/DESIGN.md) ·
[decisions](docs/adr/) · [CHANGELOG.md](CHANGELOG.md)

Created in [T3 Code](https://t3.codes).
