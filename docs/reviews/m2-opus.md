# M2 review: protocol correctness, data safety, gate integrity (Opus)

Commit `2adf5e8` (diff `2d495a9..2adf5e8` over `src cards skills adlc.yaml`, plus full `src/`). Reviewed against
DESIGN §2–§6 and §12 rows M2·0/M2, `CODING_STANDARDS.md`, `docs/council/round3-sol.md`.

**Method.** A fresh clone at `2adf5e8` (`npm ci --ignore-scripts`, `npm run build`), driven by hand on Windows 11 /
Node 26 / Git for Windows. Each scenario sets up a bare `origin.git` and three clones `A`, `B`, `C`, each with
`adlc.id` = `<clone>/0000` and `adlc.machine` = `<clone>`. The `adlc.yaml` is the repo's own, with `unit: [node, -e,
'process.exit(0)']`. Below, `adlc` means `node <clone>/dist/cli.js` and `tnew <t> --files <g>` means `adlc ticket new
<t> --size xs --body $'## Verification\n- x' --files <g>`. The harness is in
`…/scratchpad/review-m2-opus-exp/env.sh`. I did not run the repo test suite and modified no file except this one.

## Findings

| ID | Sev | Where | Problem |
|---|---|---|---|
| F1 | major | `src/claim.ts:24-28`, `src/git.ts:158-170` | Sync-in fast-forward moves a checked-out branch under its worktree. The result is a staged reverse diff of the other machine's work, and `take` then says `NEXT: git commit` |
| F2 | major | `src/claim.ts:38,261-265`, `src/session.ts:168,179-189` | A parked local ref is never reset, so the clone is wedged. Every keyed command (including human `approve`/`drop` and `take` of its own claim) exits 5 forever |
| F3 | major | `src/claim.ts:51-59`, `src/status.ts:33` | `drop` keeps the holder, so a dropped session stays "live" for good. It holds a cap slot and blocks admission |
| F4 | major | `src/claim.ts:174-180,244-290` | Cap and admission can be bypassed by `handoff` then `take`: `take` re-checks neither. The admission refusal's NEXT tells the caller to do exactly that |
| F5 | major | `src/tracker/markdown.ts:239-249` + `claim.ts:60-79` | Split children copy the parent's `files`, and the parent stays live. Every child is then refused admission by its own parent |
| F6 | major | `src/claim.ts:146-152` | Start never adopts its own published claim (§3 step 3). A crash or lost ack after the push leaves a NEXT loop with no local ref and no worktree |
| F7 | minor | `src/proc.ts:318-338` | On Windows, `start --spawn` with a missing agent binary exits 0. The claim is published, no worker runs, and the failure shows only in `agent.log` |
| F8 | minor | `src/session.ts:134-178` | Holder writes are not refused on terminal sessions: after a human `drop`, the holder's `proof` still publishes rows |
| F9 | minor | `src/cli.ts:157,192`, `src/claim.ts:276,301-306` | Wrong NEXT or exit after handoff, after handoff without a worktree, after `drop --defer`, and on take-held-by-other under an agent |
| F10 | minor | `src/cli.ts:147` | `split` requires the caller to hold the claim, so the human path "stuck → human runs split" (§4) fails from any other clone |
| F11 | minor | `src/session.ts:213-217` | `pushFirst` throws exit 5 *after* the remote accepted the write when the local ref diverged meanwhile, so it reports failure for a write that landed |
| F12 | minor | `test/m2-protocol.test.ts:48-64` | `race.stale-holder-push-parked` never reaches a rejected push; the start lost-ack path has no test |
| F13 | minor | ADR 0004 / `git.ts:238-240`, `claim.ts:327-361` | Dead code is still counted, and the claim raise includes plumbing that §11 assigns to `git.ts` |

### F1 — fast-forward desynchronises the worktree (major, data safety)
`sync` runs `git update-ref refs/heads/adlc/<k>`, then `git checkout adlc/<k> -- <session file>` only. When the
remote advance contains product commits (machine B worked, then handed back), the branch checked out in A's worktree
moves but its index and files do not. Even a read (`adlc next`) leaves the worktree looking like a staged deletion of B's
work. `take` then refuses with `NEXT: git commit`, and following that NEXT commits the reversal. In this run the
commit was parked rather than published, because `take` parks a diverged local ref when the holder is null. A holder
whose branch is advanced by someone else (any `git push` to `adlc/<k>`) would publish the reversal at its next write.
§3 step 3's "(and the worktree's session file)" is the spec gap behind this.
```
setup s1; (A) tnew one --files 'src/a/**'; (B) adlc start t-1; adlc handoff t-1 -m x
(A) adlc take t-1; cd A.wt/t-1; echo 'export const b=2;' > src/b.ts; git add .; git commit -m w; git push origin HEAD
(A) adlc handoff t-1 -m back
(B) adlc next t-1          → [exit 5] NEXT: adlc take t-1
(B.wt/t-1) git status --short → "D  src/b.ts"     (ls src → app.ts only)
(B) adlc take t-1          → NEXT: git commit  # Commit worktree changes first   [exit 3]
```
Smallest fix: in a fast-forward, when `git.worktree(ref)` exists, run `git -C <wt> merge --ff-only <remote>`. If that
worktree is dirty beyond the session file, refuse with exit 3 and leave the ref alone. Never `update-ref` a branch that
is checked out. Amend §3 step 3 through an ADR.

### F2 — parked clone cannot recover (major, protocol)
After `park`, the local `adlc/<k>` still points at the diverged commit, so every later sync-in diverges again and
re-parks. `take` takes the holder-is-me branch, which calls `sync`, which throws again. That contradicts §3 take step 6
("a diverged local ref is parked first; then attach"). The only way out is a human `take --steal` of one's own claim,
and no NEXT names it. The same applies to the human-approve-vs-holder row of the failure table.
```
setup s1 … B holds t-1 at epoch 3
(B) git remote set-url origin <nowhere>; (B.wt) adlc regress t-1 office-hours --kind material --reason x   [exit 0, local]
(C) adlc drop t-1 --defer --reason pause
(B) git remote set-url origin <origin>
(B) adlc next t-1 | take t-1 | approve t-1 → each: 5 adlc status t-1 | Claim lost; local commits saved in refs/adlc-stale
(B) adlc take t-1 --steal → [exit 0]   (only escape)
```
Smallest fix: in `take`, when the remote tip is not an ancestor of local and local is not an ancestor of the remote
tip, always `park(…, false)` and continue (resume or claim). Call `sync` only when local is strictly ahead. Also give
`claim.lost` the NEXT `adlc take <k>` when the remote holder is this clone.

### F3 — dropped sessions stay live (major, gate integrity)
`liveSessions` and `status` count `holder ≠ null ∧ not merged`. `drop` keeps the holder, as §3 says. So a dropped
session consumes `max_live_sessions` and blocks overlapping admission forever. `status --ready` is then empty, and the
cap refusal gives only `NEXT: adlc status`. Evidence sessions with `state: done` also stay live in `start` (but not in
`status`), so the two disagree once M4 lands.
```
setup s2 1; (A) tnew one --files 'src/a/**'; tnew two --files 'src/b/**'; adlc start t-1
(A) adlc drop t-1 --reason abandon → [exit 0]
(A) adlc status --ready --json     → rows: []
(A) adlc start t-2                 → NEXT: adlc status  # Live session cap reached   [exit 3]
```
Smallest fix: define live as `holder ≠ null ∧ state ∉ {dropped, done} ∧ not merged`, in one shared predicate used by
both `liveSessions` and `status` (ADR plus a §3 wording change).

### F4 — `handoff` + `take` bypass cap and admission (major, gate integrity)
Admission and cap run only in `start`. A released session is not live, so another ticket can be started. Then `take`
re-claims without either check, which leaves two overlapping live sessions, or more live sessions than the cap. The
admission refusal's NEXT (`adlc handoff <other> -m "yield overlapping work"`) points the orchestrator at this exact
bypass. `status` then shows no warning for live-vs-live overlap.
```
setup s5 2; (A) tnew one --files 'src/a/**'; tnew two --files 'src/a/x/**'; tnew three --files 'src/c/**'; adlc start t-1
(B) ADLC_AGENT=1 adlc start t-2  → NEXT: adlc handoff t-1 -m "yield overlapping work"  [exit 3]
(A) ADLC_AGENT=1 adlc handoff t-1 -m y; (B) ADLC_AGENT=1 adlc start t-2 → 0; (A) ADLC_AGENT=1 adlc take t-1 → 0
status: t-2 running B, t-1 running A (overlapping, no warnings)
(A) adlc handoff t-1 -m p; (C) adlc start t-3 → 0; (A) adlc take t-1 → 0  → 3 live with max_live_sessions 2
```
Smallest fix: in `take`, when claiming a released session (not resume, not `--steal`), apply `start`'s cap and
`admission` against the other live sessions; exit 3 on conflict. Change the admission NEXT to `adlc status --ready`
(wait). This needs an ADR, because §3 take has no admission step.

### F5 — split children can never be admitted (major)
`split` copies the parent's metadata, including `files`, into each child (`markdown.ts:239-249`). The parent session
stays live (and with F3, it stays live even when dropped). So `start <child>` always conflicts with the parent. The
acceptance test `split.children-unblock-parent` passes only because it uses human `--allow-overlap`
(`m2-protocol.test.ts:197`); an orchestrator agent cannot use that flag.
```
setup s6; (A) tnew two --files 'src/b/**'; adlc start t-2; (A.wt/t-2) adlc split t-2 --into kidA --into kidB
(B) adlc start t-3 → NEXT: adlc handoff t-2 -m "yield overlapping work"  # Admission conflicts with t-2  [exit 3]
```
Smallest fix: in `admission`, skip a live session whose key is in the incoming ticket's `parent` chain. The parent is
blocked by its children by construction, so it cannot advance in parallel. Alternatively, create children with
`files: []` plus a triage note. Children also copy `sources` and `labels`, so a source dedupe may resolve to the parent.

### F6 — start does not adopt its own claim after a crash or lost ack (major)
§3 step 3: "Rejected → if the remote session names this clone at epoch 1 adopt it". The pre-check at `claim.ts:146`
refuses `start.exists` before reaching that logic. Its NEXT `adlc next t-4` succeeds without a local ref or worktree and
prints `adlc next t-4 --card` again, a loop. `adlc take t-4` does recover, but nothing names it. Holder writes without a
local ref fail with `git.failed` (exit 7).
```
setup s3; (C) tnew four --files 'src/d/**'; adlc start t-4
(C) git worktree remove --force C.wt/t-4; git update-ref -d refs/heads/adlc/t-4      # crash after push
(C) adlc start t-4 → NEXT: adlc next t-4  # Session already exists  [exit 5]
(C) adlc next t-4  → NEXT: adlc next t-4 --card  [exit 0]   (no local ref, no worktree)
(C) adlc take t-4  → [exit 0], worktree created
```
Smallest fix: when `origin/adlc/<k>` names this clone at epoch 1, skip to step 4 (create the ref and worktree, spawn).
Otherwise keep exit 5.

### F7 — missing agent binary on Windows reports success (minor)
cross-spawn hands unresolved commands to `cmd.exe`, so `'spawn'` fires and `start --spawn` exits 0 after the claim is
pushed. The session then sits held with no worker, using a cap slot, with no TTL (§15).
```
machines.B.agent: [definitely-not-a-binary-xyz];  (B) adlc start t-2 --spawn → exit 0
B/.git/adlc/logs/t-2/agent.log: 'definitely-not-a-binary-xyz' is not recognized as an internal or external command
```
Fix: resolve `argv[0]` on `PATH`/`PATHEXT` before step 2 (exit 7, missing tool, NEXT `adlc start <k>` without
`--spawn`). The `start.agent` refusal NEXT `git diff -- adlc.yaml` is also not an action.

### F8 — writes after a human drop (minor)
`drop` keeps the holder and `writeSession` checks only holder and epoch, so the holder's agent keeps publishing.
```
(C) adlc drop t-2 --reason stop        # B holds t-2
(B.wt/t-2) ADLC_AGENT=1 adlc proof t-2 unit → [exit 0]; origin session: state: dropped, proof.unit.exit: 0
```
Fix: `writeSession` refuses `state ∈ {done, dropped}` with exit 3 and NEXT `adlc status --ready`. `sync` could also
refuse non-human commands on terminal sessions.

### F9 — NEXT and exit-code mismatches (minor; §5 "next.cmd runnable as printed")
- `handoff` success: `NEXT: adlc next t-1 --card`. This clone no longer holds the claim, so that command exits 5.
  It should be `adlc status t-1` (`cli.ts:192` reuses `next(doc)`).
- `handoff` after `git worktree remove`: `3 git commit "Commit worktree changes first"` (`claim.ts:301`). With no
  worktree, it should skip the dirty check or say so.
- `drop --defer` succeeds but returns `ok:false, code:4, NEXT adlc approve t-2`. §5 lists drop exits as 0,5,7,8.
- `take` held by another clone under `ADLC_AGENT=1`: `next.cmd` is `adlc take <k> --steal`, a human-only command
  (exit 8). §3 says `ask <holder> to run adlc handoff`.
- Admission refusal NEXT: see F4.

### F10 — `split` only by the holder (minor)
`sync(…, human)` is true only for `approve`/`drop`. `(B) adlc split t-1 --into x` while A holds →
`5 adlc status t-1 claim.held`. §4's stuck row ("Human then runs split or drop") cannot be followed from another
machine. Fix: treat `split` like `drop` (a tracker-only write; it needs no claim).

### F11 — `pushFirst` reports failure after a successful write (minor)
`session.ts:215-216`: if the local ref changed between sync-in and the accepted push (for example, an agent commit in
the same clone during a human `approve`), `park(…, !adopt)` throws exit 5 `claim.lost` even though the remote write
landed. A rerun of `approve` then fails `approve.no-stop`. This is reasoned from code; I did not reproduce it. Fix:
park without refusing, and report success with a warning.

### F12 — test validity (minor)
- `race.stale-holder-push-parked`: A's unpublished commit diverges from B's steal, so `proof` stops at sync-in step 4
  and never pushes. The holder-write path "push rejected → park" (`session.ts:168`) is untested. I exercised it by
  hand (`take --steal` from C during a 5 s `proof` on A → `5 adlc status t-5 claim.lost`, `refs/adlc-stale/t-5/1`),
  and it works.
- `split.children-unblock-parent` hides F5 behind `--allow-overlap`.
- No test covers start lost-ack or adoption (F6), parked-clone recovery (F2), or drop releasing capacity (F3).
- `handoff.push-failed-keeps-claim` asserts `publish.failed`. For a network error §3 expects exit 7 "offline" and an
  unchanged local ref. The test passes because the real fetch succeeds, so it does not exercise the offline branch.

### F13 — ADR 0004 cap raises
- `proc` +20 (detached spawn with log fd, `ADLC_AGENT`): justified.
- `session` +40 (holder versus push-first ordering, park): justified. `park`'s `refuse` flag and `pushFirst`'s
  `adopt` flag exist only for `take`. F2's fix removes the need for `adopt`.
- `claim` +97 over §11 (263 → 360): partly not protocol. `snapshot` (`claim.ts:327-361`, 35 lines) is ref listing
  plus `cat-file --batch`, which §11 assigns to `git.ts`. Placing it in claim hides the real git cost; move it and
  justify the git raise. `workspace`/`attach` (`80-108`) is legitimate. `start`'s three readiness checks
  (`120-144`) duplicate status's preflight list (`status.ts:50-59`); one `readiness(ticket)` returning problems
  would serve both.
- `git` +24: lines `238-240` (evict an empty lock older than 3 s) are dead. `lock` writes the token to a candidate
  before `link`, so the lock file is never empty. `tip`/`show` repeat the same `refsLoaded` guard (`42`, `47-48`).
- `status` +28: the two `session.invalid` catches (`35-38` and `87-97`) can be one. The ranking (`99-117`) is
  required.
- `cli` +18: the `--human` argv filter (`27-33`) works around an option-name clash; renaming `start --human` was not
  considered.

## Verified working
- **Two starters (3 machines, same ticket, concurrent):** A exits 0, while B and C exit 5 with `start.exists` and
  `NEXT adlc next`. One remote branch.
- **Two takers:** B 0 at epoch 2; C 5 `publish.conflict`.
- **Take during proof (steal):** the proof push is rejected, parked at `refs/adlc-stale/<k>/1`, exit 5.
- **Handoff:** a dirty tree is refused (exit 3). Handoff publishes `holder: null` and keeps the epoch.
- **Ticket races:** concurrent `edit` on one ticket gives one 0 and one 5 (`ticket.conflict`). Concurrent `new`
  with the same `--source` from two clones gives one ticket, the other `merged_into`. Renumbering works.
- **Human-only flags:** `--steal`, `--allow-overlap` and `drop` under `ADLC_AGENT=1` all exit 8. Agents cannot
  remove `needs-review` or blockers (`markdown.ts:152-167`).
- **Offline:** `regress` commits locally; `start`, `take`, `handoff`, `approve` and `drop` exit 7.
- **Spawn:** `start --spawn` runs in the worktree with `ADLC_AGENT=1` and logs to `<common>/adlc/logs/<k>/agent.log`.
  argv with `& | " %PATH% ^ $(x)` arrives verbatim, both for a direct binary and through a `.cmd` shim.
- **Usage gate and P0:** the gate refuses before any write. P0 at cap names the lowest-ranked running key.
- **Plumbing:** state commits use a temporary index (staged agent files never enter). Remote writes never use
  `--force` (start uses an empty lease).
- **Lock:** `link`-based exclusive create; the token is checked on delete; live pids are not evicted (test reviewed).
- **Concurrent overlapping starts:** both pass. This is the check-then-push limit §15 documents, not a finding.

## Verdict
**Not ready to release as M2.** The two-starter and two-taker races, push-first fencing, ticket retries and the
human-only fences hold. Admission has three bypasses or deadlocks: F3 (drop never frees), F4 (handoff+take) and F5
(split children). F1 and F2 can wedge a clone or stage the deletion of another machine's work. F3–F5 need small ADRs
because the §3 text itself produces them. Fix F1–F6, then add tests for F2, F3, F4 and F6.
