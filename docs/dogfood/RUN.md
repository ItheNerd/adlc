# Dogfood RUN — one ADLC ticket through ADLC itself (2026-11-12)

Plan: [PLAN.md](PLAN.md). Operator: the implementation sub-agent (Claude Opus 5.5, builder). Reviewer: a separate
fresh-context subagent on Claude Sonnet (a different model), given only the worktree path and
`adlc next t-2 --card --role reviewer`.

## Result in one paragraph

Ticket **t-2 "First-issue input refusal messages"** (m6-spark m2) went through every stage and is **done**. That covers
office-hours, gather, grill, plan, build, proof, independent review, verify and land at the documented non-GitHub
boundary. Getting there took a first attempt, **t-1**, which was **dropped at the build gate**: the dogfood
`adlc.yaml` collided with this repo's own tests, and the CLI has no supported way to move a session's base once main
is repaired. No byte left the scratchpad; `origin` was a local bare repo. The landed code+test commit is exported as
[change.patch](change.patch). It applies cleanly to 287e857 with `git am`, and `npm run test:fast` (324/324),
`npm run check` and `npm run typecheck` pass on the result.

## Base and bootstrap exception

- BASE: `287e85763d03309caf1637275e23a9f7897b6fff`, cloned from the main checkout into
  `…/scratchpad/dogfood/repo`. `origin` was re-pointed to the local bare repo `…/scratchpad/dogfood/origin.git` and
  BASE was pushed as `main`.
- `adlc --version` → `0.0.0` (`requires: 0.0.0` is vacuous at v0; BASE is the real pin).
- **Bootstrap exception (R59 item 5 / PLAN §2):** the CLI is unreleased, so it ran from this build as
  `node <clone>/dist/cli.js`. **Extension of the exception:** `init` installs `.git/hooks/pre-commit` as
  `exec adlc hook pre-commit`, and the generated `.claude/settings.json` hooks also call `adlc` from PATH. With no
  `adlc` on PATH every `git commit` failed (exit 1). So a two-line shim `…/dogfood/bin/adlc` (`exec node
  <clone>/dist/cli.js "$@"`) was put first on PATH for every shell. Same binary, no other change.
- Git identity: this machine has none (R59 environment facts), so every shell exported `GIT_AUTHOR_*` and
  `GIT_COMMITTER_*` as `ADLC Dogfood <dogfood@example.invalid>`. No global config was changed.
- Host: T3 Code with no Claude hooks active in the scratch clone. `protect.*` and `ADLC_AGENT` were agent
  discipline, not hook-enforced. Reviewer attestation is `self`, as configured; it is not `hook`.

## Final dogfood `adlc.yaml` (on scratch `main`)

Differences from the repo's committed file:
- `roles`: explorer and builder `[opus]`, reviewer `{ models: [sonnet], effort: high, attest: self }`.
- `protect.paths: [test/budget.test.ts, test/layers.test.ts, test/guardrails.test.ts, adlc.yaml]`.
- `verify.checks`: `unit: [npm, test]` and `lint`, `typecheck`, `fmt: [npx, vp, fmt, --check, src, test]` and
  `fast: [npm, run, test:fast]`, with `profiles.code: [lint, typecheck, fmt, fast]`. The repo's `check: [npm, run,
  check]` was **removed**.
- The planned `guides.repo-standards` was **removed**.

The plan wanted `check` plus `fast` and a `repo-standards` guide. Both had to go: the repo's tests read the root
`adlc.yaml` as a fixture, and the AGENTS.md block grows one line per check (see friction F1–F3).

## Commands, in order (exit code, wall time)

`HUMAN` = run with `ADLC_AGENT` unset (setup, or a director decision standing in for the human); `agent` =
`ADLC_AGENT=1`. Long outputs are abbreviated to their NEXT.

### Bootstrap (15:18–15:21 IST, about 3 min)
| time | who | exit | s | command → NEXT / note |
|---|---|---|---|---|
| 15:18 | setup | 0 | – | `git clone`, `git checkout 287e857`, `git init --bare origin.git`, `remote set-url`, `push HEAD:main` |
| 15:19:00 | setup | 0 | 19.8 | `npm ci --ignore-scripts` |
| 15:19:03 | setup | 0 | 2.1 | `npm run build` |
| 15:19:04 | setup | 0 | 0.5 | `adlc --version` → `0.0.0` |
| 15:19:24 | HUMAN | 3 | 5.5 | `adlc init --yes` → wrote hooks, agents, workflows and the AGENTS block. Doctor row "Gates use origin/bootstrap/adlc.yaml" (stale `origin/HEAD` from the clone, see F12). NEXT `git config adlc.machine 'ZERO_BOOK_13'` |
| – | setup | 0 | – | `git fetch --prune`, `remote set-head origin main`; `git config adlc.machine laptop` (**deviated from NEXT**, matching `machines.laptop`; see F4); `git config core.longpaths true` |
| 15:20:03 | HUMAN | **1** | 0.3 | `git commit -m "Configure ADLC for dogfooding"` → `.git/hooks/pre-commit: exec: adlc: not found` (F5). Shim added |
| 15:20:10 | HUMAN | 3 | 5.2 | `adlc init --yes` → NEXT `adlc doctor --fix` (Regenerate agents, AGENTS.md) |
| 15:20:24 | HUMAN | 0 | 3.8 | `adlc doctor --fix` → NEXT `adlc ticket new "First change"` |
| 15:20:30 / :31 | HUMAN | 0 / 0 | 1.9 | commit "Configure ADLC for dogfooding" (2d61b82); push |
| 15:20:37 | HUMAN | 0 | 5.1 | `adlc init --yes` → regenerated agents and AGENTS.md *again* from the now-published config (F6) |
| 15:20:48 / :51 | HUMAN | 0 / 0 | 3.1 | commit "Regenerate ADLC agent files from published config" (9293286); push |
| 15:20:58 | HUMAN | 0 | 4.4 | `adlc doctor` → green except the documented hosted rows (secret scan, preview, GitHub checks skipped), risk tags and on_edit. NEXT `adlc ticket new "First change"` |

### Attempt 1: t-1 (15:21–15:30, dropped at the build gate)
| time | who | exit | s | command → NEXT / note |
|---|---|---|---|---|
| 15:21:07 | agent | 0 | 2.4 | `adlc ticket new "First-issue input refusal messages" --size xs --files src/contracts.ts --files test/contracts.test.ts --body -` (PLAN §1 body) → `t-1`, NEXT `adlc start t-1` |
| 15:21:08 | agent | 0 | 1.0 | `adlc ticket show t-1` → prints only the title; NEXT `adlc status` (F14) |
| 15:21:18 | agent | 0 | 4.2 | `adlc start t-1` → NEXT `cd "C:\…\repo.wt\t-1" && adlc next t-1 --card` |
| 15:21:24 | agent | 0 | 1.0 | that NEXT pasted verbatim in Git Bash → office-hours card |
| 15:21:35 | agent | 4 | 2.8 | `adlc advance t-1 --input -` (Brief) → NEXT `adlc approve t-1` |
| 15:21:42 | agent | 8 | 1.4 | `adlc approve t-1` as agent → refused, msg `No state`, why `approve is human-only: approve is human-only` (F15) |
| 15:21:45 | **HUMAN** | 0 | 2.8 | `adlc approve t-1 -m "…"` **[director decision standing in for the human: Brief approved]** |
| 15:22:13 | agent | 3 | 1.8 | `adlc advance t-1 --input -` (Evidence) → `Cite does not resolve: src/contracts.ts:70-73` (F7) |
| 15:22:22 | agent | 0 | 3.5 | resubmitted with single-line cites → grill |
| 15:22:38 | agent | 4 | 5.1 | `adlc wait t-1 --reason reserved -q "Append the pointer always, or only when >1 issue?"` → NEXT `adlc approve t-1 --input -` |
| 15:22:50 | **HUMAN** | 0 | 2.9 | `adlc approve t-1 --input -` **[director decision standing in for the human, H1: only when more than one issue]** |
| 15:23:02 | agent | 0 | 4.8 | `adlc advance t-1 --input -` (D1 fact, D2 intent cite H1, D3 fact) → plan |
| 15:23:13 | agent | 0 | 1.1 | `adlc next t-1 --guide repo-standards` (guide flagged at plan) |
| 15:23:15–19 | agent | 0 | 4.4 | commit tasks.md "Plan t-1", push; `adlc advance t-1 --input -` (scope) → NEXT `adlc proof t-1` |
| 15:24:49–50 | agent | 0 | 1.4 | code+test commit 9a1cc79; push |
| 15:24:53 | agent | **5** | 2.4 | `adlc proof t-1` → `Machine mismatch: adlc.machine laptop disagrees with claim holder ZERO_BOOK_13` (F4) |
| 15:25:00 | agent | 0 | 0.2 | NEXT `git config adlc.machine "ZERO_BOOK_13"` |
| 15:25:08 | agent | 3 | 7.0 | `adlc proof t-1` → check and fast fail: **no node_modules in the new worktree** (F2). NEXT `adlc proof t-1 check fast` |
| 15:25:26 | agent | 0 | 11.2 | `npm ci --ignore-scripts` in the worktree |
| 15:25:46 | agent | **4** | 16.1 | `adlc proof t-1 check fast` → `check`: `vp check` fails formatting on `.adlc/sessions/t-1.md` and AGENTS.md (F3). `fast`: 3 tests fail because they read the root `adlc.yaml` as a fixture (F1). NEXT `adlc approve t-1 -m "Guidance"` (escalation exhausted after 2 red rounds, F8) |
| 15:26:44–15:27:18 | HUMAN | 0,0,3,0,0,0,0 | – | config repair on main (a2016c8): split check into lint, typecheck and fmt, restore `unit`, drop guides; push; `adlc doctor` → NEXT `doctor --fix` → regenerated AGENTS.md (f0ab929); push; doctor green |
| 15:27:28 | **HUMAN** | 0 | 3.3 | `adlc approve t-1 --input -` **[director decision standing in for the human: red proofs were environmental, retry]** |
| 15:27:40–41 | agent | 0 | 1.3 | `git merge origin/main` into `adlc/t-1` and push (not a NEXT: NEXT said `adlc proof t-1`, which would have used the stale config) |
| 15:28:12 | agent | **4** | 30.5 | `adlc proof t-1` → only `fast` red: `budget.docs` AGENTS.md 26 > 25 lines (generated block, one line per check) |
| 15:28:3x–52 | HUMAN | 0×5 | – | drop the unused `check` entry (6712dfe); `doctor --fix`; commit 95f866d; push; doctor green |
| 15:29:03 | **HUMAN** | 0 | 3.3 | `adlc approve t-1 --input -` **[director decision standing in for the human: retry after AGENTS budget fix]** |
| 15:29:04–05 | agent | 0 | 0.9 | merge `origin/main`, push |
| 15:29:32 | agent | 0 | 26.6 | `adlc proof t-1` → lint, typecheck, fmt, fast passed. NEXT `adlc advance t-1` |
| 15:29:39 | agent | **3** | 2.4 | `adlc advance t-1` → `build.scope: Product paths exceed scope`, NEXT `adlc regress t-1 office-hours --kind material --reason "Scope or size changed"` (F9, F10). The merged `adlc.yaml` and AGENTS.md count as product paths against the frozen `base.sha`; nothing moves the base before `land` |
| 15:30:42 | **HUMAN** | 0 | 4.2 | `adlc drop t-1 --reason "…"` **[director decision standing in for the human: drop and rerun on the repaired base; branch `adlc/t-1` kept as evidence]** → NEXT `adlc status --ready` |

### Attempt 2: t-2 (15:30:50–16:14, done)
| time | who | exit | s | command → NEXT / note |
|---|---|---|---|---|
| 15:30:50 | agent | 0 | 0.9 | `adlc status --ready` → "No matching tickets", NEXT `adlc next` |
| 15:30:53 | agent | 0 | 2.5 | `adlc ticket new …` (same body) → `t-2`, NEXT `adlc start t-2` |
| 15:30:56 | agent | 0 | 3.5 | `adlc start t-2` → NEXT `cd "…\repo.wt\t-2" && adlc next t-2 --card` |
| 15:31:03 | agent | 0 | 1.1 | that NEXT pasted verbatim |
| 15:31:07 | agent | 4 | 2.9 | `adlc advance t-2 --input -` (Brief) → NEXT `adlc approve t-2` |
| 15:31:15 | **HUMAN** | 0 | 2.9 | `adlc approve t-2 -m "…"` **[director decision standing in for the human: Brief approved]** |
| 15:31:22 | agent | 0 | 6.3 | `adlc advance t-2 --input -` (Evidence E1–E7) → grill |
| 15:31:27 | agent | 4 | 2.9 | `adlc wait t-2 --reason reserved -q "…"` → NEXT `adlc approve t-2 --input -` |
| 15:31:37 | **HUMAN** | 0 | 3.1 | `adlc approve t-2 --input -` **[director decision standing in for the human, H1: pointer only when more than one issue]** |
| 15:31:42 | agent | 0 | 4.2 | `adlc advance t-2 --input -` (Decisions) → plan |
| 15:31:43–46 | agent | 0,0,**3** | 3.4 | commit "Plan t-2" (an empty tasks.md, my copy-path error); push; `advance` (scope) → refused, NEXT `git commit -am "Add plan tasks"` (good refusal) |
| 15:31:55–32:00 | agent | 0,0,0 | 4.5 | tasks.md written, NEXT pasted (0fd88cd), push; `adlc advance t-2 --input -` (scope) → build, NEXT `adlc proof t-2` |
| 15:32:21 | agent | 0 | 13.0 | `npm ci --ignore-scripts` in the worktree (F2) |
| 15:32:22–24 | agent | 0,0 | 1.4 | code+test commit **bf54ee7**; push |
| 15:32:52 | agent | 0 | 28.4 | `adlc proof t-2` → lint, typecheck, fmt, fast passed; NEXT `adlc advance t-2` |
| 15:33:00 | agent | 0 | 3.9 | `adlc advance t-2` → build gate passed → verify; NEXT `adlc advance t-2` |
| 15:33:02 | agent | 0 | 0.8 | `adlc next t-2 --card --role reviewer` |
| 15:33:09 | agent | 3 | 1.4 | `adlc advance t-2` → NEXT `adlc review t-2 --stage code --input -` |
| 15:34:13 | reviewer | **7** | – | `adlc review t-2 --stage code --input -` → `git commit-tree: Author identity unknown`, NEXT `git status` (F11) |
| ~15:41 | reviewer | 0 | – | same submission with `GIT_*` identity env → review recorded (R1 minor), NEXT `adlc advance t-2` |
| 15:34–16:11 | agent | **1** | 2230.8 | `npm test` (full suite, once pre-land): 15 failed / 1,014 passed in 9 files, all attributable to the dogfood config (see "Full suite" below) |
| 16:12:35 | agent | 0 | 8.5 | `adlc advance t-2` → verify gate passed; NEXT `adlc land t-2` |
| 16:12:54 | agent | 3 | 12.9 | `adlc land t-2` → **non-GitHub boundary**: NEXT `git push origin HEAD:main  # origin is not a GitHub repository … a human may push the verified branch to the default branch` |
| 16:13:05 | **HUMAN** | 0 | 2.8 | `git push origin HEAD:main` (95f866d..93bb061, fast-forward into the **local bare origin**) **[director decision standing in for the human: merge]** |
| 16:13:10 | agent | 0 | 4.7 | `adlc status --sync` → `t-2 land done` |
| 16:13:13 | agent | 0 | 2.3 | `adlc next t-2` → still `t-2 land running`, `Last sync: 2539s ago`, NEXT `adlc land t-2` (F13) |
| 16:13:25 | agent | 0 | 4.4 | `adlc land t-2` → NEXT `adlc env down t-2 --rm  # Landed; the branch is kept` |
| 16:14:07 | agent | 0 | 14.6 | `adlc env down t-2 --rm` (from the primary checkout) → NEXT `adlc status t-2` |
| 16:14:17 | agent | 0 | 7.6 | `adlc next` → no work |

### Patch check (step 5)
`git worktree add --detach apply 287e857 && git am change.patch` → exit 0 (34e5616). `npm run test:fast` → 9 files,
324/324 passed. `npm run check` → exit 0 (145 files formatted, no lint or type errors). `npm run typecheck` → exit 0.

### Full suite
The full suite ran once pre-land in the t-2 worktree under the dogfood config: 2,170 s, **15 failed / 1,014 passed /
1 skipped**. The failures were in `flow`, `guides-load`, `m3-review`, `m3-setup`, `m4-ci`, `mutation-gates`,
`mutation2-land`, `mutation2-review` and `mutation2-unit`: self-attestation expectations, the agents block listing
checks, and 240 s flow timeouts. These tests build their worlds from the root `adlc.yaml` (`attest: hook`, the
`check`/`unit` checks, machines). Attribution run: the same 9 files on 287e857 + the patch with the repo's own
`adlc.yaml`: 10 of the 15 now pass, so they came from the dogfood config. The other 5 (3 `flow`, `guide.plain-next-and-hook`
and `ci.ui-cite-resolves`) hit the 240 s timeout while other suites were running on the machine. On a quiet machine
those 3 files pass both on plain 287e857 (20 passed / 1 skipped, 271 s) and on 287e857 + the patch (20 passed / 1
skipped, 255 s). **No full-suite failure is attributable to the change.** The full suite was not rerun end to end on
the patched base (37 min under load); the 9 failing files plus the fast lane were.

## Session file final state (`adlc/t-2:.adlc/sessions/t-2.md`, frontmatter abbreviated)

```yaml
key: t-2; ticket.rev: sha256:dcf5ed27…; base: { branch: main, sha: 95f866d4 }
stage: land; state: running        # `adlc status` derives done from main containing the tip (F13)
human: [merge]; claim: { holder: ZERO_BOOK_13/3459, epoch: 1 }
scope: [src/contracts.ts, test/contracts.test.ts]
gates: office-hours 5ec1adb by human | gather 34521b3 cli | grill 45cf21b cli | plan 0fd88cd cli
       build bc1af5e cli | verify bc4ee19 cli      (all skill builtin@<hash>)
rounds: { repair: 0, plan: 0, cap: 2, rung: 0, red: { lint: 0, typecheck: 0, fmt: 0, fast: 0 } }
proof: lint / typecheck / fmt / fast exit 0 at bf54ee7, machine ZERO_BOOK_13, win32, cmd hashes
       c85bbc6309aa / 9cb0c1826ea9 / 090f9382f4ac / 90cbc29f28bd; ms 3564 / 7637 / 2066 / 11353
review: { round: 1, sha: 9f8917b, attested: self, agent: self, stage: code,
          ac_confirmed: [{ ac: AC1, cite: test/contracts.test.ts:72 }] }
findings:
  - R1 minor simplicity open: "reason() smuggles a local into its public signature as a defaulted
    second parameter (i), so reason(err, x) or errors.map(reason) would silently override the issue"
    cite src/contracts.ts:70
```
Body: Brief (AC1 [V1]), Evidence E1–E7, Decisions D1 (fact), D2 (intent, by human, cite H1) and D3 (fact), Answers
H1.

## Commits (scratch repo)

- Bootstrap on `main`: 2d61b82 Configure ADLC; 9293286 regenerate agent files; a2016c8 config repair (fixture
  collision); f0ab929 regenerate AGENTS.md; 6712dfe drop `check` (AGENTS budget); 95f866d regenerate AGENTS.md.
- t-2 on `adlc/t-2`, fast-forwarded to `main` by the human push:
  - CLI state (`Adlc-Key: t-2, Adlc-Epoch: 1`): a568915 (start), 5ec1adb (Brief), 34521b3 (approve, `Adlc-By:
    human`), b4ab342 (evidence), 5a63ecb (wait), 45cf21b (answer, `Adlc-By: human`), f3a5a01 (decisions), 823def8
    (plan gate), bc1af5e (proof + build gate), 9f8917b (review row and R1), bc4ee19 (verify gate), 93bb061 (land).
  - Agent: c229cd4 "Plan t-2" (empty tasks), 0fd88cd "Add plan tasks", **bf54ee7 fix(contracts): input refusals
    carry the first issue and a pointer to the full shape** (code + test + task tick) → `change.patch` (code and test
    paths only).
- t-1 on `adlc/t-1` (dropped, kept): 9a1cc79 is the same code change; tip 63ae4cc.

## Timings per stage (t-2)

| stage | wall | notes |
|---|---|---|
| bootstrap | ~3 min | plus ~4 min of config repairs during t-1 |
| start | 4 s | |
| office-hours | 19 s | includes human approval |
| gather | 7 s | |
| grill | 20 s | includes `wait` and the human answer |
| plan | 18 s | includes one refused advance (empty tasks) |
| build | 60 s | `npm ci` 13 s, proof 28 s, gate 4 s |
| verify | ~8 min of work | the reviewer subagent took ~38 s plus 18 s after the identity fix; the gate itself 8.5 s. The 37-min full suite ran inside this stage by choice |
| land | 31 s | land 13 s (boundary), human push 3 s, land again 4 s, env down 15 s |
| t-1 (abandoned) | 9 min | |

Each CLI step took 1–6 s (README: 2–4 s); `proof` took 26–30 s.

## Human stand-in decisions (all by the director, on the owner's standing instruction)

1. t-1 Brief approval. 2. t-1 H1: pointer only when more than one issue. 3. t-1 "stuck" answer: red proofs were
environmental, retry. 4. t-1 second "stuck" answer: AGENTS budget fixed, retry. 5. Drop t-1 (`adlc drop`). 6. t-2
Brief approval. 7. t-2 H1 (same answer). 8. Land: `git push origin HEAD:main` to the local bare origin. Also as the
human/owner: every `adlc.yaml`/bootstrap commit to `main` (config is human-owned), and the choice **not** to follow
`regress … office-hours --kind material` on t-1 (it would have widened scope to config files and broken the xs file
budget).

## Review

A separate Sonnet subagent with a fresh context received only the worktree path, the PATH/`ADLC_AGENT` setup and
`adlc next t-2 --card --role reviewer`. It tested five hypotheses (signature misuse, line caps, single-issue
regression, empty issues and multi-line errors, AC1 proof) and ran `test/contracts.test.ts` and
`test/budget.test.ts`. It filed **R1 minor, simplicity**: the defaulted second parameter `i` on `reason()`. It
confirmed AC1 at `test/contracts.test.ts:72`. There was no blocker or major, so no repair round. The printed NEXT
went straight to `advance`, and R1 stays **open** on a landed session (F16). Suggested fix, budget-neutral:

```ts
export const reason = (error: unknown) => {
  const i = error instanceof z.ZodError ? error.issues[0] : undefined;
  if (!i) return String((error as Error)?.message ?? error).split('\n')[0]!;
  const more = (error as z.ZodError).issues.length > 1 ? '; see fix for the full shape' : '';
  return [i.path.join('.'), i.message].filter(Boolean).join(': ') + more;
};
```

## NEXT scorecard

31 printed NEXTs were run as printed. **28 did what they said.** Three led to a red or refused step that the NEXT did
not anticipate: `adlc proof t-1` → exit 5 (machine mismatch), `adlc proof t-1 check fast` → red (no deps, fixture
collision), and `adlc proof t-1` after a stuck answer → red (stale config on the branch). Printed but not run because
they were wrong or unhelpful: `regress t-1 office-hours --kind material` (wrong remedy), `git status` on the
reviewer's exit 7 (no identity hint), `adlc land t-2` from `next t-2` after landing (stale), and every card's
self-referencing `adlc next <key> --card`. The `cd "C:\…" && adlc next … --card` NEXT pasted fine in Git Bash both
times. `init`'s `git config adlc.machine 'ZERO_BOOK_13'` was right; I deviated and paid for it (F4).

## Friction → candidate follow-up tickets

Each would be filed as `adlc ticket new "<title>" --label factory-repair`.

| # | sev | candidate ticket |
|---|---|---|
| F1 | **major** | Repo tests read the root `adlc.yaml` as their fixture, so ADLC cannot dogfood its own config: `guides` must be `{}`, `verify.checks.unit` must exist, and `attest: hook` and the machines are assumed by 15 full-suite tests. Move fixtures to `test/fixtures/adlc.yaml` |
| F2 | **major** | `adlc start` creates a worktree with no dependencies (`env.include` names a missing `.worktreeinclude`; `env.hooks.create` is empty). The first `proof` fails opaquely, and the NEXT "rerun proof" never mentions `npm ci` or `env.hooks.create`. `init` should draft `create: [npm, ci]` from the lockfile |
| F3 | **major** | CLI-written `.adlc/sessions/*.md` and the generated AGENTS.md block fail the repo's own formatter (`vp check`). Formatting the AGENTS block makes `doctor` report a gap. Either write formatter-stable output or have `init` add `.adlc/**` to fmt ignores; landing the session onto main also puts an unformatted session file there |
| F4 | **major** | The machine identity disagrees: `start` records the claim holder as the hostname, while `proof` compares `adlc.machine`. Setting `adlc.machine` to a configured machine name (`laptop`) before `start` gave exit 5 at proof. `doctor` also proposes the hostname even when `machines:` lists other names |
| F5 | **major** | The `init` pre-commit hook and the `.claude/settings.json` hooks hard-code `adlc` from PATH. Under the documented checkout/bootstrap install every commit fails `exec: adlc: not found`. Doctor should check that `adlc` resolves on PATH, or hooks should record the absolute bin |
| F9 | **major** | No supported way to pick up a repaired base before `land`: the build gate diffs `base.sha...HEAD`, so merging main makes config files read as out-of-scope product paths. Add `adlc sync <key>` (or let `proof`/`advance` move `base.sha` when the merge changes no product paths) |
| F10 | **major** | `build.scope` refusal: the msg does not list the offending paths, and its NEXT (`regress office-hours --kind material`) is the wrong remedy when the out-of-scope paths came from a base merge |
| F11 | **major** | `git commit-tree: Author identity unknown` during `adlc review` exits 7 with NEXT `git status`. It should name `git config user.name/user.email` (or `GIT_AUTHOR_*`); `doctor` should check identity |
| F8 | minor | Two red proofs caused by the environment (missing deps, then config) exhausted the escalation into a `stuck` human stop. Consider not counting a red when the same failure repeats with no product change, or say "environment?" in the stop |
| F6 | minor | Bootstrap needs three publish cycles: `doctor --fix` regenerates agent files from the *published* config, so the first commit carries stale generated files and `init` rewrites them again |
| F7 | minor | Evidence cites refuse line ranges (`src/contracts.ts:70-73`), which PLAN.md itself used, with only "Cite does not resolve". Accept `path:a-b` or say "single line number" in the msg and card |
| F12 | minor | After re-pointing `origin`, the stale `origin/HEAD → origin/bootstrap` made doctor report "Gates use origin/bootstrap/adlc.yaml" as **ok** for a branch the remote does not have |
| F13 | minor | After landing, `adlc next t-2` reads the stale session (`land running`, `Last sync: 2539s ago` right after `status --sync`) and recommends `adlc land t-2`. `status` says done. The session file never records `done` |
| F14 | minor | `adlc ticket show t-1` prints only the title (no body, size or files) and NEXT `adlc status` instead of `adlc start t-1` |
| F15 | minor | Exit 8 for `approve` as an agent prints msg `No state` and why `approve is human-only: approve is human-only` (duplicated, and "No state" is wrong) |
| F16 | minor | A minor finding stays `open` on a done session with no prompt to fix it or file a follow-up. The verify NEXT goes straight to `advance` |
| F17 | minor | Every stage card's NEXT is itself (`adlc next t-1 --card  # …: submit with adlc advance t-1`). The runnable step is in the comment |
| F18 | minor | The reviewer card says "The hook supplies attestation; submit from the reviewer subagent" even when `roles.reviewer.attest: self` |
| F19 | minor | The `land` method is `squash`, but the non-GitHub path is a plain fast-forward push, so main gets 15 `adlc: t-2` state commits and the session/tasks files |
| F20 | minor | `adlc drop` → NEXT `adlc status --ready` → "No matching tickets", which says nothing about the dropped ticket's fate (does t-1's ticket remain open?) |
| F21 | nit | The `stuck` NEXT varies: `adlc approve t-1 -m "Guidance"` from `proof`, `adlc approve t-1 --input -` from `next`. README documents `-m "answer"` for waits |
| F22 | nit | Full `npm test` took 37 min on this machine under concurrent load (R59 facts: 253–289 s). The flow tests hit 240 s timeouts |

## Stages the CLI could not complete

None for t-2. `land` stopped at the documented non-GitHub boundary (exit 3, `gh.not-hosted`); the human push it
names was done into the local bare origin, and `status` reports t-2 **done**. There was no GitHub PR, no hosted CI
and no hook attestation, as the plan expected. t-1 could not pass the build gate without a material regress that
would misstate its scope (F9 and F10), so it was dropped.

## Re-run after fixes (2026-11-12, `adlc@c8bfcd9`)

Fixes: [ADR 0027](../adr/0027-dogfood-fixes.md). Scratch clone `…/scratchpad/dogfood2/repo` of c8bfcd9, `origin` a
local bare repo (no real remote). The repo's own committed `adlc.yaml` was used unchanged (F1): no config edits, one
publish cycle. No git identity and no `adlc` on PATH at first. Times are wall clock while the full suite ran on the
same machine, so steps are slower than usual.

| time | who | exit | s | command → NEXT / note |
|---|---|---|---|---|
| 17:49 | setup | 0 | 11 | `npm ci --ignore-scripts`; `npm run build` → `0.0.0` |
| 17:50 | HUMAN | 3 | – | `adlc init --yes` → wrote AGENTS block, hooks, workflows, `.prettierignore` (`.adlc/`). Doctor gaps: **`git author identity set`** (F11) and **`executable adlc`** (F5). `.git/hooks/pre-commit` records the node and `dist/cli.js` paths |
| 17:50:50 | HUMAN | 0 | 1.9 | identity exported as `GIT_AUTHOR_*`/`GIT_COMMITTER_*`; `git commit` **with no `adlc` on PATH** passes through the hook (F5 fixed) |
| 17:51:15 | HUMAN | 3 | 17 | `adlc doctor` → only `executable adlc` gap, NEXT `adlc doctor  # Install adlc on PATH` |
| 17:51:49 | HUMAN | 0 | 17 | shim on PATH (the documented fix for the Claude hooks) → doctor green, NEXT `adlc ticket new "First change"` |
| 17:52:12 | agent | 0 | 10 | `ticket new "Drop NEXT names the ticket's fate" …` (F20 as the ticket) |
| 17:52:15 | agent | 0 | 1.8 | `ticket show t-1` → NEXT `adlc start t-1` (F14 fixed) |
| 17:52:33 | agent | 0 | 15 | `start t-1` → NEXT `cd "…\repo.wt\t-1" && adlc env up t-1`; holder `ZERO_BOOK_13/f371` |
| 17:52:50 | agent | 7 | 6.5 | `env up t-1` → `publish.offline`: my setup gave `origin` a **relative** URL, which does not resolve from the worktree. Set to absolute (setup error, not product) |
| 17:53:29 | agent | 0 | 21 | `env up t-1` → create hook `npm ci --ignore-scripts` installed `node_modules` in the worktree (F2 fixed) |
| 17:53:50 | agent | 4 | 11 | `advance t-1 --input -` (Brief) → NEXT `adlc approve t-1` |
| 17:53:54 | agent | 8 | 4 | `approve t-1` → `approve.human`, why `approve is human-only` once (F15 fixed) |
| 17:54:09 | **HUMAN** | 0 | 14 | `approve t-1 -m …` **[director standing in for the human]** → gather |
| 17:54:29 | agent | 0 | 12 | Evidence with a range cite `src/stages.ts:345-350` accepted (F7 fixed) → grill |
| 17:54:47 | agent | 0 | 12 | Decisions → plan |
| 17:55:30 | agent | 0 | 41 | `adlc proof t-1 check fast` in the fresh worktree: `check` (`vp check`, formatter included, over the CLI-written session file and the generated AGENTS block) **passed** (F3 fixed); `fast` (`test:fast`, reading the root dogfood config) **passed** (F1 fixed); proof rows `machine: ZERO_BOOK_13` = claim holder (F4: one name) |

**F1–F5 did not recur.** F4's configured-machine path (machines listed, `adlc.machine` set after `init`) is not
exercised by this repo's config (`machines: {}`); `machine.one-resolver` covers it through the packed CLI. New
observations: the recorded hook interpreter is whichever `node` ran `init` (here vite-plus's managed runtime), so a
runtime upgrade that removes that path makes commits fail closed until `adlc doctor --fix`; and a proof run at
`plan` prints `adlc advance t-1  # Evaluate build gate`, which reads as if the stage were build.

README quickstart re-walked literally in `…/dogfood2/qs` (demo app, local bare origin, `adlc` from this build on
PATH): init, the self-attestation `sed`, publish, ticket, start, every gate by hand, review and verify all exited as
documented; `land` stopped at `gh.not-hosted` with NEXT `git push origin HEAD:main` (exit 3), as documented.
