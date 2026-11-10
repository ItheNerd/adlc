# ADR 0001: M0 toolchain spike

- Date: 2026-11-11 (Windows 11, local time Asia/Calcutta)
- Status: accepted for M0; external verification remains explicitly open below
- Scope: DESIGN.md §§11–13, M0 only; no lifecycle commands or generated agent files

## Decision

Keep **Vite+ 1.5.1**, pinned in devDependencies and package-lock.json. All scripts
resolve the local `vp`; the pre-existing global `vp` 0.3.0 is not required.
`npm run build` invokes `vp pack`, the library/CLI bundler, rather than the web
application command `vp build`. The single ESM output is `dist/cli.js` with a Node
shebang. `outExtensions` overrides the observed default `cli.mjs`; `shims` supports
bundled CommonJS dependencies such as cross-spawn. No fallback-toolchain switch
was needed. See the official [pack guide](https://viteplus.dev/guide/pack) and
[dependency bundling reference](https://tsdown.dev/options/dependencies).

Runtime libraries yaml 2.9.1, zod 4.6.7 and cross-spawn 7.0.6 live in
devDependencies and are explicitly configured for bundling. There are no
dependencies, optionalDependencies or peerDependencies in the shipped manifest.
Unused libraries are tree-shaken from this milestone's tiny version/help CLI;
the separate isolated probe below actually imports, bundles and executes all
three libraries. It is deliberately absent from the product CLI.

TypeScript is pinned to 6.0.3: the layer test uses its stable compiler AST API.
An initial 7.0.2 trial exposed no `createSourceFile`/`ScriptTarget` on the default
export; pinning 6.0.3 avoids an additional parser or unstable API. Vite+ still
performs its own native type checks; `npm run typecheck` also runs `tsc --noEmit`.
The official [check guide](https://viteplus.dev/guide/check) describes that path.

`npm view adlc` returned an existing package, adlc@3.7.2. Rename the npm package
to **adlc-loop**, retaining **adlc** as the executable. Proposed alternatives:
**adlc-loop**, **adlc-flow**, **adlc-gates**. Each returned E404 below: no package
was visible at verification time; this neither reserves a name nor guarantees
that npm will permit publication.

## Acceptance results

| Spike / checklist | Status | Evidence and remaining limit |
| --- | --- | --- |
| spike.packed-bin | PASS on Windows / Node 26 | `npm pack`, offline tarball install with scripts disabled, installed `adlc.cmd --version` → `0.0.0`, help, LF shebang and exactly one installed package; separate probe executes bundled libraries |
| spike.cmd-spawn | PASS | Actual `src/proc.ts` bundled with cross-spawn executes a `.cmd` path with spaces and preserves spaces, `&` and `\|` in argv; also covered by a Windows test |
| spike.expect-absent-push | PASS locally | Bare origin accepts a new ref, rejects even a fast-forward attempt when that ref exists, and retains its original SHA |
| expect-absent on GitHub | UNVERIFIED | No GitHub repository was mutated; the requested help-only/no-real-repository boundary takes precedence over the spec's manual GitHub run |
| spike.gh-flags | PASS (help only) | gh 2.98.0 advertises `--match-head-commit`, `checks --required` and `view --json headRefOid`; live API/merge behavior is unverified |
| spike.openspec-json | PASS | OpenSpec 1.17.0 installed via pinned npx; strict validation emits JSON and exit 0 for a valid change, JSON and exit 1 after removing its scenario |
| spike.hook-agent-type | VERIFIED-BY-DOCS | Official common hook-input documentation supplies `agent_type` inside subagents; no live host conformance run |
| spike.hook-missing-binary-blocks | UNVERIFIED end to end | Docs verify PreToolUse exit-2 blocking, but no live Windows/Linux host exercised the exact missing-binary shell command |
| spike.powershell-tool-payload | VERIFIED-BY-DOCS | Official PowerShell hook-input documentation specifies `tool_input.command`; no live payload captured |
| npm package name | TAKEN; renamed | Three E404 alternatives recorded above; bin remains `adlc` |
| Node 26 available | PASS | Installed Node v26.13.0 |
| release OIDC permission | PASS (static) | release.yml has `id-token: write` and `npm publish --provenance --access public` |
| Linux/macOS, Node 24, hosted CI/release | UNVERIFIED | Six CI matrix jobs configured; not triggered from this implementation task |

## Host documentation and fallbacks

Read only the official [Claude Code hook reference](https://code.claude.com/docs/en/hooks),
sections Common input fields, Exit code 2, Failed hooks on Windows without Git
Bash, and PreToolUse input / PowerShell (checked 2026-11-11).

The documented subagent identity field supports §7's attestation design.
If identity is absent, never manufacture hook attestation: refuse it. The spec's
weaker self-attestation mode is explicit and visible, with human merge (§15).

The documented PowerShell payload uses the same command-string field as Bash.
Keep §7's raw-command deny checks and refusal for unparseable payloads. A schema
description does not establish that every installed host version conforms.

Exit 2 blocks PreToolUse. A missing command can otherwise fail without blocking.
Retain §7's `adlc hook <event> || exit 2` on a compatible shell; Windows shell
selection still needs M3 conformance. Docs describe Git Bash discovery and
PowerShell fallback. They also offer version-gated `onFailure: block`; adopting
it requires an explicit M3 decision, not an untested M0 generator. §10 doctor
must refuse unsupported host setup; §15 keeps human merge as the backstop.

## CI and release

CI installs the lockfile, checks format/lint/types with warnings denied, runs
tests, builds, then runs the packed-bin smoke on ubuntu/windows/macos × Node
24/26. Ordinary tests use local processes/files only; registry and OpenSpec
spikes are manual evidence, not network-dependent CI tests.

Both workflows pin checkout and setup-node to full commit SHAs. Their v6 refs
were read from the official GitHub API:

```text
https://api.github.com/repos/actions/checkout/git/ref/tags/v6
d23441a48e516b6c34aea4fa41551a30e30af803
https://api.github.com/repos/actions/setup-node/git/ref/tags/v6
249970729cb0ef3589644e2896645e5dc5ba9c38
```

Release accepts `v*` tags, checks main ancestry and equality to package.json's
version, reruns checks and smoke, then publishes with provenance. Configure the
npm trusted publisher for this repository and release.yml, with permission to
publish directly, before the first automated release. The
manifest's repository URL matches the existing origin. No credentials or
publishing were exercised. See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/).

## Spec deviations

1. The npm name is `adlc-loop` because `adlc` is occupied (§12's rename rule);
   executable and CLI usage remain `adlc`, as requested. Existing reference
   docs still contain the original install examples and are outside M0's edit scope.
2. §11 says imports go only to lower layers but draws config → git within L1
   and setup → host within L5. The guard preserves those explicit exceptions,
   plus imports inside the tracker adapter family. Unknown modules and computed
   import paths fail rather than silently escaping the rule. `contracts` cannot
   import local runtime modules or Node I/O modules.
3. Product engines stay `node >=24`; developing with pinned Vite+ 1.5.1 needs
   Node 24.11+ or 26 (its declared engine range). CI resolves current 24/26.
4. No GitHub expect-absent run, hosted CI, publish, or live Claude conformance
   run was attempted under this task's boundaries. These are outstanding evidence,
   not failed toolchain spikes and not a reason to switch bundlers.

## Reproduction context

All commands below were run from `C:\Users\Jay\.t3\projects\adlc`, unless they
explicitly change directory. Before running temp-producing checks, set:

```powershell
$env:ADLC_TEST_TMPDIR = 'C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/m0'
```

Temporary repositories, tarballs, installed packages and fixtures were retained
under that parent for inspection. The initial test invocation omitted this
variable; its one `adlc-proc-wX5qx1` directory was subsequently moved intact into
the required parent. No temporary data was deleted.

`src/proc.ts` provides argv, cwd, inherited/overridden env, a direct-child timeout
and bounded stdout/stderr tails. Process-tree cancellation is not claimed by M0.
Budget measurements count non-blank lines; shipped prose is zero in M0 because
the skill, cards and agent templates arrive in later milestones. The guards also
test their own allowed/forbidden import cases using the TypeScript AST.

## Exact command transcripts

The following are observed outputs, with terminal color escapes removed and
line endings normalized. `exit 1` in the invalid OpenSpec fixture, occupied-ref
push and E404 probes is intentional; final quality checks all exit 0.

### environment

Command (PowerShell, repository root unless stated):

```powershell
node --version; npm --version; git --version; gh --version; npm exec -- vp --version
```

Observed output (exit 0):

```text
v26.13.0
11.20.0
git version 2.54.0.windows.1
gh version 2.98.0 (2026-08-20)
https://github.com/cli/cli/releases/tag/v2.98.0
vp v1.5.1

Local vite-plus:
  vite-plus  v1.5.1

Tools:
  vite             v8.3.7
  rolldown         v1.2.18
  vitest           v5.1.0
  oxfmt            v0.76.0
  oxlint           v1.91.0
  oxlint-tsgolint  v7.0.2005
  tsdown           v0.23.4
```

### name

Command (PowerShell, repository root unless stated):

```powershell
npm view adlc
```

Observed output (exit 0):

```text

adlc@3.7.2 | Apache-2.0 | deps: 13 | versions: 3
ADLC Framework CLI - Enterprise AI Agent Governance for Claude Code
https://github.com/1xOps/adlc-framework#readme

keywords: adlc, claude, claude-code, ai, governance, enterprise, agent, cli, configuration, template, mcp

bin: adlc, adlc-cli, adlc-config, runbooks, rb, create-claude-config, claude-config

dist
.tarball: https://registry.npmjs.org/adlc/-/adlc-3.7.2.tgz
.shasum: 54a8bc2215894839946e3e36cb22789cb01755ad
.integrity: sha512-dbxZ/rptEEu7iT4Ts7w8sBwTYZoiUHTHiGRuPGTs0CIF+ihXWS3vcNPAOf5XeORgUohV/xRWOyaFmMBZsY5QEg==
.unpackedSize: 5.6 MB

dependencies:
better-sqlite3: ^12.5.0, boxen: ^5.1.2, chalk: ^4.1.2, chokidar: ^4.0.3, commander: ^12.1.0, express: ^5.2.0, fs-extra: ^11.3.0, inquirer: ^8.2.7, js-yaml: ^4.1.1, open: ^8.4.2, ora: ^5.4.1, uuid: ^11.1.0, ws: ^8.19.0

maintainers:
- nnthanh101 <nnthanh101@gmail.com>

dist-tags:
latest: 3.7.2

published 7 months ago by nnthanh101 <nnthanh101@gmail.com>
```

### alternative-loop

Command (PowerShell, repository root unless stated):

```powershell
npm view adlc-loop
```

Observed output (exit 1):

```text
npm error code E404
npm error 404 Not Found - GET https://registry.npmjs.org/adlc-loop - Not found
npm error 404
npm error 404  The requested resource 'adlc-loop@*' could not be found or you do not have permission to access it.
npm error 404
npm error 404 Note that you can also install from a
npm error 404 tarball, folder, http url, or git url.
npm error A complete log of this run can be found in: C:\Users\Jay\AppData\Local\npm-cache\_logs\2026-11-10T21_13_23_605Z-debug-0.log
```

### alternative-flow

Command (PowerShell, repository root unless stated):

```powershell
npm view adlc-flow
```

Observed output (exit 1):

```text
npm error code E404
npm error 404 Not Found - GET https://registry.npmjs.org/adlc-flow - Not found
npm error 404
npm error 404  The requested resource 'adlc-flow@*' could not be found or you do not have permission to access it.
npm error 404
npm error 404 Note that you can also install from a
npm error 404 tarball, folder, http url, or git url.
npm error A complete log of this run can be found in: C:\Users\Jay\AppData\Local\npm-cache\_logs\2026-11-10T21_13_25_692Z-debug-0.log
```

### alternative-gates

Command (PowerShell, repository root unless stated):

```powershell
npm view adlc-gates
```

Observed output (exit 1):

```text
npm error code E404
npm error 404 Not Found - GET https://registry.npmjs.org/adlc-gates - Not found
npm error 404
npm error 404  The requested resource 'adlc-gates@*' could not be found or you do not have permission to access it.
npm error 404
npm error 404 Note that you can also install from a
npm error 404 tarball, folder, http url, or git url.
npm error A complete log of this run can be found in: C:\Users\Jay\AppData\Local\npm-cache\_logs\2026-11-10T21_13_27_889Z-debug-0.log
```

### packed-bin

Command (PowerShell, repository root unless stated):

```powershell
npm run smoke:packed-bin
```

Observed output (exit 0):

```text

> adlc-loop@0.0.0 smoke:packed-bin
> node scripts/packed-bin.mjs

> npm pack --pack-destination C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\adlc-packed-BRk27h

> adlc-loop@0.0.0 prepack
> npm run build


> adlc-loop@0.0.0 build
> vp pack

ℹ entry: src/cli.ts
ℹ target: node24
ℹ tsconfig: tsconfig.json
ℹ Build start
ℹ Cleaning 2 files
ℹ Granting execute permission to dist\cli.js
ℹ dist\cli.js  0.45 kB │ gzip: 0.26 kB
ℹ 1 files, total: 0.45 kB
✔ Build complete in 40ms
adlc-loop-0.0.0.tgz
npm notice
npm notice 📦  adlc-loop@0.0.0
npm notice Tarball Contents
npm notice 1.1kB LICENSE
npm notice 107B README.md
npm notice 450B dist/cli.js
npm notice 893B package.json
npm notice Tarball Details
npm notice name: adlc-loop
npm notice version: 0.0.0
npm notice filename: adlc-loop-0.0.0.tgz
npm notice package size: 1.5 kB
npm notice unpacked size: 2.5 kB
npm notice shasum: f5c51fa5242693cca37c870ed37c755d88fc8953
npm notice integrity: sha512-Ih0XaJKgdwhi0[...]wplz8Qpz38x/A==
npm notice total files: 4
npm notice
> npm install --offline --omit=dev --ignore-scripts --no-audit --no-fund C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\adlc-packed-BRk27h\adlc-loop-0.0.0.tgz

added 1 package in 577ms
> C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\adlc-packed-BRk27h\node_modules\.bin\adlc.cmd --version
0.0.0
> C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\adlc-packed-BRk27h\node_modules\.bin\adlc.cmd --help
Usage: adlc --help | --version

  --help     Show help
  --version  Show version
PASS packed-bin: installed bin, LF shebang, zero install-time dependencies
Retained smoke directory: C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\adlc-packed-BRk27h
```

### bundle-build

Command (PowerShell, repository root unless stated):

```powershell
npm exec -- vp pack "$env:ADLC_TEST_TMPDIR/bundle-probe.ts" --out-dir "$env:ADLC_TEST_TMPDIR/isolated" --no-config --shims --format esm --target node24
```

Observed output (exit 0):

```text
ℹ entry: ..\..\..\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\bundle-probe.ts
ℹ target: node24
ℹ tsconfig: tsconfig.json
ℹ Build start
ℹ Hint: consider adding deps.onlyBundle option to avoid unintended bundling of dependencies, or set deps.onlyBundle: false to disable this hint.
See more at https://tsdown.dev/options/dependencies#deps-onlybundle
Detected dependencies in bundle:
- yaml
- zod
- isexe
- which
- path-key
- cross-spawn
- shebang-regex
- shebang-command
ℹ ..\..\..\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\isolated\bundle-probe.mjs  369.74 kB │ gzip: 86.34 kB
ℹ 1 files, total: 369.74 kB
✔ Build complete in 211ms
```

### bundle-run

Command (PowerShell, repository root unless stated):

```powershell
node "$env:ADLC_TEST_TMPDIR/isolated/bundle-probe.mjs"
```

Observed output (exit 0):

```text
PASS yaml + zod bundled: {"bundled":true}
PASS cross-spawn .cmd: ["hello world","a&b","pipe|literal"] (exit 0)
```

### expect-absent

Command (PowerShell, repository root unless stated):

```powershell
& "$env:ADLC_TEST_TMPDIR/lease.ps1"
```

Observed output (exit 0):

```text
> git 'init' '--bare' '--initial-branch=main' 'C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\origin.git'
Initialized empty Git repository in C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/m0/lease-3e001ac2aed64ad197968be9a4802e75/origin.git/
exit 0
> git 'init' '--initial-branch=main' 'C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\clone'
Initialized empty Git repository in C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/m0/lease-3e001ac2aed64ad197968be9a4802e75/clone/.git/
exit 0
> git '-C' 'C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\clone' 'remote' 'add' 'origin' 'C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\origin.git'
exit 0
> git '-C' 'C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\clone' '-c' 'user.name=M0 Spike' '-c' 'user.email=m0@example.invalid' 'commit' '--allow-empty' '-m' 'first'
[main (root-commit) 2afe2f8] first
exit 0
> git '-C' 'C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\clone' 'push' 'origin' 'HEAD:refs/heads/adlc/t-1' '--force-with-lease=refs/heads/adlc/t-1:'
To C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\origin.git
 * [new branch]      HEAD -> adlc/t-1
exit 0
> git '-C' 'C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\clone' '-c' 'user.name=M0 Spike' '-c' 'user.email=m0@example.invalid' 'commit' '--allow-empty' '-m' 'second'
[main fcde437] second
exit 0
> git '-C' 'C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\clone' 'push' 'origin' 'HEAD:refs/heads/adlc/t-1' '--force-with-lease=refs/heads/adlc/t-1:'
To C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\origin.git
 ! [rejected]        HEAD -> adlc/t-1 (stale info)
error: failed to push some refs to 'C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\origin.git'
exit 1
> git --git-dir='C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\m0\lease-3e001ac2aed64ad197968be9a4802e75\origin.git' rev-parse refs/heads/adlc/t-1
2afe2f82a9885f8b0e3919b16707848b5397aeae
PASS expect-absent: first creation accepted; second (fast-forward) rejected; remote kept original SHA
```

### openspec-help

Command (PowerShell, repository root unless stated):

```powershell
Push-Location $env:ADLC_TEST_TMPDIR; npx --yes @fission-ai/openspec@1.17.0 --help; $code = $LASTEXITCODE; Pop-Location; exit $code
```

Observed output (exit 0):

```text
Usage: openspec [options] [command]

AI-native system for spec-driven development

Options:
  -V, --version                      output the version number
  --no-color                         Disable color output
  -h, --help                         display help for command

Commands:
  version [options]                  Report the installed OpenSpec version and
                                     update availability
  init [options] [path]              Initialize OpenSpec in your project
  update [options] [path]            Update OpenSpec instruction files
  install [version]                  Install the standalone openspec, which runs
                                     without Node.js (latest release unless
                                     [version] is given)
  list [options]                     List items (changes by default). Use
                                     --specs to list specs.
  view [options]                     Display an interactive dashboard of specs
                                     and changes
  change                             Manage OpenSpec change proposals
  archive [options] [change-name]    Archive a completed change and update main
                                     specs
  spec                               Manage and view OpenSpec specifications
  config [options]                   View and modify global OpenSpec
                                     configuration
  schema                             Manage workflow schemas [experimental]
  store                              Create and manage stores - standalone
                                     OpenSpec repos you register on this machine
  doctor [options]                   Report relationship health for the resolved
                                     OpenSpec root
  context [options]                  Print the working context for the resolved
                                     OpenSpec root
  workset [options]                  Compose, keep, and open personal working
                                     views (purely local)
  validate [options] [item-name]     Validate changes and specs
  show [options] [item-name]         Show a change or spec
  feedback [options] <message>       Submit feedback about OpenSpec
  completion                         Manage shell completions for OpenSpec CLI
  status [options]                   Display artifact completion status for a
                                     change
  instructions [options] [artifact]  Output enriched instructions for artifacts,
                                     apply, or archive
  templates [options]                Show resolved template paths for all
                                     artifacts in a schema
  schemas [options]                  List available workflow schemas with
                                     descriptions
  new                                Create new items
  help [command]                     display help for command
```

### openspec-validate-help

Command (PowerShell, repository root unless stated):

```powershell
Push-Location $env:ADLC_TEST_TMPDIR; npx --yes @fission-ai/openspec@1.17.0 validate --help; $code = $LASTEXITCODE; Pop-Location; exit $code
```

Observed output (exit 0):

```text
Usage: openspec validate [options] [item-name]

Validate changes and specs

Options:
  --all                     Validate all changes and specs
  --changes                 Validate all changes
  --specs                   Validate all specs
  --archived                Validate that archived changes have all tasks
                            completed (for pre-commit linting)
  --report <full|findings>  Select bulk report content: full|findings; combine
                            with --json for JSON
  --type <type>             Specify item type when ambiguous: change|spec
  --strict                  Enable strict validation mode
  --json                    Output validation results as JSON
  --concurrency <n>         Max concurrent validations (defaults to env
                            OPENSPEC_CONCURRENCY or 6)
  --no-interactive          Disable interactive prompts
  --store <id>              Store id to use as the OpenSpec root (a store is a
                            standalone OpenSpec repo you've registered)
  -h, --help                display help for command
```

### openspec-json

Command (PowerShell, repository root unless stated):

```powershell
Push-Location "$env:ADLC_TEST_TMPDIR/openspec-fixture"; npx --yes @fission-ai/openspec@1.17.0 validate m0-toolchain --strict --json --no-interactive; $code = $LASTEXITCODE; Pop-Location; exit $code
```

Observed output (exit 0):

```text
{
  "items": [
    {
      "id": "m0-toolchain",
      "type": "change",
      "valid": true,
      "issues": [],
      "durationMs": 54
    }
  ],
  "summary": {
    "totals": {
      "items": 1,
      "passed": 1,
      "failed": 0
    },
    "byType": {
      "change": {
        "items": 1,
        "passed": 1,
        "failed": 0
      }
    }
  },
  "version": "1.0",
  "root": {
    "path": "C:\\Users\\Jay\\AppData\\Local\\Temp\\claude\\a36aa472041430e5\\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\\scratchpad\\m0\\openspec-fixture",
    "source": "nearest"
  }
}
```

### openspec-invalid-json

Command (PowerShell, repository root unless stated):

```powershell
Set-Content -Encoding utf8 "$env:ADLC_TEST_TMPDIR/openspec-fixture/openspec/changes/m0-toolchain/specs/cli/spec.md" "## ADDED Requirements`n`n### Requirement: CLI version`nThe CLI SHALL print its package version."; Push-Location "$env:ADLC_TEST_TMPDIR/openspec-fixture"; npx --yes @fission-ai/openspec@1.17.0 validate m0-toolchain --strict --json --no-interactive; $code = $LASTEXITCODE; Pop-Location; exit $code
```

Observed output (exit 1):

```text
{
  "items": [
    {
      "id": "m0-toolchain",
      "type": "change",
      "valid": false,
      "issues": [
        {
          "level": "ERROR",
          "path": "cli/spec.md",
          "message": "ADDED \"CLI version\" must include at least one scenario"
        }
      ],
      "durationMs": 41
    }
  ],
  "summary": {
    "totals": {
      "items": 1,
      "passed": 0,
      "failed": 1
    },
    "byType": {
      "change": {
        "items": 1,
        "passed": 0,
        "failed": 1
      }
    }
  },
  "version": "1.0",
  "root": {
    "path": "C:\\Users\\Jay\\AppData\\Local\\Temp\\claude\\a36aa472041430e5\\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\\scratchpad\\m0\\openspec-fixture",
    "source": "nearest"
  }
}
```

### gh-merge

Command (PowerShell, repository root unless stated):

```powershell
gh pr merge --help
```

Observed output (exit 0):

```text
Merge a pull request on GitHub.

Without an argument, the pull request that belongs to the current branch
is selected.

When targeting a branch that requires a merge queue, no merge strategy is required.
If required checks have not yet passed, auto-merge will be enabled.
If required checks have passed, the pull request will be added to the merge queue.
To bypass a merge queue and merge directly, pass the `--admin` flag.


USAGE
  gh pr merge [<number> | <url> | <branch>] [flags]

FLAGS
      --admin                   Use administrator privileges to merge a pull request that does not meet requirements
  -A, --author-email text       Email text for merge commit author
      --auto                    Automatically merge only after necessary requirements are met
  -b, --body text               Body text for the merge commit
  -F, --body-file file          Read body text from file (use "-" to read from standard input)
  -d, --delete-branch           Delete the local and remote branch after merge
      --disable-auto            Disable auto-merge for this pull request
      --match-head-commit SHA   Commit SHA that the pull request head must match to allow merge
  -m, --merge                   Merge the commits with the base branch
  -r, --rebase                  Rebase the commits onto the base branch
  -s, --squash                  Squash the commits into one commit and merge it into the base branch
  -t, --subject text            Subject text for the merge commit

INHERITED FLAGS
      --help                     Show help for command
  -R, --repo [HOST/]OWNER/REPO   Select another repository using the [HOST/]OWNER/REPO format

LEARN MORE
  Use `gh <command> <subcommand> --help` for more information about a command.
  Read the manual at https://cli.github.com/manual
  Learn about exit codes using `gh help exit-codes`
  Learn about accessibility experiences using `gh help accessibility`
```

### gh-checks

Command (PowerShell, repository root unless stated):

```powershell
gh pr checks --help
```

Observed output (exit 0):

```text
Show CI status for a single pull request.

Without an argument, the pull request that belongs to the current branch
is selected.

When the `--json` flag is used, it includes a `bucket` field, which categorizes
the `state` field into `pass`, `fail`, `pending`, `skipping`, or `cancel`.

Additional exit codes:
	8: Checks pending

For more information about output formatting flags, see `gh help formatting`.

USAGE
  gh pr checks [<number> | <url> | <branch>] [flags]

FLAGS
      --fail-fast         Exit watch mode on first check failure
  -i, --interval int      Refresh interval in seconds in watch mode (default 10)
  -q, --jq expression     Filter JSON output using a jq expression
      --json fields       Output JSON with the specified fields
      --required          Only show checks that are required
  -t, --template string   Format JSON output using a Go template; see "gh help formatting"
      --watch             Watch checks until they finish
  -w, --web               Open the web browser to show details about checks

INHERITED FLAGS
      --help                     Show help for command
  -R, --repo [HOST/]OWNER/REPO   Select another repository using the [HOST/]OWNER/REPO format

JSON FIELDS
  bucket, completedAt, description, event, link, name, startedAt, state, workflow

LEARN MORE
  Use `gh <command> <subcommand> --help` for more information about a command.
  Read the manual at https://cli.github.com/manual
  Learn about exit codes using `gh help exit-codes`
  Learn about accessibility experiences using `gh help accessibility`
```

### gh-view

Command (PowerShell, repository root unless stated):

```powershell
gh pr view --help
```

Observed output (exit 0):

```text
Display the title, body, and other information about a pull request.

Without an argument, the pull request that belongs to the current branch
is displayed.

With `--web` flag, open the pull request in a web browser instead.

For more information about output formatting flags, see `gh help formatting`.

USAGE
  gh pr view [<number> | <url> | <branch>] [flags]

FLAGS
  -c, --comments          View pull request comments
  -q, --jq expression     Filter JSON output using a jq expression
      --json fields       Output JSON with the specified fields
  -t, --template string   Format JSON output using a Go template; see "gh help formatting"
  -w, --web               Open a pull request in the browser

INHERITED FLAGS
      --help                     Show help for command
  -R, --repo [HOST/]OWNER/REPO   Select another repository using the [HOST/]OWNER/REPO format

JSON FIELDS
  additions, assignees, author, autoMergeRequest, baseRefName, baseRefOid, body,
  changedFiles, closed, closedAt, closingIssuesReferences, comments, commits,
  createdAt, deletions, files, fullDatabaseId, headRefName, headRefOid,
  headRepository, headRepositoryOwner, id, isCrossRepository, isDraft, labels,
  latestReviews, maintainerCanModify, mergeCommit, mergeStateStatus, mergeable,
  mergedAt, mergedBy, milestone, number, potentialMergeCommit, projectCards,
  projectItems, reactionGroups, reviewDecision, reviewRequests, reviews, state,
  statusCheckRollup, title, updatedAt, url

LEARN MORE
  Use `gh <command> <subcommand> --help` for more information about a command.
  Read the manual at https://cli.github.com/manual
  Learn about exit codes using `gh help exit-codes`
  Learn about accessibility experiences using `gh help accessibility`
```

### install

Command (PowerShell, repository root unless stated):

```powershell
npm ci --ignore-scripts
```

Observed output (exit 0):

```text

added 97 packages, and audited 98 packages in 13s

25 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities
```

### final-check

Command (PowerShell, repository root unless stated):

```powershell
npm run check
```

Observed output (exit 0):

```text

> adlc-loop@0.0.0 check
> vp check --deny-warnings

pass: All 14 files are correctly formatted (374ms, 20 threads)
pass: Found no warnings, lint errors, or type errors in 7 files (904ms, 20 threads)
```

### final-lint

Command (PowerShell, repository root unless stated):

```powershell
npm run lint
```

Observed output (exit 0):

```text

> adlc-loop@0.0.0 lint
> vp lint --deny-warnings
```

### final-fmt

Command (PowerShell, repository root unless stated):

```powershell
npm run fmt -- --check
```

Observed output (exit 0):

```text

> adlc-loop@0.0.0 fmt
> vp fmt --check

Checking formatting...

All matched files use the correct format.
Finished in 383ms on 14 files using 20 threads.
```

### final-typecheck

Command (PowerShell, repository root unless stated):

```powershell
npm run typecheck
```

Observed output (exit 0):

```text

> adlc-loop@0.0.0 typecheck
> tsc --noEmit
```

### final-test

Command (PowerShell, repository root unless stated):

```powershell
npm test
```

Observed output (exit 0):

```text

> adlc-loop@0.0.0 test
> vp test run


 RUN  v5.1.0 C:/Users/Jay/.t3/projects/adlc


 Test Files  3 passed (3)
      Tests  19 passed (19)
   Start at  02:47:51
   Duration  1.03s (tests 46%, import 33%, transform 20%, worker 1%)
```

### final-build

Command (PowerShell, repository root unless stated):

```powershell
npm run build
```

Observed output (exit 0):

```text

> adlc-loop@0.0.0 build
> vp pack

ℹ entry: src/cli.ts
ℹ target: node24
ℹ tsconfig: tsconfig.json
ℹ Build start
ℹ Cleaning 2 files
ℹ Granting execute permission to dist\cli.js
ℹ dist\cli.js  0.45 kB │ gzip: 0.26 kB
ℹ 1 files, total: 0.45 kB
✔ Build complete in 39ms
```


## Isolated bundle probe fixture

Stored at `$env:ADLC_TEST_TMPDIR/bundle-probe.ts`. Absolute imports bind this fixture to the packages and wrapper actually tested.

```typescript
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'C:/Users/Jay/.t3/projects/adlc/node_modules/yaml/dist/index.js';
import { z } from 'C:/Users/Jay/.t3/projects/adlc/node_modules/zod/index.js';
import { proc } from 'C:/Users/Jay/.t3/projects/adlc/src/proc.ts';
const value = z.object({ bundled: z.boolean() }).parse(parse('bundled: true'));
assert.equal(value.bundled, true);
const cmd = join(import.meta.dirname, 'echo args.cmd');
writeFileSync(cmd, '@echo off\r\nnode -e "console.log(JSON.stringify(process.argv.slice(1)))" %*\r\n');
const result = await proc([cmd, 'hello world', 'a&b', 'pipe|literal']);
assert.equal(result.code, 0);
assert.deepEqual(JSON.parse(result.stdout), ['hello world', 'a&b', 'pipe|literal']);
console.log('PASS yaml + zod bundled: ' + JSON.stringify(value));
console.log('PASS cross-spawn .cmd: ' + result.stdout.trim() + ' (exit ' + result.code + ')');

```

## Bare-repository probe driver

Stored at `$env:ADLC_TEST_TMPDIR/lease.ps1`. It creates only local temporary repositories.

```powershell
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:ADLC_TEST_TMPDIR ('lease-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $root | Out-Null
$bare = Join-Path $root 'origin.git'
$clone = Join-Path $root 'clone'
function Invoke-Git([string[]]$Argv, [int]$Expected = 0) {
  Write-Output ('> git ' + (($Argv | ForEach-Object { "'" + $_.Replace("'", "''") + "'" }) -join ' '))
  & git @Argv 2>&1 | ForEach-Object { Write-Output $_.ToString() }
  $code = $LASTEXITCODE
  Write-Output "exit $code"
  if ($code -ne $Expected) { throw "Expected $Expected, got $code" }
}
Invoke-Git -Argv @('init', '--bare', '--initial-branch=main', $bare)
Invoke-Git -Argv @('init', '--initial-branch=main', $clone)
Invoke-Git -Argv @('-C', $clone, 'remote', 'add', 'origin', $bare)
Invoke-Git -Argv @('-C', $clone, '-c', 'user.name=M0 Spike', '-c', 'user.email=m0@example.invalid', 'commit', '--allow-empty', '-m', 'first')
$first = & git -C $clone rev-parse HEAD
Invoke-Git -Argv @('-C', $clone, 'push', 'origin', 'HEAD:refs/heads/adlc/t-1', '--force-with-lease=refs/heads/adlc/t-1:')
Invoke-Git -Argv @('-C', $clone, '-c', 'user.name=M0 Spike', '-c', 'user.email=m0@example.invalid', 'commit', '--allow-empty', '-m', 'second')
Invoke-Git -Argv @('-C', $clone, 'push', 'origin', 'HEAD:refs/heads/adlc/t-1', '--force-with-lease=refs/heads/adlc/t-1:') -Expected 1
$remote = & git --git-dir=$bare rev-parse refs/heads/adlc/t-1
Write-Output "> git --git-dir='$bare' rev-parse refs/heads/adlc/t-1"
Write-Output $remote
if ($remote -ne $first) { throw 'Existing ref moved' }
Write-Output 'PASS expect-absent: first creation accepted; second (fast-forward) rejected; remote kept original SHA'

```
### budget-counts

Command (PowerShell, repository root unless stated):

```powershell
$runtime = (Get-ChildItem src -Recurse -File | Get-Content | Where-Object { $_.Trim() }).Count; "Runtime source: $runtime / 4000 non-blank lines"; "Shipped agent prose: 0 / 900 non-blank lines (no M0 prose artifacts)"
```

Observed output (exit 0):

```text
Runtime source: 66 / 4000 non-blank lines
Shipped agent prose: 0 / 900 non-blank lines (no M0 prose artifacts)
```

