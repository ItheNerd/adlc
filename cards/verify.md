Demonstrate every AC with proof and independent review.

Read Brief, tasks, proof rows, the real diff, standards and prior findings.
Invoke the packet review slot in adlc-reviewer at the packet model/effort rung.
xs/s: review the plan too. m/l: use high effort and a cold read.
For [ui] ACs, invoke verify-ui after `adlc env up <key>` and ready hooks.
Drive desktop and 375 px layouts; inspect text, layout, error, empty, loading and console states.
Capture every observed step under `.adlc/evidence/<key>/`; report PASS/FAIL per AC.
Confirm only steps actually seen. Each UI AC cites a distinct PNG/JPEG/GIF/WebP screenshot.
Submit YAML; the CLI assigns new finding IDs and preserves prior IDs:

```yaml
findings: []
closed: []
withdrawn: []
ac_confirmed: [{ ac: AC1, cite: '.adlc/evidence/<key>/desktop.png' }]
```

Findings use sev, axis, title, cite; blocker/major also need impact.
Repeat every open ID, close it after its cited path changes, or withdraw with why and resolving cite.
Run `adlc review <key> --stage code --input -`, then `adlc advance <key>`.
The hook supplies attestation; submit from the reviewer subagent.
With read-only tools, pipe literal YAML: `printf '%s\n' 'findings: []' | adlc review <key> --stage code --input -`.
Use a single-line YAML mapping for populated findings; never supply or reuse `--attest`.
Human-only: approvals, accepted-risk waivers, changed intent and irreversible actions.
Open blocker/major returns to build; exhausted repair rounds stop for human guidance.
Stop on exit 4; follow exit 5 next.cmd; preserve commits on exit 7.
