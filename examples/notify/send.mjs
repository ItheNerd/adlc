export async function send(channel, body) {
  try {
    const url = process.env[`${channel.toUpperCase()}_WEBHOOK_URL`];
    if (!url) throw new Error('Missing webhook URL');
    const [key, stage, reason] = process.argv.slice(2);
    if (!key || !stage || !reason) throw new Error('Expected key, stage and reason');
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': channel === 'ntfy' ? 'text/plain' : 'application/json' },
      body: body(`ADLC ${key}: ${stage} needs a human (${reason})`),
      signal: AbortSignal.timeout(4000),
    }).then((response) => {
      if (!response.ok) throw new Error('Webhook refused');
    });
  } catch {
    process.stderr.write(`${channel} notification failed; check webhook environment and service\n`);
    process.exitCode = 1;
  }
}
