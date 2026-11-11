# ADR 0004: M2 module tripwires

Accepted, 2026-11-11, under the director's M2 budget ruling.

The hard runtime budget remains 4,000 non-blank lines. DESIGN section 11's
module estimates are tripwires, not separate product limits. M2 targets at most
2,900 lines to leave room for the remaining milestones. No DESIGN requirement
changes here; only module cap numbers change in the budget test.

Before raising a tripwire, the implementation received a deletion pass:

| Module | Starting lines | After simplification and M2 completion | Starting cap | New cap | Protocol requirement |
| --- | ---: | ---: | ---: | ---: | --- |
| proc | 93 | 91 | 80 | 100 | Detached argv spawn must inherit agent policy, redirect both streams outside the worktree, and close the parent log descriptor. |
| git | 270 | 269 | 246 | 270 | Multi-file transactions and push acknowledgement classification need a publish fence; batched repository/default-branch discovery removes one process from every command. |
| session | 258 | 244 | 210 | 250 | Holder commits and retryable push-first transactions have different local-update ordering; divergence must preserve a recovery ref. |
| claim | 353 | 359 | 263 | 360 | Sync, take, handoff, admission, capacity, usage gate and detached start enforce predicates before publication; terminal sessions cannot be retaken. |
| cli | 223 | 210 | 192 | 210 | Dispatch must expose take, handoff, split and drop with the shared envelope and distinct input contracts. |
| status | 167 | 200 | 172 | 200 | The ready queue applies admission and capacity, excludes terminal sessions, exposes released claims, isolates corrupt sessions, and ranks waits and running sessions. |

The pass removed the single-file git write wrapper in favor of the multi-file
primitive; removed the obsolete human branch of holder writes (human writes
already use push-first); combined stdout/stderr wiring; replaced duplicated
manual input checks with the existing zod validators; reused one tracker and
ticket map in start; removed duplicated readiness/blocker scans; and shared
ticket ranking between status and P0 yielding. Claim measured 353 after that
pass plus complete ranking rather than priority-only yielding; the subsequent
terminal-session refusal adds six lines.
Status includes additional required behavior after its deletion pass.
Git measured 260 immediately after deleting its single-file wrapper, then 269
after combining repository path and default-branch discovery in one rev-parse.
Status reuses parsed sessions and completion results within a command. The
tracker keeps its ticket snapshot as a map so unknown blockers neither rescan
the queue nor trigger per-record git processes.

Unused inherited increases were reverted: config stays at its committed 190,
proof at 190, and tracker/markdown at 300. Two other committed caps need smaller
increases than the inherited working tree proposed; both remain below section
11's estimates, so neither trips its deletion-first threshold:

| Module | Committed cap | New cap | Measured lines | Reason |
| --- | ---: | ---: | ---: | --- |
| contracts | 290 | 300 | 294 | Measure/UI parsing, literal-prefix admission and M2 command/role contracts. |
| stages | 520 | 530 | 523 | Gate skill stamps, human transitions inside push-first transactions, and a terminal-state NEXT command. |

The first table's starting caps match section 11; versus the committed M1
budget file, proc was 70, git 240, claim 220, status 170 and cli 190. Every cap
raised above its section 11 tripwire is the measured count rounded up to ten.

One pre-existing Windows test infrastructure defect was reproduced twice:
Git for Windows prepends its SSH to the shell PATH, bypassing the ssh stub.
The infrastructure test now invokes its generated shell launcher by path;
all 14 infrastructure tests then passed. This changes no product protocol.

M2 runtime source totals 2,783 non-blank lines. The other measured modules are
contracts 294, config 182, proof 150, stages 523 and tracker/markdown 261.
The 4,000 total cap and all module, prose, card and import-layer checks pass.

Targeted Windows verification: protocol 16/16, admission/spawn 15/15,
budget/layers 27/27, infrastructure stubs after repair 14/14, and the extended
git-invocation case 1/1 (18 unrelated cases skipped by its name filter).
That case covers status, next, proof, split, handoff, take, start and drop.
The 100-branch status case also includes 99 unknown blocker keys: one fetch,
one cat-file batch, seven git invocations, 4,626 ms in the latest isolated run
while the full suite and other worktree tests were running on this machine.
Check, lint, format check, typecheck, build, pack and installed-bin smoke pass.

The diagnostic full run finished with 178 passing tests and two reproducible
failures, neither a flake: the SSH launcher issue above and the old
inside-repo-worktree fixture reaching the new Verification refusal first.
Adding Verification to that fixture preserves its original configuration
assertions, as with the other M1 fixture updates. Terminal-drop coverage also
preserves section 3's explicit holder/epoch rule: drop keeps them, handoff
releases them, and take cannot resume a terminal session. No protocol deviation.

## Final contributor verification

Windows, Node 26: all eight contributor commands exited 0 on the completed tree.

| Command | Result |
| --- | --- |
| npm run check | PASS: formatting, lint and types; no warnings |
| npm run lint | PASS |
| npm run fmt -- --check | PASS: 60 files |
| npm run typecheck | PASS |
| npm test -- --reporter=json --outputFile=.../final-tests.json | PASS: 181 tests, 13 files, zero failed or skipped; 1,466.42 seconds |
| npm run build | PASS |
| npm run pack | PASS: bundled tarball, 15 shipped files |
| npm run smoke:packed-bin | PASS: installed bin, LF shebang, zero install-time dependencies |

M1 regression files: m1 37/37, m1-review 19/19, m1-minor 19/19. M2 files:
followups 15/15, protocol 16/16, admission 16/16, performance 1/1. All 41
section 12 acceptance IDs map to passing assertions; solo admission has both
directions, and overlap includes disjoint-prefix and planned-scope controls.
The final 100-branch read took 3,447 ms with one fetch, one cat-file batch and
seven git invocations, including 99 unknown blocker keys. No flakes observed.

The assigned M2 scratch directory retains final-commands.json, final-tests.json,
acceptance-matrix.json and final-*.log. The earlier diagnostic log remains
full-suite.log so its two reproduced fixture failures are distinguishable
from the green final run. Linux/macOS, Node 24 and the independent model review
remain unverified here. No commit or push was made; branch bootstrap still
points at 0f7575eec29d7ce4a0575f4825a17329509c10a1.
