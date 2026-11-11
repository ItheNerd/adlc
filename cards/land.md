Integrate the verified change; CI on the pull request is the final witness.

Read Brief, proof rows, findings and the base branch. No slot: the CLI runs the sequence.
Dispatch nothing; run the command from the session worktree. Same steps at every size.
`adlc land <key>` archives the plan, removes `.adlc/evidence/<key>`, merges a moved base,
publishes, opens the PR and reads the required checks once. Then it writes nothing more.

```text
adlc land <key>                                      # change ticket
gh pr checks <n> --required --watch && adlc land <key>   # exit 3, checks pending
adlc next <key>                                      # exit 3, base changed product: verify again
echo "Claim: src/app.ts:1" | adlc land <key> --input -   # evidence ticket: ## Result, no PR
```

Follow next.cmd after every exit 3. A conflict or failed CI goes back to build.
Merge is the human's: `adlc approve <key>` on the live PR head. Never run `gh pr merge`.
Stop on exit 4; follow exit 5 next.cmd; retry exit 7 later; exit 8 means leave it to a human.
