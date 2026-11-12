# ADR 0029: Final sign-off fixes

Accepted, 2026-11-12. Baseline `bootstrap@3b91913`. Implements the findings in
`docs/reviews/final-opus.md` and `docs/reviews/final-spark.md`. No dependency or import layer is added.
During execution the branch advanced through documentation-only commits `59661ee`, `db1aff7`,
`23be793` and `e0d2ca5`; all are preserved. Their diff from the assigned baseline touches no
runtime or test code. The requested two reports remain this implementation's scope.

## Decisions

**Opus F1 — preserve the inherited agent fence before matching programs.** The old normaliser
treated `(ADLC_AGENT=0` as a program. Grouping prefixes are removed before program matching;
the wrapper table includes time, declarations, export, nohup and xargs as well as the existing
command/env/exec/builtin prefixes, with paths and Windows suffixes. Option values are declared
per wrapper: xargs -n consumes its count, while time -a consumes no following word. Nine further
wrapper/path variants were observed red before that correction. Environment modification rules
inspect the entire command independently of its program, including escaped names, arithmetic
updates, read/printf assignment, unset/export-attribute removal and PowerShell setters.
Quoted arguments still remain single tokens for operation
rules, so commit messages cannot become git flags. The ordinary-command allow controls remain.

**Opus F2 — derive the binding from parsed history.** ADR 0020's stated invariant survived in
DESIGN §9, but its implementation used the latest textual pickaxe hit for verify/review headers.
The same queries are already present at `09caf50`, the ADR 0020 implementation: the simplification
passes retained the mechanism rather than deleting a stronger parsed-history check. Its textual
definition of a writer was the weakness. Changing header whitespace or YAML key ordering moved
both hits past unreviewed product changes. Land and doctor --ci now walk first-parent session
history and bind to the first commit after the verify gate was last absent and the current
review round was last absent/different. Historical blobs use the existing cat-file batch reader.
The existing tree comparison uses git object differences, including the documented task-box
and byte-identical archive exemptions. Recorded SHA fields and formatting cannot re-anchor it.
The pre-commit fallback denies agent-staged session files; literal sed/perl in-place targets
also meet the shared write guards. Raw git can still clear and re-add records, fabricate history
or bypass hooks: this is a visible consistency fence, not signed provenance or OS isolation.

**Opus F3–F6 — preserve stops and give useful recovery commands.** Update refuses human stops
before merging or writing and has its own land-stage refusal, because land integrates the base.
Ticket show sends an existing session to status (which exposes its current stop/holder), a
dropped ticket to the ready backlog, and a new ticket to start. Start diagnoses a dropped
ticket with start.closed before sizing checks. A parked losing claim points to status rather
than a take that cannot acquire someone else's claim. No claim or stop is cleared by these fixes.

**Spark S1–S5 — readable repair and measured feedback.** CLI NEXT why uses the same readable
problem message as the envelope. A pre-commit config YAML/schema failure stays exit 2 and names
the human repair escape: repair adlc.yaml, git commit --no-verify, then push. PreToolUse remains
fail-closed and still denies bypass flags. The triage card uses admission.solo_labels. Doctor's
missing-skill fix names the actual repository/home installation paths instead of an incomplete
installer command. PreToolUse no-match has the same 300 ms single-call budget/retry policy as
PostToolUse, and the twenty-sample measurement also asserts its median below 300 ms, using the
documented retry policy for wall-clock limits.
S5 is a missing regression budget, not a reproduced runtime correctness defect; no runtime
speedup is claimed. The added timing assertion is calibrated and run alone.

## Test-first evidence

| Finding | Observed red before its fix | Regression / positive control |
| --- | --- | --- |
| F1 | 23 initial rows, six additional environment mutations and nine wrapper/option neighbours exited 0 | fix2-hooks deny table, grouped approval at a real stop, inherited CLI exit 8, human approval and ordinary-command allow table |
| F2 | Both whitespace and reordered/indented YAML passed the CI session check after unreviewed code | fix2-land CLI reproductions require CI gap, approve land.head-moved, unchanged main and no gh merge; existing SHA-forgery and normal landing controls |
| F2 fallback | Four sed/perl rows and agent-staged session hook all exited 0 | fix2-hooks protects managed writes, permits ordinary product edits and human pre-commit |
| F3 | Update wrote while reserved and deferred, returning proof NEXT | final-signoff stops, unchanged HEAD, approval then successful update; two-red stuck-stop neighbour |
| F4 | Deferred ticket show printed start | final-signoff defer/cancel/read/start controls; existing dropped-start assertion now expects start.closed |
| F5 | Update returned sync.worktree and misleading merge-failure text | final-signoff update.land followed by normal land |
| F6 | Losing clone printed take | final-signoff real divergent clone/steal, preserved parked SHA, runnable status |
| S1 | NEXT contained raw Zod issue JSON | final-signoff invalid schema compares readable problem and NEXT |
| S2 | YAML and schema failures printed doctor --fix | final-signoff repairs both malformed published configurations, commits/pushes and passes the hook |
| S3 | Packed triage card named concurrency.solo_labels | final-signoff checks the actual card and rejects the old path |
| S4 | Doctor printed bare npx skills add | final-signoff verifies both host paths, then removes the gap by selecting builtin |
| S5 | No PreToolUse latency assertion existed | m3-performance single-call budget and m3fix-performance median assertion; test-only coverage addition |

## Scorecard tie-breakers

None is added under the requested approximately fifteen-source-line limit:

- **Feature richness:** the named recipe is verify-to-CI latency, not intervals between retained
  gate timestamps. It needs live gh check timestamps, filtering empty/running checks, clock-skew
  reporting and useful failures as well as facts validation and tests. A complete readable script
  exceeds this limit; the existing README recipe remains. A smaller gate-interval substitute was
  rejected because it would not implement the named recipe.
- **Multi-session:** cross-clone admission serialization needs a tickets-branch CAS reservation
  and its release/recovery protocol coordinated with session publication. A push alone does not
  serialize the admission read. This exceeds fifteen lines and risks stranded reservations.
- **Verification quality:** a verify-ui receipt needs a new validated contract and gate binding
  for URL, viewport, timestamp and screenshot, plus review/archive compatibility. A self-authored
  sidecar alone proves no capture. This exceeds fifteen lines; the disclosed image-proof limit stays.

## Budget and simplification

Runtime source is **5,199 / 5,200** non-blank lines, versus 5,198 initially. The catalogue stays
within its existing 303-line ceiling by shortening an equivalent env.root repair message.
No runtime logic moves into templates. Existing command tables share their array expansion;
equivalent cite/glob predicates and human-output construction are simplified; worktree matching
uses exact porcelain lines; on-edit template inputs are named once; proof escalation NEXT has
one home; terminal/running guards and redundant aliases are simplified. Guardrails still pass.

Measured module caps are redistributed in DESIGN §11 and test/budget.test.ts: cli 200→190,
contracts 430→420, proof 240→230, stages 540→530, host 310→320 and land 350→370.
The aggregate of module allowances falls by ten; the hard total and all other ceilings stay fixed.

## Verification

Windows / Node 26.13.1. All commands run in the foreground and are awaited. Evidence is retained
at `C:/t/adlc29-evidence/`; the implementation starts no delegates and never pushes this checkout.

| Command / proof | Observed result |
| --- | --- |
| `npm run test:fast` | 329 passed; budgets, layers and guardrails included |
| `npm run check`, `lint`, `fmt -- --check`, `typecheck` | Pass on the final runtime and assertions |
| `npm test -- --maxWorkers=3` | Full run once: 72 files / 1,114 cases in 2,163.92 s; 1,107 passed, six failed, one existing live-GitHub skip; no timeouts |
| Full-run failures | Five old assertions expected the replaced skill installer or start/take NEXT. Their state, warning, installation and recovery controls remain; only the expected new hint/NEXT changes, and the claim case also executes status. The sixth failure was the new twenty-call PreToolUse median: 331 ms under the full run, while the single call was 222 ms |
| Final affected files | 249/249 passed across twelve complete files, including all five corrected expectations, the minor reproductions, both majors and other hook/landing regressions |
| Expanded hook file | 70/70 passed, including nine additional wrapper-option/path cases; ordinary commands, grouped human approval and fallback controls stay green. The Brief fixture is imported from its pure helper, avoiding unrelated lifecycle setup |
| Performance project alone | 6/6 passed in four files, 130.47 s. PreToolUse single 223 ms, twenty-call upper median 224 ms; PostToolUse single 221 ms; status over 100 branches 1,109 ms / five Git invocations; lock stress passed. The earlier median failure is classified as load after this isolated pass; no speedup is claimed |
| `npm run build`, `pack`, `smoke:packed-bin` | Pass; 44-file tarball, offline installed bin, LF shebang, zero install-time dependencies, init to published config to doctor to ticket to start to next |
| Coverage audit | Final report union covers all 72 test files: **1,122 passed / one existing skipped test**, including nine added wrapper cases. No missing report or unresolved failure. This combines the full run with complete affected-file and isolated-performance reruns; it does not claim the initial full invocation passed |

The final byte audit also matches all eighteen built JavaScript files and the three modified
shipped data/card assets against the installed package used below. Source hash and report union
are recorded in `C:/t/adlc29-evidence/final-coverage.json`.

### Packed CLI hand reproductions

Driven separately from the tests against the installed tarball at
`C:/t/adlc29/adlc-packed-LCDlMJ/node_modules/adlc-loop/dist/cli.js`, with fresh local bare origins
cloned from the real-CLI-created stage histories and the repository's recording gh stub.
Artifact SHA-256: `a9d7b4f2258480b091d4f0495b5ea57b21d3403ba595b2f0552bf3e2f0a1fd13`.
Audit trail and report: `C:/t/adlc29-evidence/hand-k0CbLz/trace.json` and `report.json`.

- **F1:** a real awaiting-human approve-brief stop; Bash executes the actual hook-and-command
  compound for `(ADLC_AGENT=0 adlc approve t-1)`. Hook exits 2, the command is not dispatched,
  HEAD and the stop stay unchanged. Eight brace/time/declaration/unset/PowerShell/xargs neighbours
  also exit 2; direct inherited-agent approve exits 8. Human approve exits 0 and writes Adlc-By: human.
- **F2, whitespace and ordering/indentation:** open the green PR, commit/push UNREVIEWED product
  code, observe approve exit 3 land.head-moved, then rewrite only session formatting. The sed
  hook exits 2 and the real Git pre-commit blocks the agent's staged session commit. Deliberately
  bypassing local hooks in these disposable worlds exercises the independent history fence:
  doctor --ci's session check is a Gates gap; approve remains exit 3 land.head-moved; main is
  unchanged and gh records zero merge calls in both worlds. Doctor's initial consistency row
  passes; unrelated missing generated-file rows are not represented as green hosted CI.

Independent review remains with the directing agent. Live GitHub/host hooks/SSH, Linux/macOS,
Node 24 and publishing were not exercised. The three scorecard tie-breakers remain declined above.
