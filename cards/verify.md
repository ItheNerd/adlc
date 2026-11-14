Demonstrate every AC with proof and independent review.

Read Brief, tasks, proof rows, the real diff, standards and prior findings.
OpenSpec freshness: only `plan.tasks` box flips (`- [ ]` ↔ `- [x]`) under `openspec/**` and byte-identical moves to `openspec/changes/archive/<archive>-<key>/**` are exempt; semantic edits need fresh proof and review.
Before reading ## Handoff or commit messages, write 3-5 failure hypotheses from the Brief and diff; test each.
Invoke the packet review slot in adlc-reviewer at the packet model/effort rung.
xs/s: review the plan too. m/l: use high effort and a cold read.
For [ui] ACs, invoke verify-ui after `adlc env up <key>` and ready hooks.
Drive desktop and 375 px layouts; inspect text, layout, error, empty, loading and console states.
Capture every observed step under `.adlc/evidence/<key>/`; report PASS/FAIL per AC. Review validates and commits cited screenshots; no separate git add/commit/push is needed.
Confirm every Brief AC with a resolving cite; confirm only steps actually seen. Each UI AC cites a distinct screenshot. Accepted image extensions: `.png`, `.jpg`, `.jpeg`.
Submit YAML; the CLI assigns new finding IDs and preserves prior IDs:

```yaml
findings: []
closed: []
withdrawn: []
ac_confirmed: [{ ac: AC1, cite: '.adlc/evidence/<key>/desktop.png' }]
```

Findings use sev, axis (one of the packet's axes), title, cite; blocker/major also need impact.
Repeat every open ID, close it after its cited path changes, or withdraw with why and resolving cite.
Disputed blocker/major: the coordinator dispatches a fresh adlc-reviewer given only Brief, diff, standards and the finding.
It submits adlc review: repeats the ID if it stands, else withdraws it with why and a resolving cite; other open IDs repeat unchanged.
Accepted risk stays a human waiver. A problem this change introduced is a finding wherever its path is.
Pre-existing problem outside the change: `adlc ticket new "<title>" --source adlc:<key>#spotted-<cite path:line> --label needs-review --body -`.
Run `adlc review <key> --stage code --input -`, then `adlc advance <key>`.
Submit from the reviewer subagent; with `attest: hook` the host hook supplies attestation.
With read-only tools, pipe the complete YAML above into `adlc review <key> --stage code --input -`.
Use a single-line YAML mapping for populated findings; never supply or reuse `--attest`.
Human-only: approvals, accepted-risk waivers, changed intent and irreversible actions.
Open blocker/major returns to build; exhausted repair rounds stop for human guidance.
Stop on exit 4; follow exit 5 next.cmd; preserve commits on exit 7.
