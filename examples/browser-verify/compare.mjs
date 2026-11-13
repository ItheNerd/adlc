import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
try {
  const { positionals, values: v } = parseArgs({
    allowPositionals: true,
    options: { metric: { type: 'string', default: 'TaskDuration' }, help: { type: 'boolean' } },
  });
  if (v.help)
    process.stdout.write(
      'node examples/browser-verify/compare.mjs baseline.json changed.json [--metric TaskDuration]\nEach JSON file is an array of numeric samples or metrics.json objects. At least five samples per side.\n',
    );
  else {
    if (positionals.length !== 2) throw new Error('Supply baseline and changed sample files');
    const summarize = (path) => {
      const samples = JSON.parse(readFileSync(path, 'utf8'))
          .map((x) =>
            typeof x === 'number' ? x : x.metrics?.find((m) => m.name === v.metric)?.value,
          )
          .filter(Number.isFinite)
          .sort((a, b) => a - b),
        n = samples.length;
      return {
        median: n ? (samples[Math.floor((n - 1) / 2)] + samples[Math.floor(n / 2)]) / 2 : null,
        min: samples[0] ?? null,
        max: samples.at(-1) ?? null,
        n,
      };
    };
    const [baseline, changed] = positionals.map(summarize);
    process.stdout.write(
      JSON.stringify({
        baseline,
        changed,
        verdict: Math.min(baseline.n, changed.n) < 5 ? 'inconclusive' : 'compared',
      }) + '\n',
    );
  }
} catch (e) {
  process.stderr.write(`${e.message}\nNEXT: node examples/browser-verify/compare.mjs --help\n`);
  process.exitCode = 2;
}
