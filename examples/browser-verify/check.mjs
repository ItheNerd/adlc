import { parseArgs } from 'node:util';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
let browser;
try {
  const {
    positionals: [scenario],
    values: v,
  } = parseArgs({
    allowPositionals: true,
    options: { url: { type: 'string' }, out: { type: 'string' }, help: { type: 'boolean' } },
  });
  if (v.help)
    process.stdout.write(
      'node examples/browser-verify/check.mjs scenario.mjs --url http://localhost:3000 --out evidence-dir\nBROWSER_VERIFY_PROJECT names the project with Playwright installed. Scenario exports async run(page) => {correct,detail}.\n',
    );
  else {
    if (!scenario || !v.url || !v.out) throw new Error('Supply scenario, --url and --out');
    const require = createRequire(
      join(resolve(process.env.BROWSER_VERIFY_PROJECT ?? '.'), 'package.json'),
    );
    const { chromium } = require('playwright'),
      consoleRows = [];
    browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('console', (msg) => consoleRows.push({ type: msg.type(), text: msg.text() }));
    page.on('pageerror', (error) => consoleRows.push({ type: 'error', text: error.message }));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    await page.goto(v.url);
    const { run } = await import(pathToFileURL(resolve(scenario)).href),
      result = await run(page);
    if (typeof result?.correct !== 'boolean' || typeof result.detail !== 'string')
      throw new Error('Scenario must return {correct:boolean,detail:string}');
    await mkdir(v.out, { recursive: true });
    await page.screenshot({ path: join(v.out, 'result.png'), fullPage: true });
    const { metrics } = await cdp.send('Performance.getMetrics');
    await writeFile(join(v.out, 'console.json'), JSON.stringify(consoleRows, null, 2) + '\n');
    await writeFile(
      join(v.out, 'metrics.json'),
      JSON.stringify({ ...result, metrics }, null, 2) + '\n',
    );
    process.stdout.write(
      JSON.stringify({ ...result, screenshot: join(v.out, 'result.png') }) + '\n',
    );
    process.exitCode = result.correct ? 0 : 2;
  }
} catch (e) {
  process.stderr.write(`${e.message}\nNEXT: node examples/browser-verify/check.mjs --help\n`);
  process.exitCode = 2;
} finally {
  await browser?.close();
}
