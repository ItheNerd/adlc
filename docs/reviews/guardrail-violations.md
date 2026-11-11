# Guardrail violations

Mechanical rules that are checks now (CONTRIBUTING.md, "Guardrails") but that `src/` at `2adf5e8` (M2) does not
pass. Each is a skipped ("PENDING") test, so `npm test` stays green. Run them with:

```sh
ADLC_GUARDRAILS_ALL=1 npx vp test run test/guardrails.test.ts test/m1.test.ts
```

To close one: fix the lines below, then in the test replace `pending(` with `test(` and drop "(PENDING)" from
its title (or drop the row from the `['usage', 'human']` list in `test/m1.test.ts`) and delete its section
here. Line numbers are as of `2adf5e8`; the test output gives current ones.

| Check                                                       | State    | Violations |
| ----------------------------------------------------------- | -------- | ---------: |
| `guardrail.no-shell` (W1)                                   | enforced |          0 |
| `guardrail.no-error-assign` (M4)                            | enforced |          0 |
| `guardrail.schemas-at-boundaries` (T1)                      | enforced |          0 |
| `guardrail.plain-error` (M4)                                | enforced |          0 |
| `guardrail.diff-no-renames` (G1)                            | enforced |          0 |
| `guardrail.diff-three-dot` (G1)                             | pending  |          1 |
| `guardrail.problem-id` (N1)                                 | pending  |          5 |
| `guardrail.next-not-help` (O1)                              | pending  |          4 |
| `guardrail.next-no-placeholder` (O1)                        | pending  |          6 |
| `guardrail.unused-export` (L1)                              | pending  |          1 |
| `guardrail.spec-sync` M1, M2·0, M2 (Q1)                     | enforced |          0 |
| `guardrail.spec-sync` M0                                    | pending  |          7 |
| `json.every-nonzero-exit-has-next-cmd` rows `usage`, `human` | pending  |          2 |
| `policy.human-only` (H2), `test/human-only.test.ts`         | enforced |          0 |
| layers, spawn only in `proc`, budgets, `no-console`, `.only` | enforced |          0 |

## G1 two-dot diff range — `guardrail.diff-three-dot`

| Where             | What                                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| `src/proof.ts:41` | `git.diff(row.sha, 'HEAD', '..')` asks for a two-dot range                                            |
| `src/git.ts:63`   | `diff(from, to, range = '...')` takes the range as a parameter; `proof.ts` is its only two-dot caller |

Fix: gate inputs use `base...HEAD`. If the freshness check really wants "tree at `row.sha` against `HEAD`",
say so without a range (`git diff <a> <b>`) and drop the `range` parameter.

## N1 problem id is not `^[a-z-]+\.[a-z-]+$` — `guardrail.problem-id`

| Where               | Id                 |
| ------------------- | ------------------ |
| `src/cli.ts:44`     | `usage`            |
| `src/stages.ts:86`  | `scope-change`     |
| `src/stages.ts:151` | `brief.ml-needs-H` |
| `src/stages.ts:164` | `approve-brief`    |
| `src/stages.ts:361` | `policy`           |

Fix: rename each to `<area>.<name>` in lower case, with the tests that read the id (`usage` in
`test/m1.test.ts`, `scope-change` in `test/m2-followups.test.ts`). `approve-brief`, `scope-change` and
`policy` are also wait reasons in the DESIGN §4 enum; only the problem id changes.

The scan sees literal ids only. Ids built at run time (`${stage}.input`, `command + '.cwd'`, a wait reason
used as the id) are covered by the rows of `json.every-nonzero-exit-has-next-cmd`.

## O1 next command is `adlc --help` — `guardrail.next-not-help`, `json.every-nonzero-exit-has-next-cmd: usage`

| Where            | Problem id                                                                 |
| ---------------- | -------------------------------------------------------------------------- |
| `src/cli.ts:48`  | `usage`                                                                    |
| `src/cli.ts:57`  | `usage.args`                                                               |
| `src/cli.ts:74`  | `tracker.unsupported`                                                      |
| `src/cli.ts:207` | fallback for any error without `cmd` (zod, parseArgs, YAML, plain `Error`) |

Fix: name the command that moves the caller on (`adlc status`, `adlc next`, or the same command with its
required arguments filled from what was given).

## O1 `<placeholder>` in a next command — `guardrail.next-no-placeholder`, `json.every-nonzero-exit-has-next-cmd: human`

| Where               | Command                                             |
| ------------------- | --------------------------------------------------- |
| `src/claim.ts:298`  | `adlc handoff <key> -m "<note>"` (new in M2)        |
| `src/stages.ts:39`  | `adlc approve <key> -m "<answer>"` (`next()`)       |
| `src/stages.ts:59`  | `adlc wait <key> --reason reserved -q "<question>"` |
| `src/stages.ts:433` | `adlc approve <key> -m "<answer>"`                  |
| `src/stages.ts:440` | `adlc approve <key> --no -m "<reason>"`             |
| `src/stages.ts:519` | `adlc drop <key> --reason "<reason>"` (new in M2)   |

The rule as given bans every `<placeholder>`. These six ask a human for free text, so either the rule gets an
exception for human-supplied text (a ruling, then narrow the test's regex) or the commands change shape.

## L1 unused export — `guardrail.unused-export`

| Where              | Export                                                                         |
| ------------------ | ------------------------------------------------------------------------------ |
| `src/claim.ts:51`  | `liveSessions`: only `src/claim.ts:161` calls it; no other `src/` or test file imports it |

Fix: drop the `export` keyword. This check was enforcing before M2; while it is pending, a second unused
export is not caught.

## Q1 M0 acceptance ids without a test — `guardrail.spec-sync` (M0)

DESIGN §12 names eight M0 ids; only `spike.cmd-spawn` is a test name (`test/proc.test.ts`). Missing:
`spike.packed-bin` (runs as `npm run smoke:packed-bin`, which prints `PASS packed-bin`),
`spike.expect-absent-push`, `spike.gh-flags`, `spike.openspec-json`, `spike.hook-agent-type`,
`spike.hook-missing-binary-blocks`, `spike.powershell-tool-payload`. ADR 0001 records these spikes as run by
hand; either name tests after them or move them out of the acceptance column (DESIGN edit + ADR). No `src/`
change closes this one.

## Not violations, but decided here

- `throw new Error` is allowed in `src/contracts.ts` (pure parsers; callers wrap the message in a `Refusal`)
  and `src/session.ts` (line 123, wrapped by its caller). Anywhere else it fails `guardrail.plain-error`.
- zod object schemas are allowed in `contracts`, `config`, `session` and `tracker/*`.
- An export counts as used when another `src/` file **or a test** imports it. Exports only tests import today:
  run the test with the `test/**` glob removed to list them.
- Module caps: DESIGN §11 names every module; the caps ADR 0004 raised or tightened for M2 override its
  numbers in one table (`adr0004` in `test/budget.test.ts`). Modules M2 did not touch keep DESIGN's number.
- Spec-sync reads a `test.each` table's first cell as a test name, because `test.each(rows)('%s', …)` carries
  the acceptance id there (`config.unknown-major-refused`, `admission.solo-alone: incoming`).
- Human-only: `env --force` is marked in DESIGN §5 but `env` ships in M5; its case is required from then.
