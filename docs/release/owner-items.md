# Owner-only items before v0.1.0

These need the owner's identity, credentials or machines. Agents cannot do them. Kept here until release.

1. Remove the stray unencrypted key an agent created on 2026-11-13: `Remove-Item ~/.ssh/adlc_approve*`
   (no repo trusts it).
2. Create the real approval key with a passphrase and publish its public line in `.adlc/allowed_signers` on
   the base branch (README "Signed approvals").
3. Push `bootstrap` and open the PR to `main` (nothing has been pushed).
4. Hosted CI: run the CI workflow on GitHub for Linux and macOS, Node 24 and current; set branch protection
   (PR-only base, required check, empty bypass list) so `adlc doctor` passes on a hosted origin; set the CI
   owner variable for the trust anchor (`templates/ci.yml`).
5. Live host sessions: one real Claude Code session and one real Codex session through a ticket, to confirm
   the hooks and skill load as tested with stubs.
6. One real GitHub landing (GitHub tracker, PR merge, issue close).
7. Live SSH remote machine handoff (tested with an ssh stub only).
8. `npm publish` as `adlc-loop` (the name `adlc` is taken).
