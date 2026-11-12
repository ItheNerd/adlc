# ADR 0027: Dogfood fixes

Accepted, 2026-11-12. Fixes the friction of the first real ticket through ADLC
([RUN.md](../dogfood/RUN.md)) under ruling R60: the source cap is **5,300** for this pass only,
each fix prefers data, templates or a better NEXT over code, and a whole-repo simplification
pass afterwards brings the total back to R58's 5,200. The dogfood patch is applied with the
reviewer's R1 fixed (`reason()` takes one parameter).

## Decisions

- **F1** The tests' fixture config is `test/fixtures/adlc.yaml`; `fixture.own-config` keeps
  every test off the root file. The root `adlc.yaml` is this repo's dogfood config (PLAN §2):
  `check` and `test:fast` (budget, layers, guardrails) as the code profile, `full` on demand,
  the guardrail tests and `adlc.yaml` protected, `env.hooks.create: [npm, ci, --ignore-scripts]`.
- **F2** A red proof in a worktree whose `env.hooks.create` has not run (no `.adlc.env`) prints
  `adlc env up <key> && adlc proof …` and does not count toward escalation (also F8); without a
  create hook the why names `env.hooks.create`. Doctor row 19 warns when a known lockfile exists
  and the hook is empty. The lockfile list is data in `templates/doctor.json`; core names no
  package manager.
- **F3** The AGENTS block template puts blank lines around the check list, which Markdown
  formatters otherwise insert. `init` adds `.adlc/` to `.prettierignore` (read by Prettier and
  oxfmt) because session frontmatter quoting cannot be stable for every formatter config.
  Doctor compares generated files ignoring whitespace, so a reflowed block is not drift.
- **F4** With `machines` configured, `init` creates `adlc.id` only after `adlc.machine` is set,
  so the claim holder's machine part and proof's `adlc.machine` are the same name; doctor's
  machine row then proposes a configured name. `session.machine` is the one reader of the name.
- **F5** The git pre-commit fallback runs the node and CLI paths that installed it (it is
  local, never committed). The committed Claude hooks still call `adlc` from PATH, because an
  absolute path would differ per clone; doctor row 7 now checks that `adlc` resolves. Both stay
  fail-closed.
- **F9** `adlc update <key>` merges `origin/<base.branch>` into the session branch in its
  worktree and sets `base.sha` to that tip. `sync` was not used: DESIGN §5 folds `sync` into
  `status --sync` and `take`. A conflict aborts the merge and prints the `git merge`; update
  refuses at land, which merges the base itself. Proof stamps include the base, so proofs rerun.
- **F10** `build.scope` lists the offending paths; when any of them changed on the base since
  `base.sha`, NEXT is `adlc update <key>` instead of a material regress.
- **F11** A git `identity unknown` failure is `git.identity` (exit 3, not 7) with a NEXT that
  sets `user.name`/`user.email`; doctor row 1 checks `git var GIT_COMMITTER_IDENT`.
- Minors: F7 cites accept `path:first-last` (the last line must resolve); F12 doctor warns when
  the local `origin/HEAD` names another branch than the remote's HEAD; F13 `next` reads a
  landed session as done; F14 `ticket show` leads to `start`; F15 a data-less refusal prints its
  id and the human-only reason once; F16 the verify NEXT names open findings; F18 the verify card
  conditions the hook attestation on `attest: hook`; F21 every stop's NEXT is
  `approve --input -`.
- Skipped: F6 (regenerating from an unpublished config would make doctor disagree with the
  published config it gates on; needs a ruling on init's publish order); F17 (O1's documented
  exception: a stage card is the next step until its input exists); F19 (squashing the
  non-GitHub push would break `done` = default branch contains the session tip); F20 (a
  dropped ticket's fate needs a ruling, not a message); F22 (machine load, not product).

## Budget

The runtime total is measured in RUN.md's re-run section and in `test/budget.test.ts`; per-module
caps are measured size rounded up to ten. The refusal catalogue cap rises to its measured size for
`git.identity`.
