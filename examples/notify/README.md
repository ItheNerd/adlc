# Human-stop notifications

Copy this directory into your project, then choose a channel in `adlc.yaml`:

```yaml
notify:
  on_wait: [node, examples/notify/slack.mjs, '{key}', '{stage}', '{reason}']
```

Use an absolute script path when sessions run from different worktrees. Replace
`slack.mjs` with `discord.mjs` or `ntfy.mjs` for those services. Set
`SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, or `NTFY_WEBHOOK_URL` in the CLI's
environment; ntfy's URL includes the topic. Keep secrets out of YAML and argv.
The scripts need Node 24+ and use native fetch. HTTP calls have a four-second
deadline; ADLC bounds the whole command to five seconds. Failures print a generic
stderr message without the secret URL. Tests replace fetch; they never use the network.

The argv runs without a shell after a newly committed human stop. Polling or
retrying an open stop does not send again. Notifications are best-effort and carry
no authority: delivery or failure cannot approve, clear, or bypass a stop, change
the command's exit code, or replace signed approvals and required CI. A crash
between committing and sending can lose a notification; delivery has no retries.
The command is project-owned executable code and inherits the caller's access.
