import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
const scratch = process.env.ADLC_TEST_TMPDIR ?? tmpdir();
import { join, resolve } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { proc } from '../src/proc.js';
test('browsercheck.runnable-binds-screenshot-and-console', async () => {
  const dir = await mkdtemp(join(scratch, 'adlc-browser-')),
    module = join(dir, 'node_modules/playwright');
  await mkdir(module, { recursive: true });
  await writeFile(join(module, 'package.json'), '{"main":"index.cjs"}');
  await writeFile(join(dir, 'package.json'), '{}');
  await writeFile(
    join(module, 'index.cjs'),
    `const fs=require('node:fs'); exports.chromium={launch:async()=>({newPage:async()=>({on(event,cb){if(event==='console')this.log=cb},goto:async function(url){this.log({type:()=> 'log',text:()=>url})},screenshot:async({path})=>fs.writeFileSync(path,'screenshot'),context:()=>({newCDPSession:async()=>({send:async()=>({metrics:[{name:'TaskDuration',value:2}]})})})}),close:async()=>fs.writeFileSync(${JSON.stringify(join(dir, 'closed'))},'yes')})};`,
  );
  const scenario = join(dir, 'scenario.mjs');
  await writeFile(
    scenario,
    'export async function run(page) { return {correct:true,detail:"button works"}; }',
  );
  const run = () =>
    proc(
      [
        process.execPath,
        resolve('examples/browser-verify/check.mjs'),
        scenario,
        '--url',
        'http://localhost:3000',
        '--out',
        join(dir, 'out'),
      ],
      { env: { BROWSER_VERIFY_PROJECT: dir } },
    );
  const r = await run();
  expect(r.code, r.stderr).toBe(0);
  expect(await readFile(join(dir, 'out/result.png'), 'utf8')).toBe('screenshot');
  expect(JSON.parse(await readFile(join(dir, 'out/console.json'), 'utf8'))).toEqual([
    { type: 'log', text: 'http://localhost:3000' },
  ]);
  expect(JSON.parse(await readFile(join(dir, 'out/metrics.json'), 'utf8'))).toMatchObject({
    correct: true,
    detail: 'button works',
    metrics: [{ name: 'TaskDuration', value: 2 }],
  });
  await writeFile(
    scenario,
    'export async function run() { return {correct:false,detail:"broken"}; }',
  );
  expect((await run()).code).toBe(2);
  expect(await readFile(join(dir, 'closed'), 'utf8')).toBe('yes');
});
test('browsercheck.compare-needs-five-samples', async () => {
  const dir = await mkdtemp(join(scratch, 'adlc-compare-'));
  const a = join(dir, 'a.json'),
    b = join(dir, 'b.json');
  await writeFile(a, '[1,2,3,4,5]');
  await writeFile(b, '[2,3,4,5]');
  const run = () => proc([process.execPath, resolve('examples/browser-verify/compare.mjs'), a, b]);
  expect(JSON.parse((await run()).stdout).verdict).toBe('inconclusive');
  await writeFile(b, '[4,3,2,1,0]');
  const result = JSON.parse((await run()).stdout);
  expect(result).toMatchObject({
    baseline: { median: 3, min: 1, max: 5, n: 5 },
    changed: { median: 2, min: 0, max: 4, n: 5 },
    verdict: 'compared',
  });
});
