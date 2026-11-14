# Flake observations

Run the same tests N times, retaining a separate JSON report per run, then pass
the report paths in order (PowerShell expands the list explicitly):

```powershell
$reports = (Get-ChildItem .scratch/reports/*.json).FullName
node examples/flakes/flakes.mjs @reports
```

For Vitest, collect with `vitest run --reporter=json --outputFile=.scratch/reports/run-1.json`;
increment the filename each run, including failing runs. The script accepts Vitest/Jest
`testResults[].{name,assertionResults:[{fullName,status}]}` JSON. JUnit is XML natively:
convert it to JSON first, using `{testsuites:[{name,testcase:[{name,classname?,file?,failure?,error?,skipped?}]}]}`
or the xml2js shape `{testsuites:{testsuite:[{$:{name},testcase:[{$:{name,classname?,file?},failure?,error?,skipped?}]}]}}`.
An absent failure/error/skipped field means a JUnit pass; even empty fields mean present.

Output is a ranked JSON list. Identity is suite/file plus full test name; retain the same
names and relative paths between reports (use JUnit `file` or `classname` to match Vitest).
`flakeRate` is failed / (passed + failed) **only for tests observed both passing and failing**.
Consistently failing tests have rate 0 and status `failing`; they still need fixing.
All-skipped tests have rate null. Skips and missing runs are counted separately, never as
passes. Retries/duplicate identities in one report count once, with failure winning.
Duplicate report paths, unknown statuses and unsupported report shapes exit 2 without results.
An empty suite is valid but says nothing about tests that never appeared in any report.

This is observational data: no test runner is invoked, no files are written, and a red report
does not make this summarizer exit nonzero. It never quarantines tests, changes profiles,
creates waivers or bypasses gates. Investigate intermittent failures and keep required checks.
