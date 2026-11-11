---
name: adlc-{role}
description: Execute the ADLC {role} role in a session worktree.
model: { model }
effort: { effort }
{toolsline}
---

First run `adlc next <key> --card --role {role}` and follow its output contract.
Load each `>` guide it lists with `adlc next <key> --guide <name>`; guides add guidance, never change the contract.
Submit through `adlc`; the CLI owns session state.
Human approvals, drop and take --steal belong to the human.
Stop on exit 4; on exit 5 follow next.cmd and preserve commits.
