# Guardrail violations

Mechanical rules that are checks now (CONTRIBUTING.md, "Guardrails") but that the code at `0f7575e` does not
pass. Each is a skipped ("PENDING") test, so `npm test` stays green. Run them with:

```sh
ADLC_GUARDRAILS_ALL=1 npx vp test run test/guardrails.test.ts test/m1.test.ts
```

To close one: fix the lines below, then in the test replace `pending(` with `test(` (or drop the row from the
`['usage', 'human']` list in `test/m1.test.ts`) and delete its section here. Line numbers are as of `0f7575e`;
the test output gives current ones.

## G1 two-dot diff range — `guardrail.diff-three-dot`

| Where             | What                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------- |
| `src/proof.ts:41` | `git.diff(row.sha, 'HEAD', '..')` asks for a two-dot range                            |
| `src/git.ts:62`   | `diff(from, to, range = '...')` takes the range as a parameter; `proof.ts` is its only two-dot caller |

Rule: gate inputs use `base...HEAD`. If the freshness check really wants "tree at `row.sha` against `HEAD`",
say so without a range (`git diff <a> <b>`) and drop the `range` parameter.

## O1 next command is `adlc --help` — `guardrail.next-not-help`, `json.every-nonzero-exit-has-next-cmd: usage`

| Where            | Problem id            |
| ---------------- | --------------------- |
| `src/cli.ts:49`  | `usage`               |
| `src/cli.ts:58`  | `usage.args`          |
| `src/cli.ts:75`  | `tracker.unsupported` |
| `src/cli.ts:84`  | `ticket.usage`        |
| `src/cli.ts:185` | fallback for any error without `cmd` (zod, parseArgs, YAML, plain `Error`) |

## O1 `<placeholder>` in a next command — `guardrail.next-no-placeholder`, `json.every-nonzero-exit-has-next-cmd: human`

| Where               | Command                                       |
| ------------------- | --------------------------------------------- |
| `src/stages.ts:34`  | `adlc approve <key> -m "<answer>"` (`next()`)  |
| `src/stages.ts:54`  | `adlc wait <key> --reason reserved -q "<question>"` |
| `src/stages.ts:406` | `adlc approve <key> -m "<answer>"`            |
| `src/stages.ts:413` | `adlc approve <key> --no -m "<reason>"`       |

The rule as given bans every `<placeholder>`. These four ask a human for free text, so either the rule gets an
exception for human-supplied text (a ruling, then narrow the test's regex) or the commands change shape.

## N1 problem id is not `^[a-z-]+\.[a-z-]+$` — `guardrail.problem-id`

| Where               | Id                 |
| ------------------- | ------------------ |
| `src/cli.ts:45`     | `usage`            |
| `src/stages.ts:81`  | `scope-change`     |
| `src/stages.ts:129` | `brief.ml-needs-H` |
| `src/stages.ts:142` | `approve-brief`    |
| `src/stages.ts:334` | `policy`           |

The scan sees literal ids only. Ids built at run time (`${stage}.input`, `command + '.cwd'`, a wait reason
used as the id) are covered by the rows of `json.every-nonzero-exit-has-next-cmd`.

## Q1 M0 acceptance ids without a test — `guardrail.spec-sync` (M0)

DESIGN §12 names eight M0 ids; only `spike.cmd-spawn` is a test name (`test/proc.test.ts`). Missing:
`spike.packed-bin` (runs as `npm run smoke:packed-bin`, which prints `PASS packed-bin`),
`spike.expect-absent-push`, `spike.gh-flags`, `spike.openspec-json`, `spike.hook-agent-type`,
`spike.hook-missing-binary-blocks`, `spike.powershell-tool-payload`. ADR 0001 records these spikes as run by
hand; either name tests after them or move them out of the acceptance column (DESIGN edit + ADR).

## Not violations, but decided here

- `throw new Error` is allowed in `src/contracts.ts` (pure parsers; callers wrap the message in a `Refusal`)
  and `src/session.ts` (line 121, wrapped three lines later). Anywhere else it fails `guardrail.plain-error`.
- zod object schemas are allowed in `contracts`, `config`, `session` and `tracker/*`.
- An export counts as used when another `src/` file **or a test** imports it. Exports only tests import today:
  run the test with the `test/**` glob removed to list them.
- Module caps are read from the DESIGN §11 table, replacing the tighter M1 numbers that were hard-coded in
  `test/budget.test.ts` (for example `proc` 70 → 80, `stages` 520 → 536). DESIGN is the one home.
