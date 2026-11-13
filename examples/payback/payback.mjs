import { parseArgs } from 'node:util';
const names =
  'build-days day-rate hours-per-month people hourly-rate revenue-per-month incident-cost incident-chance confidence'.split(
    ' ',
  );
try {
  const { values: v } = parseArgs({
    options: {
      ...Object.fromEntries(names.map((n) => [n, { type: 'string' }])),
      help: { type: 'boolean' },
    },
  });
  if (v.help)
    process.stdout.write(
      `node examples/payback/payback.mjs ${names.map((n) => `--${n} value`).join(' ')}\nConfidence: measured, estimated, guessed, unknown; incident-chance is 0..1.\n`,
    );
  else {
    const number = (name, fallback = '0') => {
      const value = v[name] ?? fallback;
      if (!/^\d+(?:\.\d+)?$/.test(value)) throw new Error(`Invalid --${name}`);
      return [BigInt(value.replace('.', '')), 10n ** BigInt(value.split('.')[1]?.length ?? 0)];
    };
    const mul = (a, b) => [a[0] * b[0], a[1] * b[1]];
    const add = (a, b) => [a[0] * b[1] + b[0] * a[1], a[1] * b[1]];
    const chance = number('incident-chance');
    if (chance[0] > chance[1]) throw new Error('--incident-chance must be 0..1');
    const confidence = v.confidence ?? 'estimated',
      weights = { measured: 1n, estimated: 2n, guessed: 5n };
    if (!Object.hasOwn(weights, confidence) && confidence !== 'unknown')
      throw new Error('Invalid --confidence');
    const cost = mul(number('build-days'), number('day-rate'));
    const time = mul(mul(number('hours-per-month'), number('people', '1')), number('hourly-rate'));
    const monthly = add(
      add(time, number('revenue-per-month')),
      mul(number('incident-cost'), chance),
    );
    let verdict = 'find-out-first',
      months = null;
    if (confidence !== 'unknown') {
      const numerator = cost[0] * monthly[1] * weights[confidence],
        denominator = cost[1] * monthly[0];
      if (!denominator) verdict = "don't-build: no monthly value";
      else {
        const gcd = (a, b) => (b ? gcd(b, a % b) : a);
        const divisor = gcd(numerator, denominator);
        months =
          numerator % denominator
            ? `${numerator / divisor}/${denominator / divisor}`
            : String(numerator / denominator);
        verdict =
          numerator <= 3n * denominator
            ? 'build'
            : numerator <= 12n * denominator
              ? 'smallest-slice'
              : "don't-build";
      }
    }
    process.stdout.write(JSON.stringify({ verdict, months, confidence }) + '\n');
  }
} catch (e) {
  process.stderr.write(`${e.message}\nNEXT: node examples/payback/payback.mjs --help\n`);
  process.exitCode = 2;
}
