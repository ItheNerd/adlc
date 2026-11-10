# Landscape research for an agent "software factory" CLI + skill pack

Research date: 2026-11-11. Sources are primary (official docs, GitHub repos/releases, npm registry) unless marked "secondary". Anything not confirmed is marked UNVERIFIED. Version numbers are the npm `latest` / GitHub latest release at fetch time. Note: much of the page content was read through a summarising fetch tool, so exact wording should be re-checked before it is quoted in a spec.

---

## 1. Vite+ (VoidZero)

**Status and version**
- npm `vite-plus` latest = **1.5.1**, MIT, bins `vp`, `vpr`, `vpx`, engines Node `^22.18.0 || ^24.11.0 || >=26.0.0`, description "The Unified Toolchain for the Web". https://registry.npmjs.org/vite-plus/latest
- GitHub releases: v1.5.1 (2026-11-09: two high-severity security fixes in package-manager downloads and `vp env use`, restores interactive input in `vp run`, fixes `vp migrate` merges), v1.5.0 (2026-11-04: `vite-plus/register` to run TypeScript via Node, Homebrew tap), v1.4.0 (2026-10-23: `vpx` for running TS/JS files, `vp check --deny-warnings`). https://github.com/voidzero-dev/vite-plus/releases (read via API https://api.github.com/repos/voidzero-dev/vite-plus/releases)
- 1.0 stable: InfoQ dated 2026-10-14 reports VoidZero released Vite+ 1.0 as the first stable version (beta about 3 months earlier), MIT, "a stability milestone, not a finished product"; remote caching, `vp release`, `vp docs` still planned. https://infoq.com/news/2026/10/cloudflare-viteplus-stable (secondary). Exact 1.0 date is inconsistent across secondary sources (one says Sept 28). UNVERIFIED against the VoidZero announcement post. The same InfoQ article says Cloudflare acquired VoidZero (no deal terms). Secondary.
- License: MIT (README says "fully open-source under the MIT license"). https://github.com/voidzero-dev/vite-plus
- Bundles Vite, Vitest, Oxlint, Oxfmt, Rolldown, tsdown, and Vite Task in the one `vite-plus` package. https://viteplus.dev/guide/

**Commands (`vp`)** per README https://github.com/voidzero-dev/vite-plus
- Start: `create`, `migrate`, `config`, `hooks`, `staged`, `install`/`i`, `env`
- Develop: `dev`, `check` (lint + fmt + typecheck style gate), `lint`, `fmt`, `test`
- Execute: `run` (task runner), `exec`, `node`, `dlx`, `cache`
- Build: `build` (apps), `pack` (libraries / standalone artifacts, wraps tsdown), `preview`
- Dependencies: `add`, `remove`, `update`, `dedupe`, `outdated`, `list`, `why`, `info`, `link`, `unlink`, `rebuild`, `pm`
- Maintain: `toolchain`, `upgrade`, `implode`

**Scaffolding** https://viteplus.dev/guide/create
- `vp create` built-in templates: `vite:monorepo`, `vite:application`, `vite:library`, `vite:generator` (monorepo only).
- Flags: `--no-interactive`, `--directory <dir>`, `--package-manager pnpm|npm|yarn|bun`, `--approve-builds`, `--no-agent --no-editor --no-git --no-hooks`, `--list`.
- The page does not say whether `vite:library` generates a `bin` field. UNVERIFIED: expect to add `bin` by hand and verify the output.

**Config shape** (single `vite.config.ts`, `defineConfig` from `'vite-plus'`): keys `plugins`, `test` (Vitest), `lint` (Oxlint), `fmt` (Oxfmt), `run` (tasks with `command`, `cache`, `dependsOn`), `staged` (pre-commit commands), plus `pack` for tsdown. https://github.com/voidzero-dev/vite-plus ; https://viteplus.dev/guide/pack ; https://viteplus.dev/guide/run
- `vp pack` config lives in the `pack` block; docs say not to use a separate `tsdown.config.ts` with Vite+. Options shown: `dts`, `format` (`['esm','cjs']`), `sourcemap`, `entry`, `--watch`; `exe: true` builds a standalone executable (needs Node >= 25.7.0, via tsdown's experimental exe option). https://viteplus.dev/guide/pack
- `vp run`: `package.json` scripts run as-is (uncached unless `--cache`); tasks under `run.tasks` in `vite.config.ts` are cached by default, with `dependsOn`, workspace filters (`-r`, `-t`, `--filter`), default concurrency 4. https://viteplus.dev/guide/run

**Windows**: PowerShell installer `irm https://vite.plus/ps1 | iex` or `vp-setup.exe` (unsigned, SmartScreen warning); prebuilt binaries for Windows x64/arm64 "with varying support tiers". https://viteplus.dev/guide/ . (README lists a different installer URL, `https://viteplus.dev/install.ps1`; the discrepancy is unresolved.) Windows-specific bugs/limits: UNVERIFIED.

**Production-readiness for an npm-published CLI**
- Stable 1.x (1.5.1 on 2026-11-09), MIT, high release cadence (three minors in about 3 weeks, including security fixes). Viable as the dev toolchain. Consumers of the published package do not need Vite+; they just get the `dist/` output.
- Risks: fast churn; a bundled runtime/pm manager (`vp env`) that installs runtimes in its own folders (InfoQ); `vp migrate` may need follow-up on big projects; upstream bundle includes 0.x pieces (oxfmt 0.78.0 on npm, i.e. pre-1.0; oxlint 1.93.0). 
- Fallback equivalent (all individually usable): `tsdown` 0.23.7 (MIT, Node ^22.18||^24.11||>=26), `vitest` 5.1.0 (MIT), `oxlint` 1.93.0, `oxfmt` 0.78.0 (MIT), plus `tsc --noEmit`. npm registry pages for each: https://registry.npmjs.org/tsdown/latest , /vitest/latest , /oxlint/latest , /oxfmt/latest.

---

## 2. TOON (Token-Oriented Object Notation)

- Spec: **v4.4, dated 2026-10-08, "Working Draft"** (Johann Schopplich, MIT), provisional media type `text/toon`, ext `.toon`, UTF-8. Language-agnostic conformance tests in the spec repo `tests/`. https://github.com/toon-format/spec/blob/main/SPEC.md
- README: "stable, but also an idea in progress". https://github.com/toon-format/toon
- npm `@toon-format/toon` latest **4.4.0**, published 2026-10-08, MIT, 22 versions total. https://registry.npmjs.org/@toon-format/toon . CLI package: `@toon-format/cli`.
- API (https://toonformat.dev/reference/api):
  - `encode(input, {indentSize=2, delimiter=',' | '\t' | '|', replacer?}) => string`; `encodeLines()` (iterable of lines)
  - `decode(input, {indentSize=2, strict=true}) => JsonValue`; `decodeFromLines`, `decodeStreamSync`, `decodeStream` (events)
  - `keyFolding` / `expandPaths`: NOT in the API page fetched; UNVERIFIED.
- Strict mode (default on): throws `ToonDecodeError` (extends SyntaxError, has `line`, `source`) for bad escapes, unterminated strings, missing colons, malformed headers, `[N]` length or row/cell count mismatches, delimiter mismatch, indentation errors, duplicate sibling keys. `strict:false` applies five recoveries (ignore declared N, last-write-wins duplicates, lenient indentation, ignore blank lines inside arrays, deeper first line). Everything else still errors. Same page.
- Format: tabular arrays `users[2]{id,name,role}:` then one row per line; eligible only for uniform arrays of objects with primitive (or uniformly nested) columns; otherwise list form. https://github.com/toon-format/spec/blob/main/SPEC.md ; https://toonformat.dev/guide/format-overview
- Savings (project's own benchmarks, o200k_base tokenizer, https://github.com/toon-format/toon): about 32.7% fewer tokens than pretty JSON on mixed data, 58.7% fewer on flat tabular data; vs compact JSON +1.6% MORE on mixed data; vs CSV +5.9% more on flat tabular; accuracy 72.2% vs 71.4% for JSON on 244 retrieval questions across 4 models. These are vendor figures, not independently verified.
- Where it does NOT help: deeply nested / non-uniform data (compact JSON often wins), semi-uniform arrays, pure tables (CSV smaller, TOON adds about 5-10% for length/field declarations), and latency may be worse on some local models. README itself says to measure. 
- Maturity/risk: single-maintainer ownership of the org, spec still "Working Draft" and revising quickly (4.4 in Oct 2026; 22 npm releases), media type unregistered, models are mostly trained on JSON/YAML/Markdown, strict length declarations mean model-generated TOON is fragile. Recommendation: use only for read-only prompt payloads that are large uniform arrays (issue lists, task tables); keep JSON as the machine interchange format; never require agents to author TOON.

---

## 3. OpenSpec (Fission-AI/OpenSpec)

- npm `@fission-ai/openspec` latest **1.17.0**, MIT, Node >= 22.12.0, bin `openspec`. https://registry.npmjs.org/@fission-ai/openspec/latest
- Releases: v1.17.0 (2026-11-09; `openspec update` upgrades from any release since 0.12; warns that `/opsx:*` command files are removed in **OpenSpec 2.0**), v1.16.1 (2026-11-07), v1.16.0 (2026-10-30; npm install needs Node 22.12+; `validate` exits 1 on invalid `config.yaml`). https://api.github.com/repos/Fission-AI/OpenSpec/releases . Risk: a 2.0 is announced with breaking removal of command files.
- CLI reference (https://github.com/Fission-AI/OpenSpec/blob/main/docs/cli.md):
  - Setup: `init [path]` (`--tools`, `--profile core|custom`, `--force`; no JSON), `update` (`--dry-run --json`)
  - Browse: `list [--specs|--changes] [--json]`, `show [item] [--type change|spec] [--json] [--deltas-only]`, `view` (interactive only)
  - `validate [item] [--all --changes --specs --archived --strict --json --concurrency N --no-interactive]`
  - `archive [change] [-y] [--skip-specs] [--no-validate]` (no JSON output)
  - Workflow: `new change <name> [--description --goal --schema --json]`, `status --change <id> [--json]`, `instructions [artifact|apply|archive] --change <id> [--json]`, `templates [--schema] [--json]`, `schemas [--json]`
  - `schema init|fork|validate|which` (`--json`), `config path|list|get|set|unset|reset|edit|profile`, `doctor`, `context`, `store ...` and `workset ...` (both beta), `completion`, `feedback`.
- JSON shapes documented: `status --json` returns `{changeName, schemaName, isPlanningComplete, isComplete, applyRequires[], artifacts[{id, outputPath, status: done|blocked|..., requires[], missingDeps[]}]}`; `validate --all --json` returns `{version, results:{changes:[{name,valid,warnings[]}]}, summary:{total,valid,invalid}}`. Shapes for `list/show/instructions/templates/schemas` are NOT documented in cli.md: UNVERIFIED, inspect real output before depending on them.
- Directory model (https://github.com/Fission-AI/OpenSpec/blob/main/docs/concepts.md): `openspec/specs/<domain>/spec.md` (source of truth), `openspec/changes/<name>/{proposal.md, design.md, tasks.md, .openspec.yaml, specs/<domain>/spec.md}`, `openspec/changes/archive/YYYY-MM-DD-<name>/`. Delta spec headers: `## ADDED Requirements`, `## MODIFIED Requirements`, `## REMOVED Requirements` (RENAMED not documented there; UNVERIFIED), requirements as `### Requirement: <name>` with SHALL/MUST text, scenarios `#### Scenario: <name>` with Given/When/Then. Archive merges deltas into main specs then moves the folder. `.openspec.yaml` keys: `schema`, `created`, `skip_specs`, `retire_capabilities`, custom `x-*`.
- Customisation (https://github.com/Fission-AI/OpenSpec/blob/main/docs/customization.md): a schema is a folder with `schema.yaml` + `templates/`; top-level `name, version, description, artifacts[], apply{requires, tracks}`; each artifact `{id, generates (glob ok), template, instruction, requires[]}`. Locations: project `openspec/schemas/<name>/` (recommended), user `~/.local/share/openspec/schemas/`, built-in `spec-driven`. Resolution: `--schema` flag, then change `.openspec.yaml`, then `openspec/config.yaml`, then default. `config.yaml`: `schema`, `context`, `rules` (per-artifact), `operations.apply|archive.guidance`. Start with `openspec schema fork spec-driven <name>`.
- Agent integration (https://github.com/Fission-AI/OpenSpec/blob/main/docs/supported-tools.md): about 40 tools; writes `openspec-*` skills into each tool's skills dir (Claude `.claude/skills/`, Codex/Zed/shared `.agents/skills/`, Cursor `.cursor/skills/`, OpenCode `.opencode/skills/`, etc.) and `/opsx:*` commands where supported; does NOT create/edit `AGENTS.md`. Core profile commands: propose, explore, apply, update, sync, archive; custom adds new, continue, ff, verify, bulk-archive, onboard. https://github.com/Fission-AI/OpenSpec/blob/main/docs/commands.md
- Programmatic driving (inference from the above): shell out to `openspec status/instructions/validate --json` (`--no-interactive`, `-y` for archive), read/write the markdown files directly, define a custom schema for the factory's own artifacts. No documented library API: UNVERIFIED whether a stable programmatic Node API exists; treat the CLI + file layout as the interface. The `store`/`workset` features are beta.

---

## 4. Agent Skills ecosystem

**Open standard** https://agentskills.io/specification
- `skill-name/SKILL.md` (+ optional `scripts/`, `references/`, `assets/`). YAML frontmatter: `name` (required, <=64 chars, lowercase letters/digits/hyphens, no leading/trailing/double hyphen, must match directory), `description` (required, <=1024), `license`, `compatibility` (<=500), `metadata` (string-to-string map), `allowed-tools` (space-separated, experimental). Progressive disclosure: metadata about 100 tokens at startup, body recommended <5000 tokens / <500 lines, resources on demand. Validator: `skills-ref validate`.

**Claude Code skills** https://code.claude.com/docs/en/skills : locations `.claude/skills/`, `~/.claude/skills/`, plugin `skills/`, enterprise. Extra frontmatter beyond the standard (Claude-Code-only; claude.ai/API uploads reject them): `when_to_use`, `argument-hint`, `arguments`, `disable-model-invocation`, `user-invocable`, `allowed-tools`, `disallowed-tools`, `model`, `effort`, `context: fork`, `agent`, `background`, `hooks`, `paths`, `shell`. Custom commands and skills are merged (`.claude/commands/x.md` == skill `x`). Does Claude Code read `.agents/skills/`? The official skills page does not list it. Open GitHub issues (#31005, #16345, #56193, #53950 in anthropics/claude-code) show it is requested and, as of the search, not confirmed shipped. One blog claims AGENTS.md fallback since v2.1.277: UNVERIFIED. Plan on Claude Code NOT reading `.agents/skills`.

**`skills` CLI** https://github.com/vercel-labs/skills : npm `skills` 1.8.0, MIT, Node >= 22.20. Commands `add <owner/repo|source> [--skill] [-a agent] [-g]`, `find`, `list`, `update`, `check`, `remove`, `init`, `use <source>@<skill>`; experimental `experimental_sync` (skills shipped by npm deps) and `experimental_install` (restore from lock). Lock file `skills-lock.json` version 2, per skill `computedHash` (SHA-256 of installed files). Symlink-vs-copy behaviour: UNVERIFIED.
- Per its `docs/agents.md` (https://raw.githubusercontent.com/vercel-labs/skills/main/docs/agents.md): Claude Code uses `.claude/skills/` (separate dir); Codex, Cursor, OpenCode, Gemini CLI, GitHub Copilot and about 75 others use project `.agents/skills/`. Global dirs differ per agent (Codex `~/.agents/skills/`, Claude `~/.claude/skills/`, OpenCode `~/.config/opencode/skills/`, ...).

**Claude Code plugins/marketplaces** https://code.claude.com/docs/en/plugins-reference ; https://code.claude.com/docs/en/plugin-marketplaces
- Plugin = dir with optional `.claude-plugin/plugin.json` (`name` only required; kebab-case; names starting `claude-`/`anthropic-` etc. are reserved/error), components in default dirs: `skills/`, `commands/`, `agents/`, `hooks/hooks.json`, `.mcp.json`, `.lsp.json`, `output-styles/`, `workflows/`, `monitors/`, `bin/` (on PATH), `settings.json`. Env vars `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}`, `${CLAUDE_PROJECT_DIR}`. Plugin skills are namespaced `/plugin-name:skill`. Plugin subagents ignore `hooks`, `mcpServers`, `permissionMode`.
- Marketplace = `.claude-plugin/marketplace.json` with `name`, `owner`, `plugins[{name, source}]`; sources: relative path, `github`, `git-subdir`, `url`, `archive`, `npm`, `command`. Install: `claude plugin marketplace add <owner/repo>` then `claude plugin install <name>@<marketplace>`. Validate with `claude plugin validate`.
- Team auto-install via project settings (`extraKnownMarketplaces`/`enabledPlugins`): documented on a separate page, not fetched; UNVERIFIED here.

**Codex** (docs now at learn.chatgpt.com; developers.openai.com/codex/* 308-redirects there)
- Skills https://learn.chatgpt.com/docs/build-skills : discovered in repo `.agents/skills` (cwd up to repo root), user `$HOME/.agents/skills`, admin `/etc/codex/skills`, plus bundled system skills; follows symlinks; optional `agents/openai.yaml` (`interface`, `policy.allow_implicit_invocation`, `dependencies.tools`); plugins package skills + MCP.
- AGENTS.md https://learn.chatgpt.com/docs/agent-configuration/agents-md : global `~/.codex/AGENTS.override.md` or `AGENTS.md`; per-directory root-to-cwd concatenation (one file per dir: override, AGENTS.md, then `project_doc_fallback_filenames`); `project_doc_max_bytes` default 32 KiB.
- Subagents https://learn.chatgpt.com/docs/agent-configuration/subagents : TOML files in `.codex/agents/` or `~/.codex/agents/`; required `name`, `description`, `developer_instructions`; optional `model`, `model_reasoning_effort`, etc.; `sandbox_mode`, `approval_policy`, `mcp_servers` are NOT overridable per agent (inherited); settings under `[agents]` (`enabled`, `max_concurrent_threads_per_session`, `default_subagent_model`, ...). Local clients only.

**Most portable ship format (recommendation)**
1. Author skills once as standard-compliant `SKILL.md` directories (only name/description/license/compatibility/metadata; no Claude-only frontmatter in the portable copy).
2. Canonical source dir in the repo (e.g. `skills/<name>/`); install targets: `.agents/skills/` (Codex, Cursor, OpenCode, Gemini CLI, Copilot, ...) and `.claude/skills/` (Claude Code; copy or symlink; on Windows symlinks may need dev mode, so copy by default).
3. Distribute via a public GitHub repo so `npx skills add <owner>/<repo>` works for 75+ agents, and additionally a Claude Code plugin + `marketplace.json` pointing at the same `skills/` dir for the Claude-native route (hooks/agents/commands only work there).
4. Put always-on instructions in `AGENTS.md`, and make `CLAUDE.md` a one-line import or pointer to it (Claude Code native AGENTS.md support is UNVERIFIED).
5. Guards (hooks/subagents) are NOT portable: ship per-tool files (Claude `.claude/settings.json`/plugin hooks, Codex `.codex/hooks.json`, `.codex/agents/*.toml`) generated from one source.

---

## 5. Hooks and subagents as deterministic guards

**Claude Code hooks** https://code.claude.com/docs/en/hooks
- Events: `SessionStart/End`, `Setup`, `UserPromptSubmit`, `Stop`, `StopFailure`, `PreToolUse`, `PermissionRequest`, `PermissionDenied`, `PostToolUse`, `PostToolUseFailure`, `PostToolBatch`, `SubagentStart`, `SubagentStop`, `TaskCreated`, `TaskCompleted`, `TeammateIdle`, `InstructionsLoaded`, `ConfigChange`, `PreCompact/PostCompact`, `CwdChanged`, `FileChanged`, `WorktreeCreate/Remove`, `Pre/PostModelSwitch`, `Notification`, `Elicitation`, etc.
- Handler types: `command` (stdin JSON; exec form `command`+`args` or shell form), `http`, `mcp_tool`, `prompt` (single-turn LLM), `agent` (experimental).
- Exit codes: 0 success (stdout JSON parsed, or plain text added as context for some events); **2 = blocking** (stderr is the reason; blocks PreToolUse, keeps Claude working on Stop; on PostToolUse only informs since the tool already ran); any other code = non-blocking error (exit 1 does NOT block). `"onFailure":"block"` makes any failure a block.
- JSON on stdout (exit 0): universal `continue`, `stopReason`, `systemMessage`; `decision:"block"`+`reason` for UserPromptSubmit/PostToolUse/Stop/SubagentStop etc.; `hookSpecificOutput` with `hookEventName`, `permissionDecision` (`allow|deny|ask|defer`), `permissionDecisionReason`, `updatedInput`, `additionalContext` (cap 10,000 chars).
- Stdin fields: `session_id, transcript_path, cwd, permission_mode, hook_event_name, agent_id/agent_type` (in subagents), and for tools `tool_name, tool_input, tool_use_id`.
- Matchers: exact names or `A|B`, else JS regex (unanchored); `if` field with permission-rule syntax (e.g. `Bash(git *)`). Settings sources: user, project `.claude/settings.json`, local, managed, plugin `hooks/hooks.json`, skill/subagent frontmatter.
- Windows: default shell is bash if Git Bash is present else PowerShell; exec form cannot spawn `.cmd/.bat` shims (call `node script.js`); with no Git Bash, a failing PreToolUse hook blocks because only exit 0/2 count as verdicts.
- Caveats: `@file` mentions do not trigger PreToolUse (use Read deny rules). `${CLAUDE_PROJECT_DIR}` stays at the original root inside worktrees; use `cwd` from stdin. https://code.claude.com/docs/en/worktrees

**Claude Code subagents** https://code.claude.com/docs/en/sub-agents
- Markdown + YAML in `.claude/agents/` (project), `~/.claude/agents/`, plugin `agents/`, `--agents` JSON, managed. Required `name`, `description`. Optional: `tools` (allowlist), `disallowedTools`, `model` (`sonnet|opus|haiku|fable|<id>|inherit`), `effort` (`low|medium|high|xhigh|max`), `permissionMode`, `maxTurns`, `skills`, `mcpServers`, `hooks`, `memory`, `isolation: worktree`, `background`, `omitClaudeMd`. Unknown fields silently ignored. Nesting depth default 3 (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`), 20 concurrent. Model resolution: per-call, frontmatter, `CLAUDE_CODE_SUBAGENT_MODEL`, main.

**Codex equivalents** https://learn.chatgpt.com/docs/hooks
- Events: SessionStart/End, SubagentStart/Stop, PreToolUse, PermissionRequest, PostToolUse, Pre/PostModelRequest, Pre/PostCompact, UserPromptSubmit, Stop, Interrupt. Config in `hooks.json` or `[hooks]` in `config.toml`, at `~/.codex/` and `<repo>/.codex/`; project hooks load only when the project `.codex/` layer is trusted, and hooks must be reviewed with `/hooks`. Same exit-2-blocks convention and `hookSpecificOutput` (`permissionDecision`, `updatedInput`, `additionalContext`). Windows overrides via `command_windows`. Enabled by default; disable with `[features] hooks=false`. Stability level not stated: UNVERIFIED. Subagents: see section 4 (TOML under `.codex/agents/`).
- Design implication: the hook protocol is deliberately near-identical (stdin JSON, exit 2 blocks, `hookSpecificOutput`), so one Node guard script can serve both tools with a thin per-tool config file.

---

## 6. Worktrees and parallel dev environments

- **git worktree** itself (https://git-scm.com/docs/git-worktree): `add/list/remove/lock/prune`. Shares `.git`; no env/ports/dependencies handling.
- **Claude Code built-in** (https://code.claude.com/docs/en/worktrees): `claude --worktree <name>` creates `.claude/worktrees/<name>` on branch `worktree-<name>` from the default branch (`worktree.baseRef: fresh|head`), supports `--worktree "#1234"` for PRs, `isolation: worktree` on subagents, `.worktreeinclude` (gitignore syntax; copies only files that match AND are gitignored, e.g. `.env`), `WorktreeCreate`/`WorktreeRemove` hooks replace the git logic (then `.worktreeinclude` is NOT processed), enforces isolation (blocks edits/git redirects into the main checkout), lock + stale-sweep cleanup. Claude-only.
- **Worktrunk** (https://worktrunk.dev/, v0.81.0 per site; MIT OR Apache-2.0): `wt switch -c`, `wt list`, `wt merge`, `wt remove`; hooks `pre/post-switch, pre/post-start, pre/post-commit, pre/post-merge, pre/post-remove` in `.config/wt.toml` (project, needs approval) and `~/.config/worktrunk/config.toml`; template vars (`{{ branch }}`, `{{ worktree_path }}`, ...) and `hash_port` filter (port 10000-19999 per branch); `wt step copy-ignored` shares build caches (CoW filesystems only: APFS/btrfs/XFS, so not NTFS). Windows: `wt` collides with Windows Terminal, Winget installs `git-wt`. https://worktrunk.dev/hook/
- **Docker Compose isolation**: project name precedence `-p` > `COMPOSE_PROJECT_NAME` > top-level `name:` > directory basename; names lowercase letters/digits/dash/underscore. Per-worktree name + port offset via env interpolation gives isolated stacks. https://docs.docker.com/compose/how-tos/project-name/
- **Devcontainers** (https://containers.dev/implementors/json_reference/): `image/features/postCreateCommand/forwardPorts/containerEnv`; the spec page does not address worktrees: UNVERIFIED how well they combine. Heavy for a CLI to depend on.
- **mise** (v2026.11.6 on 2026-11-10; https://mise.jdx.dev/tasks/): `mise.toml` `[tasks.*]`, file tasks, `depends`, auto-installs tools on `mise run`. Good for pinning Node/tool versions; Windows task details UNVERIFIED.
- Conductor-style setup scripts: no primary source gathered (Conductor docs not fetched). UNVERIFIED. The idea (a per-repo setup script + archive script run on workspace create/delete, with env like a workspace port base) maps directly to worktrunk hooks and Symphony's `after_create` hook.

**Recommendation (thinnest reusable layer)**: use plain `git worktree` plus ONE repo-local config of three shell hooks (`after_create`, `before_run`, `before_remove`, mirroring Symphony) and a deterministic env derivation (`COMPOSE_PROJECT_NAME=<repo>-<slug>`, `PORT_BASE = 10000 + hash(slug) % 10000`, same formula as worktrunk's `hash_port` so users of worktrunk get identical ports). Copy gitignored env files with a `.worktreeinclude`-compatible list (same file Claude Code reads; the factory reads it for non-Claude agents). Optionally delegate creation to worktrunk if present (`wt switch -c`) but do not require it. Do not require devcontainers or mise; detect and use them if the repo has them.

---

## 7. Issue tracker interfaces

**GitHub (`gh` + REST)**
- `gh` latest release v2.103.3 (2026-10-26). https://api.github.com/repos/cli/cli/releases/latest . `gh issue` subcommands: create, list, status, close, comment, delete, develop, edit, lock, pin, reopen, transfer, unlock, unpin, view. https://cli.github.com/manual/gh_issue
- Native relationship flags exist in the official manual per a search result snippet: `gh issue create --parent <n|url> --blocked-by <nums> --blocking <nums>` and `gh issue edit --add-blocked-by ...` (https://cli.github.com/manual/gh_issue_create , https://cli.github.com/manual/gh_issue_edit , tracking issue https://github.com/cli/cli/issues/11757, PR https://github.com/cli/cli/pull/13057). The introducing version is UNVERIFIED (third parties say 2.94/2.95). Verify with `gh issue create --help` at install time and fall back to REST.
- REST sub-issues (API version header `X-GitHub-Api-Version: 2026-03-10`): `GET .../issues/{n}/parent`, `GET|POST .../sub_issues` (body `sub_issue_id`, `replace_parent`), `DELETE .../sub_issue`, `PATCH .../sub_issues/priority` (`after_id`/`before_id`). Sub-issue must belong to the same owner. https://docs.github.com/en/rest/issues/sub-issues
- REST dependencies: `GET|POST .../issues/{n}/dependencies/blocked_by` (body `issue_id`, the numeric ID not number), `DELETE .../blocked_by/{issue_id}`, `GET .../dependencies/blocking`. https://docs.github.com/en/rest/issues/issue-dependencies
- Gotchas: `sub_issue_id`/`issue_id` are database IDs, not issue numbers; add/remove can hit secondary rate limits. GitHub Projects v2 fields (status columns) are GraphQL; not researched: UNVERIFIED.

**Linear**: remote MCP server `https://mcp.linear.app/mcp` (Streamable HTTP; SSE endpoint deprecated; read-only at `/mcp/readonly`); OAuth 2.1 with dynamic client registration, or `Authorization: Bearer` with an OAuth token/API key. Tool list not published on that page. https://linear.app/docs/mcp . An official Linear CLI: not mentioned in sources read; UNVERIFIED. Symphony's reference targets Linear. Linear GraphQL API is the alternative: not fetched.

**Local markdown tracker conventions**: no standard exists. Options seen: Beads (`bd`, Dolt-backed, hash IDs like `bd-a1b2`, `bd ready --json`, `bd dep add`, v1.3.4 on 2026-11-04; https://github.com/steveyegge/beads) and Task Master (`tasks.json`, `.taskmaster/`, license MIT+Commons Clause). For a lean tracker: one markdown file per issue with YAML frontmatter (`id, title, status, parent, blocked_by[], labels, assignee`) in `issues/` (or `.factory/issues/`).

**Thin tracker-adapter interface** (informed by Symphony's adapter, https://github.com/openai/symphony/blob/main/SPEC.md: fetch candidates, fetch states by IDs, fetch terminal issues, adapters normalize):
```
Issue { id, key, title, body, state: open|in_progress|blocked|done|cancelled,
        labels[], parentId?, blockedBy[] (ids), url, updatedAt, assignee? }
listCandidates(filter) -> Issue[]          // ready = open, all blockedBy done
getByIds(ids) -> Issue[]                   // for reconciliation
create(issue) / update(id, patch)          // title, body, state, labels
link(parent|blockedBy) / unlink(...)
comment(id, text)
claim(id, owner) -> bool                   // atomic lock (label, assignee, or file lock)
capabilities { subIssues, dependencies, atomicClaim }  // degrade gracefully
```
Keep scheduling read-only against the tracker and let the agent mutate via provider tools, as Symphony does ("core scheduler only reads"). Implement three adapters: `markdown` (default, zero deps), `github` (shell out to `gh`, REST fallback), `linear` (MCP/GraphQL, optional).

---

## 8. Node CLI building blocks

- **Node versions** (https://nodejs.org/en/about/previous-releases, read 2026-11-11): v26 "Lithium" released 2026-05-05, shown as LTS; v24 "Krypton" LTS; v22 "Jod" LTS; v25 EOL. Active/Maintenance phase not distinguished by the page. Target `engines: ">=22.18"` (type stripping on by default there; matches vite-plus/tsdown/vitest engine ranges) and develop on 24 or 26.
- **Type stripping** https://nodejs.org/api/typescript.html : stable (Stability 2) since v25.2.0 and v24.12.0; enabled by default since v23.6.0 / v22.18.0 (`--no-strip-types` disables); `--experimental-transform-types` (enums, namespaces, parameter properties) was added v22.7.0 and **removed in v26.0.0**. Limits: erasable syntax only (no enums, runtime namespaces, parameter properties), `tsconfig` ignored (no `paths`), `.ts` extension required in imports, `import type` required for types (use `verbatimModuleSyntax` + `erasableSyntaxOnly`), no `.tsx`, **refuses TypeScript inside `node_modules`** (so published packages must ship JS, e.g. via `tsdown`/`vp pack`). Good for running repo scripts/tests directly; still build before publishing.
- **`util.parseArgs`**: stable since v20.0.0 (added v18.3.0); `options` with `type` string|boolean, `multiple`, `short`, `default`; `strict` (default true), `allowPositionals`, `allowNegative` (added v22.4.0/v20.16.0), `tokens`. No subcommand support: write a small dispatcher (first positional = command, then parseArgs per command). https://nodejs.org/api/util.html
- **`node:sqlite`**: added v22.5.0, no flag since v23.4.0/v22.13.0, docs mark it Stability 1.2 "Release candidate" (v25.7.0 entry). Docs now show the class as `Database` with `DatabaseSync` a deprecated alias (DEP0210); `StatementSync`->`Statement` (DEP0211). API: `exec`, `prepare`, `run/get/all/iterate`, `close`. All synchronous; extensions need `allowExtension:true`. WAL notes not read: UNVERIFIED. https://nodejs.org/api/sqlite.html . Caveat: because of the rename, write `import * as sqlite from 'node:sqlite'` and pick whichever class exists, or pin Node >= the renamed release (version of rename UNVERIFIED).
- **TOML/YAML**: Node has no built-in YAML or TOML parser (only `util.parseEnv` for dotenv). Packages: `yaml` 2.9.1 (ISC, no runtime deps) and `smol-toml` 1.9.1 (BSD-3-Clause, no runtime deps). https://registry.npmjs.org/yaml/latest , https://registry.npmjs.org/smol-toml/latest . Recommendation: config as JSON (or JSONC) to need no parser at all; use `yaml` only if reading SKILL.md frontmatter / OpenSpec config is required; `smol-toml` if TOML is chosen.
- **Schema validation**: `zod` 4.6.7 (MIT) with built-in `z.toJSONSchema(schema, {target: draft-2020-12|draft-07|draft-04|openapi-3.0, io: input|output, unrepresentable: throw|any, cycles, reused, override})`, throws on bigint/date/transform unless `unrepresentable:'any'`; `z.fromJSONSchema` is experimental. https://zod.dev/json-schema ; `valibot` 1.5.0 (MIT) needs the separate `@valibot/to-json-schema` package and does not support transforms (https://valibot.dev/guide/json-schema/); `arktype` 2.2.9 (MIT) has built-in `type.toJsonSchema()` (draft 2020-12; fallback options for unrepresentable types are on its config page, not fetched) (https://arktype.io/docs/type-api). Recommendation: zod 4 (built-in JSON Schema for editor `$schema` support; most widely understood), bundled at build so it is not a user-facing dependency; valibot if bundle size matters. Emit `schema.json` at build time and point `$schema` in the config file to it.

---

## 9. Prior art

(Each: what it is, single best idea, main pitfall. "Pitfall" statements are my assessment from the cited README unless stated.)

- **OpenAI Symphony** (Apache-2.0; README: "low-key engineering preview for testing in trusted environments"; Elixir reference impl experimental). A long-running daemon that polls an issue tracker, creates a deterministic per-issue workspace and runs a coding agent per issue. SPEC.md "Draft v1": `WORKFLOW.md` (YAML front matter `tracker, polling, workspace, hooks, agent, codex` + prompt template body, hot-reloaded), hooks `after_create/before_run/after_run/before_remove`, claim/running/retry-queued/released state machine with exponential backoff, global and per-state concurrency caps. **Best idea**: the repo-owned `WORKFLOW.md` contract (config + prompt in one versioned file) with a tracker-read-only scheduler and crash-safe claim/retry reconciliation. **Pitfall**: spec leaves sandbox/approval policy and ticket editing to the implementer, and assumes a Linear-style tracker and "harness engineering"-ready repos; preview quality. https://github.com/openai/symphony ; https://github.com/openai/symphony/blob/main/SPEC.md
- **BMAD-METHOD** (MIT; npm `bmad-method` 6.12.4; V7 alpha announced for about mid-Nov 2026). Agile-style multi-persona method installed with `npx bmad-method install` (Node 20.12+, Python 3.10+) that walks clarify, plan, build/verify, learn, with specialised product/architecture/UX/dev/test agents. **Best idea**: scale-adaptive process depth (light path for small changes, full planning for big initiatives) with decisions persisted as durable context. **Pitfall**: process and token weight, and the project is mid-transition to V7 with breaking changes (the README itself warns); token-cost claims UNVERIFIED. https://github.com/bmad-code-org/BMAD-METHOD
- **GitHub Spec Kit** (MIT; release v1.3.3 on 2026-11-09; Python 3.11+, `uv tool install specify-cli`, `specify init`). Spec-driven development toolkit with commands constitution, specify, plan, tasks, implement, converge across many agents. **Best idea**: a "constitution" of project principles plus a converge loop that repeats implement/converge until the spec is satisfied. **Pitfall**: slash commands are per-agent syntax and run interactively one at a time; unvetted community extension catalog; Python toolchain dependency for a Node stack. https://github.com/github/spec-kit
- **Task Master** (`task-master-ai` 0.43.1; license "MIT with Commons Clause", so not OSI open source and you cannot resell/host it). PRD to task graph (`parse-prd`), `next`, dependencies, complexity analysis, MCP server. **Best idea**: dependency-aware `next` task selection with PRD parsing into a task graph. **Pitfall**: needs LLM API keys unless using Claude Code/Codex, the default MCP surface is 36 tools (about 21k tokens) unless trimmed (`TASK_MASTER_TOOLS`), and the Commons Clause license blocks reuse of code. https://github.com/eyaltoledano/claude-task-master
- **claude-squad** (AGPL-3.0; v1.0.20 on 2026-08-20). TUI (`cs`) that runs many agents (Claude Code, Codex, Gemini, Aider, OpenCode, Amp) each in its own tmux session and git worktree. **Best idea**: tmux session + worktree + branch as the unit of isolation, agent-agnostic via a launch command/profile. **Pitfall**: needs tmux (no Windows mention; Windows support UNVERIFIED), AGPL licensing makes code reuse hard, auto-accept mode is experimental. https://github.com/smtg-ai/claude-squad
- **Vibe Kanban** (BloopAI, Apache-2.0). Kanban board that launches 10+ coding agents per workspace (branch, terminal, dev server). **Best idea**: the issue card as the launch surface for an isolated workspace. **Pitfall**: **sunsetting**; the company announced shutdown on 2026-04-10, remote services ended after 30 days, project continues community-maintained and local-only; no business model. https://github.com/BloopAI/vibe-kanban ; https://www.vibekanban.com/blog/shutdown
- **Gas Town** (steveyegge/gastown, MIT; v1.2.1 on 2026-06-06). Multi-agent workspace manager with a Mayor coordinator, ephemeral-session "polecat" workers, a per-rig Witness that detects stuck agents, a Refinery merge queue (Bors-style bisecting) and convoys that bundle beads; state persists in git-backed hooks. **Best idea**: a dedicated merge-queue/verification gate role and a watchdog for stuck agents, with work state in git rather than in agent memory. **Pitfall**: complexity and cost at "20-30 agents" scale (a project claim, not benchmarked); native Windows is "minimal CLI-only", full workflows need WSL/tmux; depends on `bd` 0.57+. https://github.com/steveyegge/gastown
- **Beads (`bd`)** (MIT; v1.3.4 on 2026-11-04). Distributed graph issue tracker for agents on Dolt (embedded default, optional server), hash IDs (`bd-a1b2`, hierarchical `bd-a3f8.1.1`), `bd ready --json`, `bd update --claim` (atomic), `bd dep add`, git-remote sync via `refs/dolt/data`; JSONL is only an export. **Best idea**: `ready` = no open blockers plus atomic claim, with collision-free IDs so parallel agents and branches do not conflict. **Pitfall**: a Dolt dependency and its own sync model, schema-version guard blocks older binaries, HTTP backend experimental; heavy for a thin tracker adapter. https://github.com/steveyegge/beads
- **Also relevant, not in the requested list**: OpenSpec itself (section 3).

---

## Recommendations

**Leanest credible stack**
- Language/runtime: TypeScript (erasable syntax only), Node >= 22.18 (develop on 24/26), ESM.
- Toolchain: **Vite+ (`vp`) 1.5.x is usable** (stable 1.x, MIT, Windows installer): `vp create vite:library`, `vp check`, `vp test`, `vp pack` for the npm build, `vp run` for tasks, single `vite.config.ts`. Pin the version, since cadence is fast. If anything blocks adoption, the fallback is tsdown + vitest + oxlint + oxfmt + `tsc --noEmit` (same tools underneath, so the migration cost is low). Verify that `vp pack` output with a `bin` entry works on Windows before committing (UNVERIFIED).
- CLI: no framework; `node:util` `parseArgs` + a small command dispatcher. Zero-dependency where possible.
- State: files in git first (markdown/JSON). Use `node:sqlite` only if an index/queue is needed, and treat it as release-candidate API.
- Config: JSON/JSONC validated by **zod 4**, with `z.toJSONSchema` emitted at build for editor `$schema`. Add `yaml` only to read frontmatter; avoid TOML.
- Prompt payloads: JSON by default; TOON optionally, only for large uniform arrays going into prompts, behind a flag, never as an interchange or agent-written format.

**Delegate, do not rebuild**
- Spec-driven change lifecycle (proposal/design/tasks/delta specs/validate/archive): **OpenSpec 1.17** via CLI `--json`, with a custom project schema for factory artifacts. Pin the version and watch for the 2.0 command-file removal.
- Skill distribution: **Agent Skills standard** + `npx skills add` (portable to Codex, Cursor, OpenCode, Gemini, Copilot via `.agents/skills`), plus a Claude Code plugin/marketplace for `.claude/skills`, hooks and subagents. Ship from one canonical `skills/` dir.
- Guards: one Node guard script invoked by Claude Code hooks (PreToolUse/Stop/SubagentStop; exit 2 or `permissionDecision:"deny"`) and Codex hooks (same protocol); subagent definitions generated into `.claude/agents/*.md` and `.codex/agents/*.toml`.
- Worktrees: plain `git worktree` + three lifecycle hooks + deterministic per-worktree `COMPOSE_PROJECT_NAME`/port offset (worktrunk-compatible `hash_port`); optionally use worktrunk or Claude's `--worktree`/`.worktreeinclude` when available.
- Tracker: adapter interface with `markdown` (default), `github` (`gh` + REST for sub-issues and blocked-by), optional `linear` (official MCP). Borrow Symphony's read-only scheduler + claim/retry model and Beads' `ready` + atomic `claim` semantics rather than depending on Dolt.
- Orchestration ideas to copy: Symphony `WORKFLOW.md`, Gas Town's merge-queue/verification gate and stuck-agent watchdog, Spec Kit's constitution + converge loop. Avoid: Task Master's license, AGPL claude-squad code, Vibe Kanban as a dependency (sunset), BMAD's weight.

**Open items to verify before design freeze**
1. Does the current Claude Code release read `.agents/skills/` or AGENTS.md natively (docs say no mention; issues open).
2. Exact JSON shapes of `openspec list/show/instructions --json`, and whether a RENAMED delta header exists.
3. Whether `vp create vite:library` + `vp pack` produce a working `bin` CLI on Windows.
4. TOON `keyFolding`/`expandPaths` options and the real token savings on our own payloads (measure with the target model's tokenizer).
5. Which `gh` version introduced `--parent/--blocked-by`; the Projects v2 status field path.
6. Vite+ 1.0 official announcement date and the Windows installer URL discrepancy.
7. Conductor, Linear CLI, and Claude Code team marketplace auto-install settings (not researched from primary sources).
