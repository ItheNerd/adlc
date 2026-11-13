# ADR 0038: Signed approvals by default (R70.1)

Status: implemented; final verification recorded below.

R70.1 follows the C2 reproduction in `docs/benchmark/AUDIT.md`: a fake TTY and
piped `yes` self-approved an unsigned Brief. R62 and ADRs 0030, 0033 and 0037
already define signatures as authority. This change makes that setup unavoidable
for the default write-command path and makes the unsigned exception visible.

The template explicitly sets `human.unsigned: false`; init keeps the per-human
`~/.ssh/adlc_approve` path and stable origin identity. The schema defaults to
signed mode even when `human` is omitted. No key is generated automatically.
Doctor reports missing signing policy or keys as a gap, with setup commands to
create the key, register its public half, publish the policy and rerun doctor.
The README requires a nonempty interactive passphrase before the first ticket
and approval, and keeps both key and passphrase outside agent access.

Write commands reuse doctor's signing setup check before syncing or mutating
sessions. This check reads the base signer policy and configured key path;
agent-only machines need no local human private key. The local
doctor additionally checks Git's SSH capability and rejects an unencrypted or
invalid key. CI verifies signatures without needing the human private key.
Cached status/next/list reads remain available during setup. The approval
module stays behind the hook bootstrap's dynamic-import boundary.

Only explicit `human: {unsigned: true}` enables unsigned mode. Config loading,
init, CI doctor and hooks share a once-per-command stderr warning, preserving
JSON output. TTY confirmation remains an accident guard and cannot prove human
identity. Existing signature/history/protected-tree verification remains.

No dependency, command, config field, layer or budget increase. Runtime stays
within 5,420 nonblank lines and every existing module ceiling.
Measured runtime: **5,419 / 5,420** (baseline 5,405; net +14).

## Verification

Red before production changes: the default init regression observed doctor's
incomplete setup NEXT; after that fix the command refusals passed. The unsigned
warning extension then failed on `status` with zero warnings before implementation.
The installed-bin smoke also observed the new missing-key refusal before its
fixture was made explicitly unsigned; it now asserts that default refusal first.
The schema/template case runs in the fast lane. The literal README walkthrough
uses its existing scratch-home passphrase key and terminal test driver.

All task commands run in the foreground and are awaited. HOME, USERPROFILE and
GIT_CONFIG_GLOBAL use fresh directories under the requested r70-home scratch
root. Test fixtures use the real scratch path and a disposable Git template with
core.longpaths enabled to avoid Windows receive-object path limits.
Only local disposable origins receive test pushes; the project remote is not pushed.
Independent review and live hosted enforcement are outside this implementation.

- Fast lane: **387 passed**; the focused default/warning, literal README and
  R62 hardening group: **9 passed**.
- Contributor check, lint, typecheck, formatting and generated command-table
  checks passed before the final full run.
- An initial full-run attempt was aborted: a short junction made Git's canonical
  root disagree with the fixture cwd, causing `proof.cwd` and downstream stage
  refusals. No product change was needed. Both sampled landing failures then
  passed on the real scratch path (the other 18 filtered cases were not verified
  by that rerun). A separate worktree's full suite was allowed to finish before
  starting this task's final full run.

## Final verification ledger

One completed foreground full run, three workers: **85 files / 1,112 cases in
2,853.38 seconds: 1,101 passed, 10 failed, one deliberate live-GitHub skip**.
That original full run remains reported as failed; no second full run was made.
All six performance cases passed at unchanged limits: the final post-edit and
pre-tool medians were 282 ms and 283 ms against 300 ms; status over 100 branches
took 1,466 ms and five Git invocations.

| Full-run failures | Diagnosis and closure |
| --- | --- |
| Seven UI/proof/environment/pre-commit fixtures | The disposable Git template initially contained only config, omitting standard info/exclude and hooks. Restore the installed Git template files; all seven cases pass with unchanged assertions. |
| Doctor long-path recommendation | The task's ambient GIT_CONFIG_PARAMETERS forced longpaths=true over the fixture's explicit local false. Remove that task-only override; the original warning and repair assertions pass. |
| Windows long-root environment | The required deep scratch parent plus the fixed 90-character root exceeded Git's worktree-root ceiling. Calibrate only the fixture root to its scratch-parent length, asserting 100 < root length < 240 while retaining disposable files beyond 260 characters. The removal assertions pass. |
| Two-machine complete flow | The full run hit the unchanged 240-second deadline; the isolated case passes in 95.6 seconds without a timeout change. |

During final inspection, a new assertion first reproduced the write guard
incorrectly requiring a local private file on an agent-only machine. Move the
policy-only return ahead of filesystem inspection; doctor still rejects the
same missing and unencrypted keys. This is the only runtime adjustment after
the full-run startup, and its new assertion passes. The installed-CLI R70
scenario and literal signed README walkthrough also pass on this final code.

Focused closure: **13/13 selected cases passed across ten files in 435.60 s**.
Filtered skips are not counted as proof. Matching full-run failures to passing
follow-ups accounts for **1,111 unique passing cases and one deliberate live
skip**, with no unresolved case. Reports full.json, closure.json and the
case audit are retained under the requested r70-home scratch root. This is a
combined verification ledger, not a claim of a green second whole-suite run.

The intervening fb19f86 commit adds only the R71 wiki ruling and is preserved.
Final contributor check, lint, typecheck, formatting, generated command-table
check and the **387/387** fast lane passed. The installed-bin smoke passed;
the final packed-CLI README walkthrough supplies signed end-to-end coverage.
Only task-owned files are staged; `.claude/` and `.agents/` remain untouched.
