# ADR 0037: Structural enforcement (R69)

Status: implemented; full-run and focused closure evidence recorded below. R62's signed authority,
explicit unsigned accident profile and R65's fast iteration / single final full run remain.

## Authority belongs to Git history and the host

`land` (including its completion shortcut) and the protected base-run `doctor --ci` reconstruct
the base's first-parent history. The first snapshot with schema-valid signed policy and an
allowed-signers file is the owner's bootstrap trust root. Earlier setup commits are outside
the chain; install host protection immediately afterwards. Every later first-parent transition
requires a verified merge tag over its exact tree, bound to its predecessor and verified with
that predecessor's committed configuration and signer file. Squash and merge commit ids may
differ from the approved candidate. A later signed merge cannot explain an earlier direct
write. Refusal identifies the offending commit and last verified point; NEXT inspects the
history so the owner can restore the base and submit the change through a signed merge.
There is no writable local verified-point cache. Configuration/signer snapshots are batched
through the existing Git snapshot reader. Missing/replaced historical tags fail closed;
keep approval tags, including when restoring an old tree. Host protection prevents force
rewrites of the bootstrap ancestry; this is not an external transparency log.

Every candidate changing a protected path, `adlc.yaml` or `.adlc/allowed_signers` requires
the exact signed merge tree even when `human.unsigned` is true. The prior base keys authorize
signer rotation. Repair state, session gates and local markers supply no exception. CI at
the base tip relies on its verified historical merge instead of asking for a second approval
against itself. Ordinary PR candidates still require merge approval, including empty diffs.
The explicit unsigned profile retains its existing human manual-merge fallback and cannot
authenticate ordinary product history before signing is installed.

The forgeable repair-marker protocol is deleted. On malformed published YAML/schema only,
pre-commit derives the repair from the actual base and staged Git tree: exactly `adlc.yaml`,
schema-valid replacement, no extra staged file. That ordinary commit is permitted; hook
skipping is always denied by PreToolUse. The commit is a proposal, never a merge grant.
Malformed base policy still cannot authorize CI/land; an owner restores valid published
policy before landing. No claim is made that raw local Git writes can be prevented.

## Host audit

Doctor uses read-only `gh api` requests to prove PR-only base updates and that the base
witness is required. Classic protection must require PR reviews, enforce for admins, and
have no users/teams/apps in bypass allowances. Alternatively an effective pull-request rule
must refer to an active ruleset with an explicitly empty bypass list. Signed unattended
landing additionally checks the existing repository/ref/workflow binding and the source
workflow ruleset's bypass actors. A ruleset-only host supplies required check contexts and strictness from effective branch rules. Absent protection is a gap; unreadable metadata (including an unavailable/non-hosted repository) is unknown
with its API reason, never a warning that can appear ready. Signed/unattended land shares
these checks. README gives the corresponding Settings/Rules setup steps.

API shapes were checked against primary documentation:
[branch protection](https://docs.github.com/en/rest/branches/branch-protection) and
[effective branch rules and ruleset details](https://docs.github.com/en/rest/repos/rules).
This pass uses local bare origins and `gh` stubs, not live hosted enforcement.

## Accident guards and review dispositions

| Spark finding | Disposition |
|---|---|
| Major 1, base push variants | Data-only prefix/global-flag rows, refspec terminators and implicit quiet/push-option forms; signed history and host protection are the enforcement |
| Major 2, glued `commit -nm` | Data-only short-option deny, with quoted commit-message positive control |
| Major 3, forged repair marker | Delete marker reader/writer; ordinary scoped repair, unconditional no-verify deny; protected signed tree at CI/land |
| Major 4, `gh api` writes | Data denies modifying methods and field-implied POST; read-only API control remains allowed |
| Minor 5, forged complete-record status | Documented unsigned-profile limitation; no extra status signature walk or tracker-to-approval layer inversion. Completion display/dependency hints are not merge authority; signed base-chain verification and host PR-only rules catch publication |
| Minor 6, named environment prints | Bare `printenv` dumps denied; named reads allowed. `env` pipes remain conservative except ADLC_AGENT self-inspection |
| Minor 7, secret-file gaps | Data covers `prod.env` and `.env2`, retaining example/sample/template controls. Script dump detection skipped: another parser would not enforce isolation |
| Minor 8, loaded timing | Keep the 300 ms threshold and median measurement; serialize this task's full run and report observed timing, with no claim that other foreground workloads are absent |
| Nit 9, self-check inconsistency | Both named `printenv ADLC_AGENT` and `env \| grep ADLC_AGENT` permitted |
| Nit 10, missing controls | Named HOME/self-check, conservative PATH pipe, ordinary wrappers and read-only API controls in R69 regression |

DESIGN sections 7, 9, 10 and 15 now distinguish local accident guards from signatures,
land, protected base CI and host enforcement. An agent with local write access can edit
hooks/markers/records/refs, run scripts or raw API calls, and forge unsigned status. It
cannot create a trusted signature without the isolated key; host rules block direct base
writes and land/CI reject unexplained signed history or unsigned protected trees. An agent
holding the human key, admin token or a modified trusted verifier remains outside isolation.

## Simplification and budget

Move 17 static command descriptors, their fixed flag definitions and static routing policy
to shipped `templates/commands.json`, reached by the pure `commandInfo` helper. Ordered stage/reason vocabularies also move to shipped data; their key types preserve the literal unions. Dynamic
configuration and handlers remain in their owning modules. Delete repair state instead of
adding another local token. No dependency, command, problem id, layer or total cap added.

After formatting, runtime is **5,405 / 5,420** nonblank lines (baseline 5,419).
Measured rounded module caps: approval 160 -> 200 (base-history verifier), github 250 -> 320
(host PR-only/no-bypass audit), claim 280 -> 260, host 220 -> 210, stages 590 -> 560,
status 410 -> 400, tracker/index 80 -> 70, land 380 -> 370, contracts 440 -> 420. Other module ceilings remain unchanged.

## Verification ledger

Red before production edits: R69 literal variants, named environment prints, forged repair
marker, unsigned protected tree, signed squash history and the stronger doctor audit all
failed against the old implementation. The legitimate signed candidate and squash controls
then passed; raw base advances and a later signature still refused. Existing malformed-base
repair assertions were updated to require ordinary commits and retain extra-staged-file
refusal. Historical legacy-session setup moves into the initial signed bootstrap fixture,
so its cleanup test no longer introduces an unexplained base write.

Two additional edges were observed red and fixed during verification: the human merge
approval shortcut now rechecks base history before signing/merging, and an effective rule
without a readable source ruleset id is unknown with the reason (not a guessed gap).
Bootstrap trust alone also cannot authorize an empty PR candidate; its regression was
observed red/green before the full run.

One full foreground `npm test` ran with two workers, default and JSON reporters. The npm
command output confirms the worker/concurrency/report flags arrived. It completed **84
files / 1,110 cases in 3,766.87 s: 1,104 passed, five failed, one deliberate live-GitHub
skip**. This original full run is retained as failed; there was no second full run.

| Full-run failure | Resolution and current-tree proof |
|---|---|
| `R69.approve: the shared merge finalizer rejects unexplained base history` | The full runner's packed CLI preceded the newly found finalizer guard. A real raw base push followed by approve initially merged (observed red); the shared finalizer now rechecks history before the first signature/merge write. Isolated green and final focused green; the ordinary signed merge also passes. |
| `R69.host: a missing ruleset source is unknown...` | The full worker had loaded the pre-fix reader. Its old gap classification was independently observed red. Missing source metadata now returns `land.protection-unreadable` with a reason. Isolated and final focused green. |
| `hook.grouped-agent-cannot-self-approve-a-real-human-stop` | Old assertion expected the literal env-prefixed approval to pass the hook. R69 correctly denies it. Update to exit 2, retaining the actual agent CLI refusal, unchanged HEAD/human stop and real human approval control. |
| `hook.is-an-accident-guard: environment changes, wrappers and review names are not authority` | Old assertion expected a literal global-flag base push to pass. Keep every row and expect 2 for that push; env/review advisory controls remain 0. |
| `witness.needs-a-protected-pull_request_target-workflow-that-runs-doctor-ci` | The old positive host fixture specified only status contexts. Supply admin-enforced PR-only protection; retain every workflow-negative assertion. |

Final focused closure: **17/17 passed**, five files, **245.54 s**. Filtered skips in this
run are not proof. `adlc-r69-full.json`, `adlc-r69-final-focused.json` and the isolated
`adlc-r69-approve-{red,green}.json` reports are retained under the Windows temp directory.
`adlc-r69-case-audit.json` matches every original failure by file and full test name to
an observed passing follow-up: **1,109 unique passing cases, one deliberate live skip,
zero unresolved cases**, combining the full run and focused closure. This is not a claim
that a second whole-suite run was green.

The full run passed the unchanged latency gates: post-edit median **284 ms**, pre-tool
median **299 ms**, both against **300 ms**; status over 100 branches **1,462 ms** with
five Git invocations. These are observed medians, not worst-case or quiet-machine promises.

The source changed after full-run startup only for the two diagnosed edges above; their
current-tree paths, positive signed merge and hook controls are covered by the focused
closure. No historical test case is pruned; the R65 mutation-pruning campaign is outside
this change. Independent review, live GitHub, Linux/macOS and Node 24 are not claimed.
Every task command runs in the foreground and is awaited; identity/key-capable commands
use the requested scratch HOME/USERPROFILE/GIT_CONFIG_GLOBAL, with fixture-specific
isolated configuration retained by the existing harness. Only task-owned files are
staged, never `.agents/`, `.claude/` or the benchmark report. No project-remote push is performed; fixture pushes target local bare origins only.

Final contributor checks passed on the committed candidate: `check` (no warnings), `lint`,
`typecheck`, the **386/386** fast lane, build/prepack, generated command-table `--check`,
pack and installed-bin smoke. The installed CLI completed init, ticket, start and next,
reported the signing setup gap and unreadable non-hosted protection, and retained its
fixture at `C:/Users/Jay/AppData/Local/Temp/adlc-packed-X8kDlV`. Both new data files are in
the tarball; there are zero install-time dependencies. The root repository has no local
pre-commit hook; the implementation is committed without skipping hooks.
