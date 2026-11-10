---
title: Environments never destroy data
type: grilling
status: closed
blocked_by: [16]
---
# Environments never destroy data

## Question

`git worktree remove` on a clean tree deleted ignored databases; Compose project names collided across repos; Windows long paths failed after setup.

## Resolution

`env down` only runs the `stop` hook. `--rm` removes the worktree only when it is clean, pushed, and every untracked or ignored file matches `env.disposable`; a human may force. `COMPOSE_PROJECT_NAME` carries a hash of the clone's common dir. Default root `../{repo}.wt/{key}`; doctor checks Windows long paths. `features.envs/remote/worktrees` and the env receipt are deleted.
Rulings **R29** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: P1, P11, P14, L12, L13, L25 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §6, §8, §10](../../design/DESIGN.md).
