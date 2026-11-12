# R62 independent review

Reviewer: GPT-6 Astra, a separate read-only agent, 2026-11-13.
Scope: R62, council round 7, current implementation against f25caee, CODING_STANDARDS,
and DESIGN. The reviewer inspected code and tests; the implementation agent ran verification.
No source, refs, or files were changed by the reviewer.

| ID | Severity / axis | Finding | Resolution and observed regression |
| --- | --- | --- | --- |
| R62-R1 | major / correctness | approve --input - consumes terminal stdin through EOF before confirmation; the prompt cannot receive yes. The test terminal driver concealed that behavior. | Refuse stdin input before reading or prompting, with NEXT -m; accept -m and files. All emitted approval NEXTs and help now match. The packed unsigned-mode regression failed first, then passed in the full run. |
| R62-R2 | major / spec | CI loaded deleted session paths from HEAD and rejected a correctly signed cleanup before verifying its merge tag. | Enumerate changed sessions present at HEAD; retain unconditional exact-tree verification. A signed deletion passes, and the same tree without a signature fails. The packed regression failed first, then passed in the full run. |

The reviewer re-inspected both fixes and reported no remaining blocker or major. Minor approval
syntax leftovers were corrected in DESIGN. No cryptographic authorization bypass was established.
Reviewed: base-owned roots and policy, canonical signed context/name/tree, immutable tag-object
pinning, private fetched approval refs, agent-socket-free signing, publication order, CI template,
GitHub protection checks, and removed authority heuristics.

Limits: no live GitHub ruleset or required-workflow provenance verification, OS key isolation,
encrypted-key prompt, Linux/macOS, Node 24, or live Claude/Codex hooks. The reviewer did not run
builds, suites, or mutation tests. Local protection probes cannot establish the required-workflow
source or empty host bypass list; deployment must configure those controls.

Follow-up inspections also cleared:

- The unsigned-human compatibility fix: every signed merge still enforces protection; explicit
  unsigned human confirmation retains its accident-guard behavior. Its original F8 control passed.
- Moving the synchronous realImage validator from contracts to session evidence handling, keeping
  PNG/JPEG decoders out of hook bootstrap. The reviewer independently matched its source hash
  against baseline and found no changed checks, new dependency or layer violation. The existing
  unit import and module caps/documentation were updated.
