# M1 test-veracity review by mutation (Fable)

Commit `c6e1248`, Windows 11, Node 24, 20 cores. Reviewer: independent test sub-agent; no repo test file was changed.

**Method.** Baseline `npm test` ×3. Then 146 first-order mutants over every gate predicate, validator and guard in `src/` (one minimal edit each: delete the check, flip it, widen it). Per mutant: the most relevant test(s) first; if green, the **full suite**; "survived" always means a green full suite (76 tests). Mutants and tests ran against the packed CLI exactly as `npm test` does. Two full-suite results that failed only on `Test timed out` were discarded and rerun. Every proposed test below was run on the unmutated code (green, `tsc --noEmit` clean) and against each mutant it claims to kill.

**Baseline.** 76/76 green on 3 consecutive runs (160 s, 186 s, 162 s).

**Mutation score: 58 / 146 = 39.7 %** (88 survivors). Excluding 14 survivors whose named tests are scheduled for M2/M3 (locks, CAS, force/lease, claim, machine labels, stuck) and 1 unreachable mutant: 58 / 131 = 44 %. With the tests in this report: 142 / 146 = 97 %. All 27 named M1 acceptance tests kill at least one mutant, so none is vacuous; the gaps are in what they do not assert.

## Mutation table

`K` = killed, `S` = survived. File paths are under `src/`. For survivors the last column is the defect that could ship, then the new test (section "Missing tests") that kills it.

| ID | file:line | Mutation | | Killing test / defect that ships → new test |
|---|---|---|---|---|
| S01 | stages.ts:97 | drop `ticket.rev` comparison | K | `ticket-rev.body`, `.kind`, `.drift-stops-session`, `.kind-flip` |
| S02, S50 | stages.ts:98, 424 | drop `brief_hash` comparison; approve never records the hash | K | `brief-hash.edit-stops-session` |
| S03 | stages.ts:100 | scope-change stop rewritten on every call | K | `ticket-rev.drift-stops-session` (HEAD must not move) |
| S05 | stages.ts:124 | drop cite line-in-range | K | `gather.cite-out-of-range-refused` |
| S11 | stages.ts:170 | drop m/l-needs-`H<n>` | K | `brief.ml-needs-H` |
| S13 | stages.ts:180 | skip the approve-brief human stop | K | `loop.xs-to-build` (helper `toStage` throws, so every staged test) |
| S20 | stages.ts:236 | skip scope validator at plan | K | `scope.root-glob-refused` |
| S26, S27, S28, S31, S33 | stages.ts:279, 287, 304, 310, 317 | drop box-flip / scope / line-budget / empty-diff / fresh-proof predicate | K | `tasks.only-box-flips-after-plan`, `build.out-of-scope-refused`, `build.size-budget-regresses`, `gate.change-empty-diff-refused`, `proof.freshness` |
| S39, S40, S40b | stages.ts:361 | narrow adds no repair round; material resets `repair` / `plan` | K | `rounds.monotonic-across-regress` |
| S41, S43 | stages.ts:362, 363 | keep target gate; keep `brief_hash` at office-hours | K | `regress.material-clears-later-gates`, `regress.office-hours-clears-brief-hash` |
| S45 | stages.ts:387 | drop `ADLC_AGENT` refusal on approve | K | `approve.refused-under-agent-env` |
| C01, C05 | contracts.ts:80, 71 | AC need not be checkable; any `Size:` | K | `contracts.brief` |
| C07; C11, C12 | contracts.ts:100; 114, 118 | any evidence status; open answer; intent by agent | K | `contracts.evidence`; `contracts.decisions` |
| C13 | contracts.ts:118 | intent `H<n>` need not be recorded | K | `grill.intent-without-H-refused` |
| C17, C18, C19 | contracts.ts:128–130 | cite line 0 / `..` / absolute accepted | K | `contracts.cites` |
| C21, C22, C26, C33a, C33b | contracts.ts:143, 142, 137, 173 | scope without literal segment / `..` / empty; `openspec/` or `.adlc/` counted as product | K | `contracts.scope` |
| C29, C31, C32 | contracts.ts:162, 166, 171 | unconfigured check; uncovered AC; `onlyBoxFlips` always true | K | `contracts.tasks-and-box-flips` |
| C36 | contracts.ts:182 | `--input` not strict | K | `input.strict-and-complete-example` |
| N07 | git.ts:113 | overwrite an edited session file | K | `state-write.preserves-edited-session` |
| G01, G02 | git.ts:82, 85 | plumbing write uses the user's index; skips `read-tree` | K | `state-write.ignores-staged-files` |
| G06, P12 | git.ts:51; proof.ts:124 | `clean()` ignores untracked; diagnostic runs recorded | K | `proof.dirty-is-diagnostic` |
| P01 | proof.ts:67 | drop named-check guard | K | `proof.only-named-checks` (incidental: mutant crashes, exit 1 ≠ 2) |
| P04c | proof.ts:123 | drop head-moved check | K | `proof.head-moved-is-diagnostic` (incidental: `session.moved` refusal leaves `data.diagnostic` undefined) |
| P07 | proof.ts:41 | product change does not stale a row | K | `proof.freshness` |
| V01, X09 | config.ts:125, 129 | accept version mismatch; refusal loses its NEXT | K | `version.mismatch-refused` |
| V02 | config.ts:117 | read `adlc.yaml` from the branch | K | `config.branch-cannot-loosen-checks` |
| A01 | claim.ts:72 | start an unsized ticket | K | `start.unsized-refused`, `gate.refusal-prints-next` |
| A04 | claim.ts:86 | existing session not detected | K | `json…: conflict` (mutant exits 1) |
| T01 | tracker/markdown.ts:91 | agent may remove a blocker | K | `ticket.agent-cannot-remove-blocker` |
| T02, T03, T04 | tracker/markdown.ts:33 | kind / title / body left out of `ticket.rev` | K | `ticket-rev.kind` + `.kind-flip`; `.drift-stops-session`; `.body` |
| X04 | cli.ts:142 | `next` skips integrity | K | `brief-hash.edit-stops-session`, `ticket-rev.drift-stops-session` |
| X06, X07, X08 | cli.ts:31, 30, 183 | human output loses `NEXT:`; JSON `next` null; default `next.cmd` empty | K | `gate.refusal-prints-next`; `json.every-nonzero-exit-has-next-cmd` (all rows; `external` only for X08) |
| S04, A03 | stages.ts:113; claim.ts:79 | drop blocked-by-done check mid-session / at start | S | A blocked ticket starts; a session keeps advancing after a blocker is added → `ticket.blocker-refused-at-start-and-mid-session` |
| S06, S07 | stages.ts:124, 122 | cite of a missing file / unparsable cite accepted | S | Evidence may cite files that do not exist, or free text → `gather-grill.cites-resolve…` |
| S16 | stages.ts:202 | `contradicts-brief` accepted | S | Gather passes while evidence contradicts the Brief; no material regress → same |
| S18 | stages.ts:219 | grill skips `path:line` resolution | S | Fact decisions cite line 999 of a 1-line file → same |
| S08, S55, X11 | stages.ts:145, 84; cli.ts:145 | advance / second wait allowed while awaiting-human; `next` exits 0 on a stop | S | Agent works through a human stop, overwrites the question, never sees exit 4 → `wait.blocks-work-until-answered` |
| S54, S56 | stages.ts:75, 76 | agent may raise CLI-only reasons; no `-q` needed | S | Agent raises `policy`/`stuck`/`approve-brief` itself; empty stop → same |
| S47, S48 | stages.ts:398, 405 | approve without answers; `--no` without reason | S | Reserved question cleared with no `H<n>`; refusal unrecorded → same / `approve.brief-preconditions` |
| S12 | stages.ts:172 | cited `H<n>` need not exist in Answers | S | An m/l Brief passes by typing "H1" with no interview → `approve.brief-preconditions` |
| S49 | stages.ts:419 | defer/cancel Brief advances on approve | S | A cancelled Brief proceeds to gather → same |
| S14, S22 | stages.ts:189, 253 | m/l needs only 1 evidence row; m/l plan passes without cold read | S | Whole m/l depth path untested → `size-m.needs-three-rows-and-cold-read` |
| S21, S36 | stages.ts:246, 331 | `plan.validate` exit ignored; human plan gate skipped | S | Invalid OpenSpec passes plan; `human: [plan]` silently ignored → `plan.gate-refuses` |
| S23, S24 | stages.ts:260, 266 | build gate on dirty tree; unticked tasks | S | Uncommitted work / unfinished tasks reach verify → `build.refuses` |
| S29, S30 | stages.ts:304, 300 | file-count budget dropped; binary files count 0 lines | S | xs change with 50 files or a 10 MB blob passes the size budget → same |
| S32 | stages.ts:310 | evidence ticket may change product paths | S | Evidence-only ticket ships code → same |
| S09, S10 | stages.ts:152, 159 | advance past verify; build accepts `--input` | S | Agent advances past verify although M1 has no verify gate → `advance.stops-at-verify` |
| S37, S38 | stages.ts:348, 355 | material regress may target build; regress may move forward | S | `regress <key> plan` from gather **skips stages**; repair counter dodged → `regress.input-and-forward-refused` |
| S44 | stages.ts:372 | repair cap never sets `stuck` | S | Unbounded repair loop (R14) → `rounds.repair-cap-sets-stuck` |
| S52, S53 | stages.ts:444, 436 | scope-change approve keeps later gates; `--no` does not restore the Brief | S | Whole scope-change resolution path untested; stale plan/build gates survive a changed Brief → `scope-change.no-restores-and-yes-regresses-to-grill` |
| S34 | stages.ts:323 | drop `build.unpublished` | S | Unreachable online: sync-in publishes a local-ahead branch before the gate runs (equivalent mutant; dead check) |
| C02, C02b, C03, C04, C06 | contracts.ts:76, 79, 83, 73 | Non-goals / Problem optional; zero ACs; duplicate AC ids; any Disposition | S | Briefs missing required sections reach human approval → `contracts.rejects` |
| C08, C09, C10 | contracts.ts:100, 102, 98 | empty claim/cite; duplicate `E<n>`; zero rows | S | Evidence table shape unenforced → same |
| C14, C15 | contracts.ts:119 | fact cites unknown `E9`; fact answered by human | S | Decisions cite evidence that does not exist → same |
| C20 | contracts.ts:131 | backslash cite path accepted | S | `src\app.ts:1` accepted on Windows → same |
| C23, C24, C25 | contracts.ts:140, 141, 143 | absolute / backslash scope; `./**` counts as literal | S | **`./**` covers the repo root** and passes the scope gate → same |
| C27, C28, C30, C38 | contracts.ts:151, 155, 162 | >5 tasks in xs/s; no `[AC]`; no check; no `T<n>` | S | Tasks with no proof obligation pass plan → same |
| C37 | contracts.ts:13 | `keySchema` accepts any string | S | `adlc next ../x` reaches git refs and lock paths → same + `usage.errors-carry-next` |
| T05 | tracker/markdown.ts:27 | `blocked-by:` body line hashed | S | Editing blockers triggers scope-change → same |
| N01, N02, N03, N09 | session.ts:23, 77, 79, 21 | unknown schema version; key ≠ ticket.ref; state/wait mismatch; unknown keys | S | A v2 or hand-edited session file is read as valid → `trust-boundaries.valid-base…` |
| V03–V06, V08, V09 | config.ts:37, 90, 96, 102, 91, 33 | `requires` range; unknown check/fallback/template; `..` tasks path; unknown keys | S | Mis-typed `adlc.yaml` accepted; `plan.tasks` escapes the repo → same |
| V07 | config.ts:135 | `env.root` inside the repo accepted | S | Worktree created inside the repository → same |
| L1, L2, L3, L5 | git.ts:156, 190, 172, 164 | lock not exclusive; released without token check; dead pid never evicted; live pid evicted | S | Two writers interleave; a crash blocks the key for 30 s then exit 5 forever (M2 names `lock.live-pid-not-evicted`) → `lock.exclusive-dead-pid-evicted-token-owned` |
| G03, G04, G05 | git.ts:99, 57, 58 | `update-ref` without CAS; push `--force`; start without expect-absent lease | S | A force push rewrites another clone's session (M2 `race.*`) → `claim-and-publish.fences` |
| A05, A06 | claim.ts:55, 29 | non-holder may write; pending commits published without claim check | S | Another clone id writes and publishes (M2) → same |
| N05, N06, N08 | session.ts:125, 134, 144 | drop `session.moved` ×2 and holder/epoch check in `writeSession` | S | Lost update under concurrent writers. Needs a second process or fault injection; N06 is shadowed by A05 in one process. **No test supplied**; M2 `race.stale-holder-push-parked`, `crash.commit-then-kill-before-push` must cover them |
| N04; T06, T07 | session.ts:109; tracker/markdown.ts:54, 90 | session/ticket key differs from its path; edit of a missing ticket creates it | S | Mis-filed records are trusted → `keys.match-paths` |
| P02, P03 | proof.ts:61, 75 | empty selection passes; proof runs outside the session worktree | S | `adlc proof` with nothing selected exits 0 (spec: "never a pass") → `proof.none-and-wrong-cwd-refused` |
| P04a, P04b | proof.ts:123 | drop dirty-before; drop dirty-after | S | A check that cleans (or dirties) the tree records a gate row for code that was never committed → `proof.diagnostic` |
| P06, P10 | proof.ts:39; cli.ts:154 | red row counts as fresh; failed proof exits 0 | S | **A failing check satisfies the build gate** → `proof.row-never-satisfies-gate` |
| P11 | proof.ts:106 | timed-out check records exit 0 | S | A hung check is recorded as a pass → same |
| P09 | proof.ts:53 | machine labels ignored | S | Row from the wrong machine counts (M3 `verify.machine-labels`) → same |
| X01, X02 | cli.ts:52, 59 | unknown command / extra positionals accepted | S | `adlc nonsense t-1` exits 0 and prints the session → `usage.errors-carry-next` |

## Missing tests (ready to paste; long lines, run `npm run fmt` after pasting)

The trailing `/* IDs */` name the mutants each line kills. 30 tests, all green on `c6e1248`.

```ts
// ---- unit: paste into test/contracts.test.ts (merge these imports with the existing ones)
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { setTimeout as sleep } from 'node:timers/promises'; import { parse } from 'yaml'; import { expect, test } from 'vite-plus/test'; import { brief, cite, decisions, evidence, keySchema, scope, tasks } from '../src/contracts.js';
import { configSchema, worktreePath } from '../src/config.js'; import { lock, type Git } from '../src/git.js'; import { sessionSchema } from '../src/session.js'; import { revision, type Ticket } from '../src/tracker/markdown.js'; import { briefText } from './helpers/repo.js';
test('contracts.rejects', () => { const edits = [['Non-goals: Network\n', ''], ['Problem: Old greeting\n', ''], ['AC1: `src/app.ts` exports `hello`\n', ''], ['Size: xs', 'AC1: `dup`\nSize: xs'], ['proceed', 'maybe']] as const; for (const [from, to] of edits) expect(() => brief(briefText.replace(from, to))).toThrow(); /* C02 C02b C03 C04 C06 */ const row = 'E1 | Fact | src/app.ts:1 | verified';
  for (const text of ['', 'E1 | | src/app.ts:1 | verified', 'E1 | Fact | | verified', `${row}\n${row}`]) expect(() => evidence(text)).toThrow(); /* C10 C08 C09 */ for (const d of ['by: agent cite: E9', 'by: human cite: E1']) expect(() => decisions(`D1 (fact) Q: Entry? A: app. ${d}`, ['E1'], [])).toThrow(); /* C14 C15 */ expect(cite('src\\app.ts:1')).toBeNull(); /* C20 */
  for (const glob of ['/src/**', 'src\\x/lib/**', './**']) expect(() => scope([glob])).toThrow(); /* C23 C24 C25 */ for (const key of ['../bad', 't-0', 't-1/../x']) expect(keySchema.safeParse(key).success).toBe(false); /* C37 */ const six = Array.from({ length: 6 }, (_, i) => `- [ ] T${i + 1} Work [AC1] (check: unit)`).join('\n');
  expect(() => tasks(six, ['AC1'], ['unit'], 'xs')).toThrow(); /* C27 */ expect(tasks(six, ['AC1'], ['unit'], 'm').rows).toHaveLength(6); for (const t of ['- [ ] T1 Work (check: unit)', '- [ ] T1 Work [AC1]', '- [ ] Work [AC1] (check: unit)']) expect(() => tasks(t, [], ['unit'], 'xs')).toThrow(); /* C28 C30 C38 */
  const t = { title: 'T', kind: 'change', body: 'Request\nblocked-by: #9' } as Ticket; /* T05 */ expect(revision({ ...t, body: 'Request\nblocked-by: #9, #11' })).toBe(revision(t)); expect(revision({ ...t, body: 'Other request' })).not.toBe(revision(t)); });
test('trust-boundaries.valid-base-then-one-bad-field', () => { const sha = 'a'.repeat(40), at = '2026-01-01T00:00:00.000Z';
  const valid = { adlc: 1, key: 't-1', ticket: { ref: 't-1', kind: 'change', rev: `sha256:${'a'.repeat(64)}` }, base: { branch: 'main', sha }, stage: 'gather', state: 'running', wait: null, human: ['merge'], claim: { holder: 'box/0000', epoch: 1, at }, brief_hash: null, scope: [], gates: {}, rounds: { repair: 0, plan: 0, cap: 2, rung: 0, red: {} }, proof: {}, review: null, findings: [] };
  expect(sessionSchema.safeParse(valid).success).toBe(true); for (const bad of [{ adlc: 2 }, { ticket: { ...valid.ticket, ref: 't-2' } }, { state: 'awaiting-human' }, { wait: { reason: 'reserved', q: ['Q?'], at } }, { extra: 1 }]) expect(sessionSchema.safeParse({ ...valid, ...bad }).success).toBe(false); /* N01 N02 N03 N03 N09 */ const base = parse(readFileSync('adlc.yaml', 'utf8'));
  expect(configSchema.safeParse(base).success).toBe(true); const edits: ((c: any) => unknown)[] = [(c) => (c.requires = '^1.0.0'), (c) => (c.verify.profiles.code = ['nope']), (c) => (c.verify.fallback = 'nope'), (c) => (c.plan.tasks = 'openspec/{sha}/tasks.md'), (c) => (c.plan.tasks = 'a/../../tasks.md'), (c) => (c.extra = true)];
  for (const edit of edits) { const c = structuredClone(base); edit(c); expect(configSchema.safeParse(c).success).toBe(false); } /* V03 V04 V08 V05 V06 V09 */ expect(() => worktreePath(configSchema.parse({ ...base, env: { ...base.env, root: 'wt/{key}' } }), 't-1', process.cwd())).toThrow(); /* V07 */ });
test('lock.exclusive-dead-pid-evicted-token-owned', async () => { const git = { common: mkdtempSync(join(tmpdir(), 'adlc-lock-')) } as Git, path = join(git.common, 'adlc/lock/k'), order: string[] = []; const slow = lock(git, 'k', async () => { order.push('a+'); await sleep(400); order.push('a-'); });
  await Promise.all([slow, sleep(100).then(() => lock(git, 'k', async () => void order.push('b')))]); expect(order).toEqual(['a+', 'a-', 'b']); /* L1 L5: exclusive; a live pid is never evicted */ writeFileSync(path, '4999999 dead'); expect(await lock(git, 'k', async () => 'ran')).toBe('ran'); /* L3: a dead pid is evicted */
  await lock(git, 'k', async () => writeFileSync(path, `${process.pid} foreign`)); expect(readFileSync(path, 'utf8')).toBe(`${process.pid} foreign`); /* L2: only the token holder deletes */ });
// ---- e2e: paste into test/m1.test.ts (merge these imports with the existing ones)
import { mkdir, writeFile, readFile } from 'node:fs/promises'; import { join } from 'node:path'; import { stringify } from 'yaml'; import { expect, test } from 'vite-plus/test'; import { repository } from '../src/git.js'; import { repo, started, toStage, built, briefText, type Repo } from './helpers/repo.js';
const node = process.execPath, waitArgs = ['wait', 't-1', '--reason', 'reserved', '-q', 'Which outcome?'];
const row = (n: number, cite = 'src/app.ts:1', status = 'verified') => `E${n} | Fact ${n} | ${cite} | ${status}`;
const rows = (n: number) => ({ evidence: Array.from({ length: n }, (_, i) => row(i + 1)).join('\n') });
const mBrief = briefText.replace('Size: xs', 'Size: m').replace('Old greeting', 'Old (H1)');
const id = (result: { problems: { id: string }[] }) => result.problems[0]?.id;
async function planTasks(r: Repo, at: string) { await mkdir(join(at, 'openspec/changes/t-1'), { recursive: true }); await writeFile(join(at, 'openspec/changes/t-1/tasks.md'), '- [ ] T1 Change greeting [AC1] (check: unit)\n'); await r.commit(at); return r.submit('t-1', { scope: ['src/**'] }, at); }
test.concurrent('ticket.blocker-refused-at-start-and-mid-session', async () => { /* A03 S04 */ const r = await repo(), at = await toStage(r, 'gather'); await r.run(['ticket', 'new', 'dependency', '--size', 'xs']); await r.run(['ticket', 'new', 'dependent', '--size', 'xs', '--blocked-by', 't-2']); expect(id(await r.run(['start', 't-3']))).toBe('start.blocked');
  expect(await r.git(['ls-remote', '--heads', 'origin', 'adlc/t-3'])).toBe(''); expect((await r.run(['ticket', 'edit', 't-1', '--blocked-by', 't-2'])).ok).toBe(true); expect(id(await r.submit('t-1', rows(1), at))).toBe('ticket.blocked'); });
test.concurrent('gather-grill.cites-resolve-and-contradiction-regresses', async () => { /* S06 S07 S16 S18 */ const r = await repo(), at = await toStage(r, 'gather'); for (const cite of ['src/missing.ts:1', 'nonsense']) expect(id(await r.submit('t-1', { evidence: row(1, cite) }, at))).toBe('gather.cite');
  const no = await r.submit('t-1', { evidence: row(1, 'src/app.ts:1', 'contradicts-brief') }, at); expect([id(no), no.next.cmd.includes('office-hours --kind material')]).toEqual(['gather.contradiction', true]); expect((await r.submit('t-1', rows(1), at)).data.stage).toBe('grill');
  expect(id(await r.submit('t-1', { decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: src/app.ts:999' }, at))).toBe('grill.cite'); });
test.concurrent('wait.blocks-work-until-answered', async () => { /* S54 S56 S08 S55 X11 S47 */ const r = await repo(), at = await toStage(r, 'gather'); for (const args of [['--reason', 'stuck', '-q', 'Help'], ['--reason', 'reserved']]) expect(id(await r.run(['wait', 't-1', ...args], at))).toBe('wait.input'); expect((await r.session(at)).meta.wait).toBeNull();
  expect((await r.run(waitArgs, at)).code).toBe(4); const advance = await r.submit('t-1', rows(1), at); expect([advance.code, id(advance)]).toEqual([4, 'human.wait']); expect(id(await r.run(waitArgs, at))).toBe('wait.active'); expect((await r.run(['next', 't-1'], at)).code).toBe(4); expect(id(await r.run(['approve', 't-1'], at))).toBe('approve.answer');
  expect((await r.session(at)).meta.stage).toBe('gather'); });
test.concurrent('approve.brief-preconditions', async () => { /* S12 S48 S49 */ const r = await repo(), at = await started(r); expect(id(await r.submit('t-1', { brief: mBrief }, at))).toBe('brief.ml-needs-H'); await r.submit('t-1', { brief: briefText.replace('proceed', 'defer') }, at); expect(id(await r.run(['approve', 't-1', '--no'], at))).toBe('approve.no-answer');
  expect(id(await r.run(['approve', 't-1'], at))).toBe('brief.disposition'); const s = (await r.session(at)).meta; expect([s.stage, s.brief_hash]).toEqual(['office-hours', null]); });
test.concurrent('size-m.needs-three-rows-and-cold-read', async () => { /* S14 S22 */ const r = await repo(), at = await started(r); await r.run(waitArgs, at); expect((await r.run(['approve', 't-1', '-m', 'Greeting is stale'], at)).ok).toBe(true); expect((await r.submit('t-1', { brief: mBrief }, at)).code).toBe(4); expect((await r.run(['approve', 't-1'], at)).ok).toBe(true);
  expect(id(await r.submit('t-1', rows(2), at))).toBe('gather.depth'); expect((await r.submit('t-1', rows(3), at)).ok).toBe(true); expect((await r.submit('t-1', { decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: E1' }, at)).ok).toBe(true); expect(id(await planTasks(r, at))).toBe('plan.review'); });
test.concurrent.each([['plan.validate', (c: Repo['config']) => void (c.plan.validate = [node, '-e', 'process.exit(1)'])], ['policy', (c: Repo['config']) => void (c.human = ['merge', 'plan'])]])('plan.gate-refuses: %s', async (problem, edit) => { /* S21 S36 */ const r = await repo(); edit(r.config); await writeFile(join(r.cwd, 'adlc.yaml'), stringify(r.config)); await r.commit(r.cwd);
  const at = await toStage(r, 'plan'), gate = await planTasks(r, at), s = (await r.session(at)).meta; expect([id(gate), s.stage, s.wait?.reason ?? null]).toEqual([problem, 'plan', problem === 'policy' ? 'policy' : null]); if (problem === 'policy') expect((await r.run(['approve', 't-1'], at)).data.stage).toBe('build'); });
const reprove = async (r: Repo, at: string) => { await r.commit(at); await r.run(['proof', 't-1', 'unit'], at); };
test.concurrent.each<[string, string, (r: Repo, at: string) => Promise<unknown>]>([ ['uncommitted work', 'build.dirty', (_r, at) => writeFile(join(at, 'src/wip.ts'), 'x\n')], /* S23 */ ['unticked task', 'build.tasks', async (r, at) => { const p = join(at, 'openspec/changes/t-1/tasks.md'); await writeFile(p, (await readFile(p, 'utf8')).replace('- [x]', '- [ ]')); await r.commit(at); }], /* S24 */
  ['four files in xs', 'build.size', async (r, at) => { for (const f of ['a', 'b', 'c']) await writeFile(join(at, `src/${f}.ts`), 'x\n'); await reprove(r, at); }], /* S29 */ ['binary file', 'build.size', async (r, at) => { await writeFile(join(at, 'src/blob.bin'), Buffer.from([0, 255, 0, 1])); await reprove(r, at); }], /* S30 */
  ['evidence ticket with product diff', 'build.empty-diff', (r, at) => r.session(at, (d) => void (d.meta.ticket.kind = 'evidence'))], /* S32 */ ])('build.refuses: %s', async (_name, problem, mess) => { const r = await repo(), at = await toStage(r, 'build'); expect((await built(r, at)).ok).toBe(true); await mess(r, at); expect(id(await r.run(['advance', 't-1'], at))).toBe(problem); });
test.concurrent('advance.stops-at-verify', async () => { /* S10 S09 */ const r = await repo(), at = await toStage(r, 'build'); await built(r, at); expect(id(await r.submit('t-1', { scope: ['src/**'] }, at))).toBe('build.input'); expect((await r.run(['advance', 't-1'], at)).ok).toBe(true); expect(id(await r.run(['advance', 't-1'], at))).toBe('milestone.boundary');
  expect((await r.session(at)).meta.stage).toBe('verify'); });
test.concurrent('regress.input-and-forward-refused', async () => { /* S37 S38 */ const r = await repo(), at = await toStage(r, 'gather'); const regress = (target: string, kind: string) => r.run(['regress', 't-1', target, '--kind', kind, '--reason', 'x'], at);
  expect([id(await regress('build', 'material')), id(await regress('gather', 'narrow')), id(await regress('plan', 'material'))]).toEqual(['regress.input', 'regress.input', 'regress.forward']); expect((await r.session(at)).meta.stage).toBe('gather'); });
test.concurrent('rounds.repair-cap-sets-stuck', async () => { /* S44 (M3 also names review.repair-two-rounds-then-stuck) */ const r = await repo(), at = await toStage(r, 'build'); const narrow = () => r.run(['regress', 't-1', 'build', '--kind', 'narrow', '--reason', 'x'], at); expect([(await narrow()).code, (await narrow()).code, (await narrow()).code]).toEqual([0, 0, 4]);
  expect((await r.session(at)).meta.wait?.reason).toBe('stuck'); expect((await r.run(['approve', 't-1', '-m', 'Try X'], at)).data.rounds.cap).toBe(3); });
test.concurrent('scope-change.no-restores-and-yes-regresses-to-grill', async () => { /* S53 S52 */ const r = await repo(), at = await toStage(r, 'build'); await r.session(at, (d) => void (d.body = d.body.replace('Old greeting', 'Changed intent'))); expect((await r.run(['next', 't-1'], at)).code).toBe(4); expect((await r.run(['approve', 't-1', '--no', '-m', 'Keep the Brief'], at)).ok).toBe(true);
  expect((await r.session(at)).body).toContain('Old greeting'); expect((await r.run(['next', 't-1'], at)).code).toBe(0); await r.run(['ticket', 'edit', 't-1', '--title', 'Different outcome']); expect((await r.run(['next', 't-1'], at)).code).toBe(4); expect((await r.run(['approve', 't-1'], at)).ok).toBe(true); const s = (await r.session(at)).meta;
  expect([s.stage, Object.keys(s.gates)]).toEqual(['grill', ['office-hours', 'gather']]); });
test.concurrent('proof.none-and-wrong-cwd-refused', async () => { /* P02 P03 */ const r = await repo(), at = await started(r); expect(id(await r.run(['proof', 't-1'], at))).toBe('proof.none'); expect(id(await r.run(['proof', 't-1', 'unit']))).toBe('proof.cwd'); expect((await r.session(at)).meta.proof).toEqual({}); });
test.concurrent.each([['check cleans a dirty tree', "require('fs').unlinkSync('junk')", true], ['check leaves files behind', "require('fs').writeFileSync('junk','x')", false]])('proof.diagnostic: %s', async (_name, script, dirtyBefore) => { /* P04a P04b */ const r = await repo({ unit: { run: [node, '-e', script] } }), at = await started(r); if (dirtyBefore) await writeFile(join(at, 'junk'), 'x');
  const result = await r.run(['proof', 't-1', 'unit'], at); expect([result.code, result.data.diagnostic]).toEqual([3, true]); expect((await r.session(at)).meta.proof).toEqual({}); });
test.concurrent.each([ ['red', { run: [node, '-e', 'process.exit(1)'] }, 1], /* P06 P10 */ ['timed out', { run: [node, '-e', 'setTimeout(() => {}, 60000)'], timeout: 1 }, 1], /* P11 */ ['wrong machine', { run: [node, '-e', 'process.exit(0)'], machines: ['gpu'] }, 0], /* P09 (M3 also names verify.machine-labels) */ ])('proof.row-never-satisfies-gate: %s', async (_name, check, exit) => {
  const r = await repo({ unit: check }), at = await toStage(r, 'build'), proof = await built(r, at); expect([proof.code, proof.data.rows.unit.exit]).toEqual([exit ? 3 : 0, exit]); expect(id(await r.run(['advance', 't-1'], at))).toBe('proof.stale'); });
test.concurrent('claim-and-publish.fences', async () => { /* G03 G04 A05 G05 A06 */ const r = await repo(), at = await started(r), git = await repository(at); const tip = () => r.git(['ls-remote', 'origin', 'refs/heads/adlc/t-1']), remote = await tip(), base = await r.git(['rev-parse', 'origin/main']); await expect(git.update('adlc/t-1', base, base)).rejects.toThrow(); /* CAS on the old tip */
  expect((await git.push(base, 'adlc/t-1')).code).not.toBe(0); /* a rewind is never forced */ await r.git(['config', 'adlc.id', 'other/0000']); expect(id(await r.run(waitArgs, at))).toBe('claim.held'); await r.git(['commit', '--allow-empty', '-m', 'local only'], at);
  expect((await git.push(await r.git(['rev-parse', 'HEAD'], at), 'adlc/t-1', true)).code).not.toBe(0); /* start expects an absent ref */ const lost = await r.run(waitArgs, at); expect([lost.code, id(lost), await tip()]).toEqual([5, 'claim.lost', remote]); });
test.concurrent('keys.match-paths', async () => { /* T07 N04 T06 */ const r = await repo(), at = await started(r); expect(id(await r.run(['ticket', 'edit', 't-9', '--title', 'Ghost']))).toBe('ticket.missing'); await r.session(at, (d) => void (d.meta.key = d.meta.ticket.ref = 't-2')); expect(id(await r.run(['next', 't-1'], at))).toBe('session.key');
  await r.git(['checkout', '-q', '-b', 'tk', 'origin/adlc/tickets']); await r.git(['mv', 'tickets/t-1.md', 'tickets/t-7.md']); await r.git(['commit', '-qm', 'rename']); await r.git(['push', '-q', 'origin', 'HEAD:adlc/tickets']); expect(id(await r.run(['status']))).toBe('ticket.key'); });
test.concurrent.each([['unknown command with a key', ['nonsense', 't-1'], 'usage'], ['extra positional', ['next', 't-1', 'extra'], 'usage.args'], ['malformed key', ['next', 'nope'], 'input.invalid']])('usage.errors-carry-next: %s', async (_name, args, problem) => { /* X01 X02 C37 */ const r = await repo(), at = await started(r), result = await r.run(args, at);
  expect([result.code, id(result), result.next.cmd.length > 0]).toEqual([2, problem, true]); });
```

## Tests that pass for the wrong reason

- `trust-boundaries.reject-unknown-schema`: all four objects are rejected for *missing fields*, not for the field under test; N01, C37, V03 survive it. Start from a valid object and change one field.
- `contracts.cites` case `C:\secret:1`: rejected by the `path:line` regex (two colons), never reaching the backslash guard (C20).
- `proof.dirty-is-diagnostic`: the untracked file is there before and after, so either flag alone keeps it green (P04a, P04b).
- `json.every-nonzero-exit-has-next-cmd: usage`: `adlc nonsense` still exits 2 with the command guard removed, because the missing key fails `keySchema` (X01).
- `json…: external`: exit 7 comes from the catch-all "string error code → 7" mapping of `ENOENT`; `next.cmd` is the default `adlc --help`, which the `length > 0` assertion accepts although it does not fix a missing tool.
- `proof.only-named-checks`, `proof.head-moved-is-diagnostic`, `json…: conflict`: they do kill P01, P04c, A04, but only through a crash or a later guard, not the guard they name.
- Exit-code-only assertions (`brief.ml-needs-H`, `gather.cite-out-of-range-refused`, `start.unsized-refused`, `plan.ac-uncovered-refused`, `scope.root-glob-refused`): any other refusal with the same code passes. Assert `problems[0].id`.

## Tests that only mirror the implementation

- `budget.module: *`: per-module caps restate today's line counts plus headroom; they are not in DESIGN §11/§12.
- `contracts.sections`: round-trips `putSection` → `section`; a symmetric bug in both is invisible.
- `helpers/repo.ts` `session()` reads and rewrites the file with `src/session.ts` `readSession`/`serialize`, so tamper tests cannot see a serialisation or schema bug.
- `layers.imports` table duplicates the layer map by hand (acceptable, but it is a second copy of the spec).
- `ticket-rev.kind` (parametrised) and `ticket-rev.kind-flip` are the same scenario twice.

## Slow tests (> 2 s)

All 37 tests in `test/m1.test.ts`: 3–47 s each at the default `maxConcurrency` of 5 (file 158 s; `loop.xs-to-build` 47 s, `proof.freshness` 45 s, the ten build-stage tests 29–35 s). The other three files take under 1 s in total. Causes: every test creates its own bare origin and clone and replays the stages from office-hours (`toStage`); each CLI call is a cold Node start plus a `git fetch` and many git child processes, slow on Windows; the first test also pays build + `npm pack` + install. `--maxConcurrency=24` cuts the suite to 84 s on 20 cores.

## Flakiness

- 3 default runs: 76/76 each; no assertion-level flake in about 90 full-suite runs.
- Timeouts under load: two full runs at `--maxConcurrency=24` failed `loop.xs-to-build`, `proof.freshness`, `grill.intent-without-H-refused` with `Test timed out in 120000ms` after the machine had slowed (suite 84 s → 180 s); both were green on rerun. The 120 s limit leaves about 2.5× headroom over the slowest test on an idle machine, which a loaded Windows CI runner can exhaust.

## Defects found while writing the tests

- `config.ts:96`: the unknown-template check rejects any `{…}` in a config string, so a check such as `node -e "fs.rmSync(p,{force:true})"` makes every command exit 2 (`Unknown template`).
- `stages.ts:323` `build.unpublished` cannot fire while online (see S34).
- `test/proc.test.ts:7` calls `mkdtempSync` under `ADLC_TEST_TMPDIR` at import time without creating it; with a not-yet-existing directory (the documented override) the file fails to load unless another file created it first.
