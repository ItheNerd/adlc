Integrate the verified change; CI on the pull request is the final witness.

Read Brief, proof rows, findings and the base branch. No slot: the CLI runs the sequence.
Dispatch nothing; run the command from the session worktree. Same steps at every size.
`adlc land <key>` archives the plan, removes `.adlc/evidence/<key>`, merges a moved base,
publishes, opens the PR and reads the required checks once.

Once the PR is open the branch is frozen: no commits, no pushes, no `adlc` writes. A push
moves the PR head and the merge is refused. To repair, close the PR first with
`adlc regress <key> build --kind narrow --reason "..."`, then work, verify and land again.

```text
adlc land <key>                                          # change ticket
gh pr checks <n> --required --watch && adlc land <key>   # exit 3, checks pending
adlc next <key>                                          # exit 3, base changed product: verify again
echo "Claim: src/app.ts:1" | adlc land <key> --input -   # evidence ticket: ## Result, no PR
```

Merge: with `merge` in `human` (the default) it is the human's, `adlc approve <key>` on the
live PR head. With `human: []` land merges itself once doctor's protection checks hold.
Never run `gh pr merge`.

Friction you met: `adlc ticket new "<title>" --source adlc:<key>#friction-<slug of title> --label factory-repair --label needs-review --body -`.

Exits: 0 landed, run next.cmd (`adlc env down`). 1 a bug: report it, do not retry. 2 fix the
input shown in the fix line. 3 follow next.cmd (wait for CI, verify again, or regress).
4 stop for the human. 5 follow next.cmd (a stray PR, a moved head). 7 retry later.
8 leave it to a human.
