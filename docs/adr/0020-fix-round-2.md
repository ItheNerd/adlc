# ADR 0020: Whole-entry removal, precise hook rules and history-bound review

Accepted, 2026-11-12. Implements fix round 2 against `reverify-m5.md` and
`reverify-m3-m4.md`, from `bootstrap@0d396f0`.

## Decisions and observed limits

Removal deletes no remembered leaf paths. Preflight approves whole top-level entries and Node
`fs.rm({recursive:true,force:true})` removes them. Partial subtree globs cannot authorize deletion
of their parent. The Windows experiment exercised junctions and directory symlinks with both
`fs.rm` and `rmdir`: each removed the link and preserved the target sentinel. The real git
barrier regression substituted a junction after preflight and preserved the outside SQLite file;
the old leaf-removal implementation deleted it. Git status omits sufficiently long ignored paths
with `core.longpaths=false`, so approval enumerates top-level entries independently of status.
Tracked dirt, pushed ancestry, links behind tracked paths and unlisted entries still refuse.
Stop variables survive partial removal in the common Git directory; stale regular atomic-write
temps are recovered on up. A local process with the same write access can always delete files
itself; this is not an OS sandbox. DESIGN §8 and §15 state the mechanism and boundary.

Hook normalization and denial rules stay data in `templates/host.json`. Each shell segment is
parsed into a program and arguments; quoted message text cannot become a commit flag. Force and
commit-bypass rules apply to their Git operations, environment removal to environment commands,
and path guards to literal writes. Reads of managed files pass. ADS and hardlink edit targets
refuse. Literal Git global options and inline aliases are handled; shell indirection, splatting,
scripts and executable aliases remain the documented §15 boundary. This is a narrow guard, not
a shell interpreter. The allow table contains 72 everyday commands. The hash-checked loose-object
reader stays: a Git subprocess failed the unchanged 300 ms limit (305/420/302 ms); the retained
fast path measured 249 ms alone.

Land and CI derive the verify-writing commit and current review-round-writing commit using
first-parent history pickaxes on the session path. Their product trees must still match the
candidate. Mutating both recorded SHA fields cannot move those commits. This is a consistency
binding, not a signature against an OS principal fabricating whole review histories. Open PRs
must contain the current base, match the reconstructed body, and recheck required protection;
otherwise land rebuilds them or refuses with a concrete close command. PR bodies can still be
changed after a read; §15 records that race. Take names `gh pr close <n>` to recover after a
force-push without an approve/take NEXT loop.

Remote NEXT quotes the destination and complete command separately, preserving embedded quotes.
Executable lookup and child-start acknowledgement precede success. After lost ACK, including
complete stdout loss, refetched ownership chooses remote recovery instead of an unrunnable local
handoff. A start acknowledgement does not promise later process health.

## Finding coverage

All findings below are fixed; no reported finding is skipped. Shell/OS identity limits above
remain documented limits, rather than claims of an interpreter or sandbox.

| Report / ID | Regression test |
| --- | --- |
| M5 RV1 blocker | `env.removal-top-level-swap-never-enters-link`, `env.native-removal-experiment` |
| M5 RV2 major | `env.locked-removal-retry-keeps-stop-variables` |
| M5 RV3 major | `env.offline-up-refuses-before-hook` |
| M5 RV4 major | `handoff.lost-ack-next-runs-on-holder` (stdout present and lost) |
| M5 RV5 major | `handoff.missing-agent-refused-before-ack` |
| M5 RV6 major | `handoff.next-preserves-apostrophes-and-hostile-alias` |
| M5 RV7 minor | `env.hardlink-write-atomic-and-stale-temp` |
| M5 RV8 minor | `env.long-disposable-path-removes-empty-directories`, `env.unregistered-removal-next-cleans-residue` |
| M5 D7; escaped unpublished-NEXT mutation | `env.unpublished-up-and-down-next-status` |
| M5 T2 deferred cases | `env.ports-exhaustion-recovers`, `env.stop-failed-recovers-with-descriptor-intact`, `handoff.ssh-missing-preserves-holder`, `handoff.ssh-and-tilde-path` |
| M5 escaped atomic-write mutation | `env.hardlink-write-atomic-and-stale-temp` (outside hardlink bytes) |
| M5 escaped output mutation | `env.hardlink-write-atomic-and-stale-temp` (data.key and first human line) |
| M3/M4 N1 major; N2 reads | `hook.allows-ordinary-commands` (72 commands) |
| M3 N3/F7 variants; N4/F8/F10 variants | `hook.precise-denies` plus existing denial tables; §15 names indirection limits |
| M4 F9 SHA forgery | `land.repointed-shas-refused` (doctor --ci and approve through CLI) |
| M4 N5 unchecked agent PR | `land.agent-opened-pr-redone-and-take-recovers`, `land.open-pr-rechecks-required-protection` |
| M3 N6 ADS and hardlinks | `hook.shell-product-main-and-ntfs-streams`, `hook.hardlink-target-refused` |
| M4 N7 NEXT loop | `land.force-push-next-loop-recovers-by-closing-pr` (executes close and takes) |
| N8 / F21 approve exit 4 (also called N9 in the report) | DESIGN §5 corrected; existing drift tests exercise exit 4 |
| M3 F3 weak init regression | `init.history-before-config-commit-runs-real-hook` (pushed history, real installed pre-commit) |

## Mutation discrimination

Nine independent reverted fixes failed their named regression, then were restored and rebuilt:
atomic hardlink write, returned key, unpublished NEXT, known-origin bootstrap hook, locked-removal
recovery, history binding, executable acknowledgement, remote quoting and lost-stdout recovery.
All three previously escaped mutations are caught. The launch test was tightened to report an
assertion rather than dereferencing an absent problem on false success. Audit logs:
`C:/Users/Jay/AppData/Local/Temp/adlc-fix2-mutations-tzp8tdmv` and
`C:/Users/Jay/AppData/Local/Temp/adlc-fix2-mutations-final-qtcc5bav`.

## Source budget and ownership

Non-blank owned source: **2,778 → 2,774**, net **−4**. No cap or layer is raised. The shrunk
modules still round to their existing ceilings: env 290 and host 300, so those caps remain.

| Owned module | Before | After |
| --- | ---: | ---: |
| env | 290 | 286 |
| claim | 335 | 336 |
| proc | 116 | 116 |
| host | 298 | 293 |
| land | 327 | 330 |
| tracker/index | 84 | 84 |
| tracker/markdown | 244 | 244 |
| tracker/github | 234 | 235 |
| git | 309 | 309 |
| session | 335 | 335 |
| proof | 206 | 206 |

Outside owned source/new test paths: `templates/host.json` (the required policy table),
`docs/design/DESIGN.md` and this ADR (required spec updates), `test/m4fix-land.test.ts` and
`test/m5fix-remote.test.ts` (only changed NEXT-format expectations). No feature-owner source,
cards or other templates changed. `.agents/` and `.claude/` remain untouched and untracked.

## Final verification

Final contributor commands passed: `npm run check`, `npm run lint`, `npm run fmt -- --check`,
`npm run typecheck`, `npm test`, `npm run build`, `npm run pack`, `npm run smoke:packed-bin`.
The fast lane also passed (244 tests). The full foreground run passed **667 tests**, with
**one pre-existing skipped test**, across **46 files**, in **719.89 seconds**. Its timed project
ran after the parallel files: status over 100 branches **1,868 ms** (8 Git calls), hook no-match
**221 ms**; thresholds unchanged. The skipped test is the existing live-host probe
`live.github-land: real gh replies parse`; no live GitHub repository was exercised.
Full JSON: `C:/Users/Jay/AppData/Local/Temp/adlc-fix2-full.json`.
Packed installed-bin smoke passed, including the LF shebang and zero install-time dependencies;
retained fixture: `C:/Users/Jay/AppData/Local/Temp/adlc-packed-qDSQEU`.
Native Linux/macOS, Node 24, live SSH/Docker/Claude hooks, GitHub-hosted CI and publishing remain
unverified. SSH and GitHub integration use local stubs and real disposable Git origins; the
filesystem experiment and exclusive-lock recovery ran on Windows / Node 26.
