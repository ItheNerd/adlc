# Sol — council round 2: adversarial cross-critique

Reviewed the brief, the comparative report including all 19 questions, and all three round-1 proposals. References below identify proposal sections and original line numbers. These are static counterexamples to the specified protocols, not claims of executed failures. Other research was consulted only to check facts; its host/tool compatibility claims still need implementation probes.

## 1. Attack: Opus

### O1. A fast-forward is not an ownership fence; lock release can erase a successor

**Quote:** §5, L155–166: “The claim is the push”; “delete it afterwards”; a stale merge lock “may be broken.”
Two divergent first-claim commits normally have one winner. That does not make every later normal push a compare-and-swap against the previously observed owner. A descendant of the remote tip can advance it; an unchanged ref can report success. Acquisition needs explicit preconditions, not the inference that an existing ref always rejects a push.
Concrete machines: A acquires merge lock L1 and starts a long test. Its timeout elapses; B breaks L1, acquires L2, and starts integration. A finishes and executes its specified unconditional delete. L2 disappears. C can now enter while B is still active. Checking elapsed time never fences A's in-flight action, and clock skew makes takeover earlier still.
**Required change:** no automatic ownership expiry in v1; bind commands/results to a monotonically increasing epoch and invocation nonce; condition every release on the observed owner. A Git claim cannot itself revoke a running database command or a server merge.

### O2. Independent session branches cannot atomically admit overlapping sessions

**Quote:** §5, L153: “two sessions never write the same file”; §6, L193: scope must not overlap another live session.
On machines A/B, sessions X/Y both fetch before either publishes its plan. Both see `src/auth/**` unreserved, pass the overlap predicate, and push to their different session branches. Both pushes succeed. The same interleaving exceeds the global session cap. Distinct bookkeeping files prevent record conflicts, not concurrent product edits or shared-environment writes.
There is also a mutable-intent gap: a human changes a ticket's ACs on main while its branch still contains the old ticket/Brief; no source-revision binding invalidates the gates. The build allowance for all `.adlc/` paths makes treating that directory as harmless especially unsafe.
**Required change:** admission and scope reservation need one serialized transaction across sessions; bind ticket revision separately from the approved interpretation. Scope claims are conservative scheduling hints, not isolation or proof of semantic independence.

### O3. The checksum, self-submitted reviewer, and approval environment are forgeable

**Quote:** §5, L139: “`sig` is the honesty check”; §11: “Hand-typed proof cannot exist”; §7: `review ... --by <role/model>` and `ADLC_AGENT=1`.
`sha256(frontmatter)` is an unkeyed checksum. A worker can edit `stage`, `proof`, or `holder`, compute a new checksum, and satisfy it. Even without editing files, `proof --check unit -- node -e "process.exit(0)"` records a real successful process without running the declared unit command unless argv equality is enforced. Supplying `review --by reviewer/opus` does not establish a second invocation or its model.
An agent can clear its environment flag or invoke another interpreter; a TTY is not human identity. The proposal acknowledges the shell boundary, but still bases mandatory gates on records it calls unforgeable. Shell tokenization, git hooks, and a base-branch `doctor` check do not authenticate reviewer execution or a human approval.
**Required change:** configured proof commands, driver-observed job identity, content-bound human events with replay checks, and an explicit cooperative-actor trust model. Checksums may detect accidental edits; remove the signature claim.

### O4. The scoring rule deliberately permits catastrophic rare failures

**Quote:** §11: “`case: rare` never blocks”; §6: second review re-grades prior findings “plus new `block`s.”
A reviewer finds a rare double-charge or retained-database deletion path with Harm 5, then labels it rare. The unconditional exemption permits landing; raising the harm floor by path does not fix an exemption that overrides blocking. If precedence instead makes high harm win, the two written rules contradict each other and need resolution before coding.
After a repair introduces a new ordinary `fix-now` defect in round 2, inspecting only old IDs and new `block`s can suppress that regression. Conversely, `accept --reason` at the round limit has no stated list of non-waivable failures.
**Required change:** evidence-backed violation/risk categories, critical failures that frequency cannot waive, and a retry cap that stops work without converting outstanding failures into a pass. Comparative report §5 explicitly warned against this exact rare-case rule.

### O5. Proof freshness ignores inputs, and handoff loses the evidence needed to audit it

**Quote:** §11: fresh means no change matching the profile's `when`; logs live in `.git/adlc/logs`; §4: “Only the latest row per check is kept.”
A runs a database test at H against an obsolete service/schema and pushes a green row. B resumes on a new environment; the matching source paths are unchanged, so the row stays fresh without binding readiness, dependency/config revision, selected proof obligations, or the actual environment. Changing a lockfile outside `when` can likewise leave a misleading green row.
B receives neither A's raw output nor a durable output artifact reference. A subsequent passing retry replaces the failed row, hiding flakiness from the next machine. A cited line existing or an AC tag attached to a row does not establish that the assertion exercised that criterion.
**Required change:** bind candidate, policy/contract/proof-plan inputs and relevant environment; preserve attempts and publish bounded sanitized evidence. An independent reader must assess the AC-to-proof mapping.

### O6. The merge lock does not protect against a changing base

**Quote:** §11: scratch-merge current base, then `gh pr merge --squash --match-head-commit <verified sha>`.
A tests candidate T = merge(B0,H). While it tests, an ordinary maintainer or another queue lands K, making base B1. H has not changed, so matching H cannot reject merging H into B1. The remote ADLC lock only coordinates participants honoring it. Named green checks on H also do not establish proof for B1+H.
If `<verified sha>` means scratch commit T rather than PR head H, it fails the head comparison instead; these are different identities. Archiving at Land after Verify additionally changes the product candidate and must reopen review/proof, not simply pass an archive check.
**Required change:** a protected merge queue testing its actual candidate, or server-enforced current-base checks plus pinned-head merge; otherwise stop at a ready PR. Base-owned policy is valuable, but `doctor --ci` alone is not the specified complete gate.

### O7. Environment isolation and cleanup are unsafe, especially across Windows worktrees

**Quote:** §10: hash-derived `PORT_BASE`, lowest slot in `.git/adlc/machine-slots`; §8: `before_remove: docker compose down -v`.
Two different sessions can hash to overlapping port blocks even after receiving different slots. Two clones on one host have different slot registries; neither reserves a real listening port or proves database isolation. A clean and pushed worktree says nothing about whether its volumes contain retained data: the sample cleanup deletes those volumes anyway.
In linked worktrees `.git` is a file; the proposed shared `.git/adlc/` paths must resolve through Git's common directory. The “no shell” subprocess promise also conflicts with string commands such as `npm ci`, `vp check`, and the quoted SSH `cd ... && ...` program; Windows npm shims, spaces, PowerShell, and a POSIX remote require explicit handling, not one generic string split.
**Required change:** host-local exclusive reservations plus actual readiness, owned resource receipts, argv/project-owned commands, common-dir discovery, and clean **and** integrated worktree removal. Never provide destructive volume cleanup as a safe default.

### O8. Some promised simplifications remove requested behavior or override skill contracts

**Quote:** §6: “Split, instead of milestone subloops”; §9: the card says “who answers”; §15: allowed models can only be “advised.”
A single ticket with three internal milestones needs inherited gates and bounded Build/Verify cycles, not three externally deliverable tickets and a blocked parent. Review/task retries cover some subloops, but do not supply that milestone behavior required by R7.
A grilling skill requiring a human cannot be made compatible by instructing a coordinator to supply that human's answers. Resolving a file/name only checks installation, not capability. Advisory model ladders also fail the requested allowed-model constraint if the factory still advertises enforcement. Respect unsupported capabilities rather than silently substituting.
The 350-line host module must currently implement two evolving hook protocols, shell parsing/deny logic, approval provenance, packaging, and synchronization. Its budget has no demonstrated basis; shrinking scope is necessary before claiming 3,500 lines completes these guarantees.

## 2. Attack: Spark

### S1. Expected-absence acquisition is good; expiry, release, and publication remain unfenced

**Quote:** §5.3: `--force-with-lease` “expecting absence”; “Release is a ref delete push”; takeover after `claimed_until`.
A's initial conditional creation beats Opus's inferred absence test. But A can remain alive through expiry: B takes over the ref while A's old worker continues. A's delayed delete can release B's claim unless deletion compares the exact prior token; its stale proof has no epoch to reject it. A timeout or a claimed-until commit message cannot cancel external effects.
There is no specified atomic transaction connecting claim, product branch, checkpoint ref, and session records. Crash after publishing one ref can leave another advertising unavailable/newly inconsistent state. Conversely, the push can succeed while its acknowledgment is lost; treating retry rejection as another owner can strand one's own operation. “Handoff = push + release” needs intermediate-state and idempotency rules.
Custom refs also need explicit fetch/publication rules: an ordinary fresh clone's branch fetch is not a discovery protocol for `refs/adlc/*`.
**Required change:** epoch/nonce fencing, conditional release, non-expiring v1 claims, atomic code/state publication, explicit ref fetching, and operation-ID reconciliation of ambiguous outcomes.

### S2. Atomic rename and JSONL are not same-machine concurrency control

**Quote:** §5.2: concurrent appends “are safe”; Git “merges JSONL cleanly”; §10: lane claims use “temp+rename.”
Processes P/Q on the same machine both read the last free slot. Each writes a different temporary lane file and renames it over `lanes.json`; both can believe they won, although the final file contains only one allocation. Atomic replacement prevents a partial file, not a lost read/modify/write update. A ticket claim naming only a machine does not exclude two invocations on that machine.
Likewise, a checkpoint command and a proof command can both read the same session record and replace it, losing either the checkpoint or the proof pointer. Concurrent JSONL writes require a defined lock/framing/flush protocol; neither format nor a single-machine label provides one.
Across clones, two additions at the same end of a file may conflict. A union can preserve contradictory decisions or obsolete passing results without preserving causal order. Calling a conflict a protocol violation and also promising automatic union is inconsistent.
**Required change:** a real local mutex for compound local changes; one coordinator invocation/session; publish validated commands/results, not arbitrary line unions. Never repair a torn record by silently discarding potentially authoritative evidence.

### S3. Per-ticket claims do not serialize cross-ticket reservations

**Quote:** §6.1: “scope-overlap check vs in-flight tickets passes”; §10: machine lane caps `start`.
Machine A claims ticket X, machine B claims Y. Both read a snapshot without the other's planned `db/**` reservation, both pass Plan, and each updates its own ref successfully. Each claim is individually atomic; the cross-ticket predicate is not. Both sessions can then run schema-changing setup against a shared database even though the declared scope gate passed.
Local lane caps do not fix cross-clone/session scope admission or reserve a shared service. Also, reading `blocked_by` from an external tracker while calling it merely a cache introduces an input authority outside the repo; no recorded revision or invalidation rule handles a newly added dependency during Build.
**Required change:** cross-session admission in a serialized state transaction; separate authoritative ticket inputs from execution projections; recheck changed dependencies/intent at protected boundaries.

### S4. The records attest assertions, not reviewers, humans, or meaningful proof

**Quote:** §7: `review submit --by`, `confirm --by --statement`; §15: “proof can't be faked — only `proof` writes rows.”
A builder can submit an empty findings file under another `--by`, record its own confirmation, or run a successful no-op tagged as a required task. Schema validation cannot establish that a human tool event happened or that the claimed model actually ran. Files writable by that same agent are not an independent attestation store.
The shared rare-case exemption and title-keyword harm floors also let a reviewer downgrade a serious rare bug or evade a floor by changing its title. A loop-cap `accept` needs non-waivable critical-risk rules. “Passed_trivial” becomes a silent intake bypass if a reason string replaces the same required scope/decision/evidence outcomes.
**Required change:** driver-authored identity/provenance, declared proof command bindings, authenticated content-bound approvals, and categorical blockers. Mark unsupported model constraints as unavailable; preferences do not satisfy an allowlist.

### S5. First-match verification drops obligations and old green receipts can survive changes

**Quote:** §8/§11: “first match wins”; §6: Build needs “≥1 passing proof row per task.”
A ticket changes a UI component and transaction logic. The `.tsx` rule selects `ui`, so the later full/spec profile is never selected; the proposed UI profile need not exercise transaction behavior. Plan-time proof clauses have no specified union with baseline/path/risk minima. A docs-only exclusion still needs content/risk classification where Markdown drives executable policy or specifications.
A passes task proof at H0, edits its implementation to H1, and advances using the old passing row. Recording HEAD is useful, but the Build/Verify predicates do not specify freshness against H1, the plan/config revision, or remote environment. A later archive or state-only commit also needs an explicit distinction from changed product inputs. Output hashes without portable content cannot help B diagnose A's result.
**Required change:** union mandatory profiles and criterion obligations; require current candidate/input/environment bindings and reachable evidence. “No profile” must remain an error; a no-test case needs affirmative justification and relevant validation/review.

### S6. Head pinning still allows an untested base; optional CI is insufficient

**Quote:** §11: scratch-merge base, then head-pinned squash merge “or ff-push”; checks required “if the profile says `ci: true`.”
Session X tests B0+H; session Y lands K; X merges H into B1. H is unchanged, so the head pin passes despite the untested combination. Spark has no specified integration reservation; even adding one would not exclude a foreign merger. A base-owned merge-permission setting authorizes the actor, not the tested tree.
An actual non-force fast-forward push of the tested candidate would reject a moved base, which is useful, but the proposal does not bind that target commit or make this path satisfy the same protected lifecycle/approval gate. Onboarding prints a protection command instead of confirming the server backstop. Fixtures that stub Git cannot establish any of these race semantics, irrespective of line coverage.
**Required change:** protected candidate checks/merge queue, or an explicitly proven conditional update of the exact tested tree. Otherwise prepare a PR for human integration. Test Git races with real bare remotes and two clones; stub provider transport only.

### S7. Cleanup's boolean condition permits literal data loss; ports and Windows remain unresolved

**Quote:** §10: `git worktree remove --force` if “clean-or-merged”; §8: `.sh` lifecycle hooks and copied `.env` files.
A branch is merged; the user then makes an uncommitted fix or creates an untracked artifact. `merged` remains true, so the OR predicate permits forced removal and destroys that work. Conversely, `clean` alone permits removing an unmerged checkout; preserve its branch and recovery location rather than claiming the entire cleanup condition is safe.
Two sessions can receive colliding hash-derived ports even with distinct lane slots; actual binding/readiness and database ownership are absent. Copying a production `.env` can direct both “isolated” environments at the same database. A unique Compose name does not override fixed container/volume names in project files.
Default `.sh` hooks are not a native Windows contract; calling the Node guard directly fixes that guard, not npm/agent command resolution, hook shells, space-containing paths, or junction escapes. All that recovery behavior belongs in the environment budget.
**Required change:** clean AND integrated AND owned checks, no forced deletion of dirty work, explicit secrets/setup, reserved resources, project readiness receipts, and argv-based Node/project commands.

### S8. Remote execution and session identity are requirements, not optional documentation

**Quote:** §10: remote startup is “deliberately NOT built”; §5.3: “a new session id per pickup”; old sessions immutable when `handed_off`.
After A implements a ticket, B resumes for final verification. Creating a second session because the first was handed off violates R3's complete-lifecycle identity and splits gate/loop history. Keeping the original instead contradicts the immutability rule. An invocation can end without ending the session.
A cloud-init recipe does not prove ADLC can request a preconfigured remote environment and start its selected worker there, as R5 requires. Avoiding cloud provisioning is correct; removing the thin remote receiver and end-to-end demonstration is not. Warning on an unresolved required skill and custom-forking OpenSpec schemas also trade genuine capability validation for downstream maintenance.
**Required change:** retain the session, change invocation/environment/epoch; implement one narrow preconfigured remote path. Resolve required capabilities before execution and retain native OpenSpec artifacts without a factory schema fork until duplication demonstrably disappears.

## 3. Concede: what I would adopt

1. **Opus's compact session record beats my default record taxonomy.** Start with one Markdown snapshot and small typed attempt records, not separate permanent files for every decision/job concept. Keep independently mutable reservations and bounded job receipts where correctness needs them; promote a separate file only for a real writer/size boundary.
2. **Opus's eight-stage outline is easier to operate than my nine stations.** Put the independent plan challenge inside Plan and cleanup/closure predicates inside Land. Keep their evidence and gates; remove extra lifecycle vocabulary. Adopt `gather` before scope approval so discovered contradictions can change the proposed scope early.
3. **Spark's explicit expected-absence claim is more precise than Opus's push shorthand.** Adopt that requirement for first state-ref creation. My own normal-push transaction is valid only when each new state commit is a direct child of its observed tip and rejection triggers command re-evaluation, never an automatic merge.
4. **Both are right to reuse the host's scheduling.** My interception of every nested child and two-provider launch layer are too ambitious. Start with one proven driver and host-owned fan-out under supported controls; refuse a constrained composite slot when those controls cannot be verified. Do not build another recursive scheduler.
5. **Spark puts machine-local lane ownership in the right place.** My repo state branch cannot reserve an entire machine across unrelated repositories. Adopt a shared host-local registry with exclusive locking and actual readiness checks; portable state records its allocation receipt. Spark's rename algorithm still needs the S2 fix.
6. **Both prefer skill names over my hardcoded installation paths.** Adopt configured skill identifiers resolved once to a pinned, unambiguous installed path per host. No new skill registry/service; use the existing installer's metadata and refuse ambiguous/missing required methods. A planning-tool replacement still needs an artifact adapter.
7. **Spark's early Windows packaging/CLI-contract spike beats my implementation-first confidence.** Verify the selected Node/Vite+/agent/OpenSpec intersection before building adapters. My dual-host launch milestone and exact 4,100-line forecast were unsupported promises; the source budget becomes a visible scope target, not permission to compress away failure handling.

## 4. Defend: what survives the comparison

- **One serialized control branch, with direct-parent transactions and epochs.** It can atomically check ticket claim, scope, and admission across sessions; separate product branches cannot. Publish code plus control via atomic push; require support. Preserve an operation ID through rejection/unknown outcome, re-evaluate preconditions, and never rerun an external action merely because its receipt push failed. Contention is a measured limitation, not a reason to invent a server now.
- **No timeout confers ownership.** A claim identifies coordinator invocation as well as machine; `resume` cannot grant two local invocations the same write authority. Human-authorized abandoned-claim recovery increments the epoch. Fencing rejects stale publication; it does not magically stop old processes or protect shared external data, which still require receiver/resource authorization.
- **Current-input evidence, not checked boxes.** Driver receipts bind actual commands, candidate, policy/contract, proof selection, and relevant environment. Results are cooperative process evidence, not cryptographic truth against an actor holding the same credentials. Retain independent interpretation review and a trusted server merge gate; never call writable YAML or an output hash unforgeable.
- **Meaningful subloops and honest skill contracts.** Same-ticket milestones inherit valid early gates; genuinely separate outcomes become child sessions. Mandated methods stay, their length scales, and an upstream human requirement is not answered by a surrogate agent. Different model names are optional diversity, not proof of independent execution.
- **Project-owned isolation and protected integration.** Keep create/ready/stop, owned resource receipts, retained-data preservation, and a thin preconfigured remote path. Let existing Git/Compose/agent tools do the work. Use server-enforced exact-candidate integration; a head-only pin or ADLC lock cannot exclude other repository writers. Archive specs in the reviewed candidate.

## 5. Lean check across all three

| Cut/defer from v1 | Where it appears | Why / retained minimum |
|---|---|---|
| Custom Gain/Work/Harm algebra, rare exemptions, title floors | Opus, Spark | Retain explicit blockers, evidence and authorized dispositions; arithmetic does not improve judgement. |
| Shell deny parser as an enforcement boundary | Opus, Spark; host interception ambitions in mine | Use supported host controls for feedback and trusted CI for merge; do not parse every language's subprocess escapes. |
| Two execution providers at launch; recursive child interception; alternate workflow driver | All three, most ambitious in mine | One conformant Windows/remote-capable driver; second provider and composite slots after specific conformance. |
| GitHub ticket CRUD/projection plus Markdown tracker at launch; Linear enum placeholders | All three in varying scope | Ship Markdown intent and native `gh` PR integration; defer issue adapter/projection retries until an actual adopter needs it. |
| Continuous watcher/daemon, GUI/TUI, HTML recaps, cloud provisioner, application starters | Universally omitted or deferred | Keep omitted. One preconfigured remote worker path remains required. |
| Factory OpenSpec schema, task-checkbox/proof-clause parsers duplicating native validation | Spark schema; Opus/Spark grep gates | Use native CLI validation plus a small explicit criterion-to-proof mapping; no second spec system. |
| Separate permanent record for every concept; JSONL union/repair; `sig`/`repair` subsystem | Mine; Spark; Opus | Compact current snapshot, immutable typed attempts, Git history; reject malformed authoritative data. |
| Mandatory size classes, fixed workshop/question counts, blanket human approval at every stage | Opus/Spark and all guided modes | Reuse real answers; retain scope approval only where authority/selected method requires it. Cadence does not grant authority. |
| Detailed model ladders, automatic cost calibration, test-impact detector, broad specialist personas | Variants across all three | Explicit permitted role/model, bounded retries, declared project proof commands; use existing specialists when selected. |
| Arbitrary hard file/command/coverage limits and factory-repair percentage tripwires | All hard source caps; especially Opus/Spark metrics | Track size and outcomes; do not force unsafe cuts, rule-mirroring tests, or a simplification milestone during normal bootstrap. |
| Per-commit bulky logs forever, dashboards, monthly process ceremonies, schema-migration framework | Spark friction ritual; growth risks in all | Bounded sanitized artifacts/attempt summaries, declared retention, one actionable friction note; no historical reconstruction product. |
| Automatic force cleanup, retained-volume destruction, indiscriminate `.env` copying | Opus/Spark | Stop owned compute; remove only clean integrated owned worktrees. Project credential/setup commands remain explicit. |
| SQLite, TOON, universal workflow/plugin DAG, stacked branches, imposed product stack | All omitted or deferred | Keep omitted until a measured need or explicit requirement appears. |

**Do not cut:** multi-session atomic admission, stale-owner rejection, unknown-outcome recovery, authenticated required approvals, criterion-bound proof, Windows installed-package smoke, and remote environment/worker demonstration. Safety behavior does not become optional because a line budget is tight.

**What all three under-specify rather than explicitly cut:** a verification-only ticket's valid completion path. The comparative report §3 accepts QA-only work, but every proposal's normal closure expects implementation/spec/PR merge. Add a fixed evidence-only variant: retain intake, ownership, independent review, portable proof and closure authority; allow explicit no-code/no-PR completion when the ticket requires observation rather than a product change. No configurable workflow engine is necessary.
Also restore a tiny completed-ticket measurement summary: available input/output/cache token usage, elapsed/CI wait, retries and human touches, with unknowns explicit. All three discuss budgets or partial telemetry but do not fully specify this aggregate; first measure real tickets before enforcing token or repair-share targets. Do not pretend these two gaps require a new analytics subsystem.

## 6. Votes

Numbers 1–19 match comparative-report §6. Additional rows resolve concrete implementation disagreements; several subchoices refine a numbered question. H/M/L expresses design confidence, not implementation proof.

| Question | Your vote | One-line reason | Confidence |
|---|---|---|---|
| 1. State authority and distributed fencing | A: one ordinary `adlc/state` branch, direct-parent transactions, epoch + invocation nonce | One remote serialization point checks claims and cross-session predicates together; prototype crash/race behavior first. | M |
| 2. Session versus initiative | A, with explicit child sessions for distinct deliverables | Handoff changes invocation, not the identity of a ticket's full lifecycle. | H |
| 3. Mandatory intake depth | A; reuse explicit answers, deepen on uncertainty | Require outcomes and real confirmations, never invented question counts or reason-only trivial passes. | H |
| 4. Durable record format | A: Markdown with strict YAML frontmatter | Human-readable state does not need Spark's additional JSON/JSONL authorities. | H |
| 5. YAML versus TOML | YAML only for factory policy | Same safe parser serves records and config; existing tools may retain their own native config. | H |
| 6. Lifecycle configurability | A: fixed core with proof/skill settings and explicit evidence-only variant | Required topology is small; a generic DAG buys no demonstrated v1 outcome. | H |
| 7. OpenSpec boundary | A: pinned CLI/file contract | Preserve native spec ownership; defer a custom schema/artifact adapter unless replacing the planner. | H |
| 8. Skill result contract | A on transport, validated Markdown for durable records | One schema for outcome/findings/evidence/questions; driver supplies actor/execution facts. | H |
| 9. Initial execution hosts | A/C: one proven existing-host driver; defer parity | Two providers and recursive hooks double compatibility work before a ticket completes. | H |
| 10. Foreground versus continuous operation | A: bounded foreground/resumable calls | A durable next action replaces a daemon; ownership survives coordinator exit. | H |
| 11. Tracker shipping scope | Markdown first plus native GitHub PRs; defer Issue adapter | Deliberately narrower than A: remote Git already carries records; extra ticket sync does not prove handoff. | M |
| 12. Local/remote provisioning | A with B behind hooks where useful | Require reservation/readiness receipts and one preconfigured remote receiver; do not build cloud infrastructure. | H |
| 13. Verification selection/evidence | A+B, union minimum profiles and AC obligations | Mixed changes cannot lose stronger obligations because an earlier path rule matched. | H |
| 14. Final integration serialization | A: protected merge queue or proven server current-base gate | Head pin alone does not guard B0 becoming B1; unavailable protection means no unattended merge. | H |
| 15. Blocking findings and finite rounds | A: categorical risk/violation, stable IDs, finite retries | Frequency and repair cost never erase critical risk; exhaustion blocks rather than passes. | H |
| 16. Approval and invalidation | A: outcome/reserved-decision digest, trusted origin, scoped replay checks | Preserve useful implementation freedom without approving changed intent by accident. | H |
| 17. Token/record budgets | B initially, then measured A | Retain lean targets; prove completed-ticket costs before hard token/file ceilings. | H |
| 18. TOON | A: no v1 TOON | No measured repetitive payload justifies another representation. | H |
| 19. Stack/self-development acceptance | A; B only after a demonstrated Vite+ packaging blocker | Pin a supported Node 24/toolchain pair and smoke the packed Windows CLI plus complete handoff/integration. | H |
| State placement: session branch, main, or dedicated branch | Dedicated orphan state branch; code/specs on product branches | Bookkeeping must not create product-review churn, and active-session admission needs shared authority. | M |
| Claim creation, renewal, release | Expected absence once; non-expiring epoch owner; conditional release/recovery | TTL is not fencing; bare ref deletion permits stale-owner unlock. | H |
| Same-ticket pickups | Same session until complete/cancelled; new invocation each pickup | Spark's handed-off-session immutability conflicts with the brief. | H |
| Stage list and names | Gather → Office hours → Grill → Plan → Build → Verify → Land | Plan includes independent challenge; Land includes observed integration and closure; no separate Done work stage. | M |
| Internal milestones versus splitting | Bounded same-ticket Build/Verify subloops; child tickets only for distinct outcomes | Avoid both a giant mutable initiative and compulsory external-ticket fragmentation. | H |
| Runtime dependency list | `yaml` + `zod`, stdlib elsewhere | One executable schema beats maintaining hand validators and transport contracts separately. | M |
| Vite+ versus plain tsdown/Vitest | Pinned Vite+ first; plain tools only as packaging fallback | Honor R16; do not maintain two toolchains simultaneously. | H |
| Authored source-line budget | Target about 4k runtime lines; measure all shipped code/text; no arbitrary per-file/test quota | My 4,100 hard promise, Opus's 3,500 and Spark's 5,500 are estimates until the vertical slice exists. | M |
| Slot addressing and method preservation | Configured skill ID resolves to locked installed path; typed envelope outside original method | A one-line swap cannot legally override a human requirement or replace a planner's artifact protocol. | H |
| Reviewer independence/model diversity | Fresh observed invocation required; different model optional unless configured mandatory | Self-authored `--by` is no provenance; unknown identity cannot satisfy a constrained role. | H |
| Proof submission | Named configured argv/profile only; ad hoc commands diagnostic | A real successful process is insufficient if it was not the required check. | H |
| Machine reservations | Host-local exclusive registry + actual readiness; receipt in portable state | Repo Git state cannot allocate resources across unrelated repos or users. | M |
| Cleanup/data retention | Stop owned compute; clean AND integrated AND owned worktree removal; no v1 volume deletion | Neither a merged branch nor clean files establish disposable database ownership. | H |
| Evidence retention | Keep attempts and current pointers; bounded durable sanitized artifacts | Latest-only rows hide flakiness; unbounded JSONL/Git logs create permanent baggage. | M |
| No-code ticket completion | Explicit evidence-only completion contract | QA/research requests need authentic proof and closure, not an artificial code PR. | H |
| Offline proof versus disconnected authority | Local pending results allowed; no offline claims, transitions or integration | A partition cannot manufacture current ownership; reconcile operation IDs and epochs after reconnect. | H |

## 7. Merged design sketch

1. Build one TypeScript/Node 24 npm CLI; pin Vite+, `yaml`, and `zod`; smoke the installed Windows bin first.
2. Use one `adlc.yaml` for roles, permitted models, skill slots, proof profiles, environment commands and authority.
3. Keep native OpenSpec specs/code on product branches; Markdown control snapshots on orphan `adlc/state`.
4. One ticket has one complete-lifecycle session, one coordinator invocation, one writable builder; parallelize tickets/readers.
5. Serialize control mutations as direct children of the fetched tip; reapply rejected commands after checking preconditions.
6. Atomically claim/admit/reserve scope; increment ownership epoch on transfer; never expire claims by time.
7. Fence driver jobs/results with session, invocation nonce, epoch and input digest; Git protects cooperative writers.
8. Publish checkpoint code and control together via atomic push; require remote support and retain an operation ID.
9. Reconcile unknown outcomes before retry; never automatically repeat an external effect whose outcome is unknown.
10. Run Gather → Office hours → Grill → Plan → Build → Verify → Land; bounded artifacts, no trivial-pass shortcut.
11. Plan contains an independent challenge and AC-to-proof obligations; Land contains integration, archive validation and closure.
12. Same-ticket milestones reuse valid intake/plan gates; independent deliverables become dependency-linked child sessions.
13. An evidence-only ticket keeps applicable intake/review/proof/closure gates and explicitly requires no product merge.
14. `next` returns a typed action/refusal; `advance` alone evaluates gates; bounded foreground execution, no daemon.
15. Use one proven existing-host driver with observed invocation/model/result identity; defer a second until conformance.
16. Resolve configured skill IDs to pinned installations; preserve original methods and human requirements; no overlays.
17. Host controls reserve supported child work; reject unsupported constrained slots rather than invent recursive scheduling.
18. Named project argv commands produce receipts; union baseline/path/risk profiles and planned criterion obligations.
19. Bind proof to product candidate, contract/policy/proof-plan and relevant environment; publish bounded sanitized artifacts.
20. Preserve failures/retries; independent review judges whether proof demonstrates acceptance, not merely exit zero.
21. Scope/intent changes invalidate dependent gates; changed product candidates reopen verification and review.
22. Approvals bind actual outcome/request digests to verified human-origin events; never use TTY/env flags as identity.
23. Use categorical blockers, stable finding IDs and bounded repair; unresolved critical risk cannot be waived by rarity/cap.
24. Reuse Git worktrees and project create/ready/stop commands; host-local locks reserve slots/resources across repos.
25. Prove actual port/service/database isolation; namespace resources and record readiness/ownership before tests.
26. Preconfigured SSH runs one fixed ADLC receiver with structured stdin; remote creates environment and launches its worker.
27. Handoff publishes reachable code/proof/resume inputs, transfers epoch, and resumes the same session on the target.
28. Stop only owned compute; preserve retained data and dirty work; remove a worktree only when clean, integrated and owned.
29. Archive/sync specs before candidate review; use native `gh` for PRs and protected server candidate checks/merge queue.
30. Missing server protection stops unattended integration; observe actual merge before closing records; reconcile crash-after-merge.
31. Start with Markdown tickets; defer GitHub Issue projections, additional trackers, bespoke boards, TOON and cloud provisioning.
32. Prove real two-clone races, same-machine duplicate invocation, rejected stale release, lost acknowledgments and recovery.
33. Release only with Windows/core CI, packed-bin smoke, two isolated tickets, interrupted resume and remote final verification.
34. Measure completed-ticket usage/time/retries/human touches; keep the source target visible and simplify optional scope first.
