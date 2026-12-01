#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const skillsRoot = join(repoRoot, '.agents', 'skills');
const claudeSkillsRoot = join(repoRoot, '.claude', 'skills');
const lockPath = join(repoRoot, 'skills-lock.json');
const scratchBase = resolve(tmpdir());
const scratchRoots = new Set();
const requested = new Set(process.argv.slice(2));
const knownArgs = new Set(['--check', '--frontend', '--parallel']);
const unknownArgs = [...requested].filter((arg) => !knownArgs.has(arg));

if (unknownArgs.length > 0) {
  fail(`Unknown argument(s): ${unknownArgs.join(', ')}. Use --check, --frontend and/or --parallel.`);
}

const checkOnly = requested.has('--check');
const includeFrontend = requested.has('--frontend');

process.on('exit', () => {
  for (const scratchRoot of scratchRoots) cleanupScratch(scratchRoot);
});

const skillsCliGroup = (name, source, skills) => ({
  name,
  source,
  skills,
  install(missing, cwd) {
    const args = [
      'skills',
      'add',
      source,
      '--agent',
      'codex',
      '--skill',
      ...missing,
      '--copy',
      '--yes',
    ];
    run(
      process.platform === 'win32' ? (process.env.ComSpec ?? 'cmd.exe') : 'npx',
      process.platform === 'win32' ? ['/d', '/s', '/c', `npx ${args.join(' ')}`] : args,
      { cwd },
    );
  },
});

const groups = [
  skillsCliGroup(
    'matt-pocock',
    'mattpocock/skills',
    [
      'code-review',
      'codebase-design',
      'diagnosing-bugs',
      'domain-modeling',
      'grill-with-docs',
      'grilling',
      'handoff',
      'improve-codebase-architecture',
      'research',
      'setup-matt-pocock-skills',
      'tdd',
      'wayfinder',
    ],
  ),
  skillsCliGroup('minimality', 'dietrichgebert/ponytail', ['ponytail']),
  skillsCliGroup(
    'openspec',
    'Fission-AI/OpenSpec',
    [
      'openspec-apply-change',
      'openspec-archive-change',
      'openspec-continue-change',
      'openspec-propose',
      'openspec-sync-specs',
      'openspec-verify-change',
    ],
  ),
  skillsCliGroup('impeccable', 'pbakaus/impeccable', ['impeccable']),
  ...(includeFrontend
    ? [
        skillsCliGroup('frontend-craft', 'emilkowalski/skills', ['emil-design-eng']),
        skillsCliGroup('frontend-prototype', 'mattpocock/skills', ['prototype']),
      ]
    : []),
];

for (const name of ['engineering-principles', ...(requested.has('--parallel') ? ['parallel-development'] : [])]) {
  const localDependency = validateSkill(name);
  if (localDependency.state !== 'ready') {
    fail(
      `Missing or corrupt repo-owned dependency: ${localDependency.path}`
        + `${localDependency.reason ? ` (${localDependency.reason})` : ''}`,
    );
  }
}

const openspecVersion = run(
  process.platform === 'win32' ? (process.env.ComSpec ?? 'cmd.exe') : 'openspec',
  process.platform === 'win32' ? ['/d', '/s', '/c', 'openspec --version'] : ['--version'],
  { capture: true },
).trim();

let lock = readLock();
const firstPass = inspectGroups(lock);
const invalid = firstPass.flatMap(({ group, results }) =>
  results
    .filter((result) => result.state === 'invalid')
    .map((result) => `${group.name}/${result.name}: ${result.reason}`),
);

if (invalid.length > 0) {
  fail(
    'Existing dependency folders are invalid; refusing to overwrite them:\n'
      + invalid.map((item) => `- ${item}`).join('\n'),
  );
}

const missingGroups = firstPass
  .map(({ group, results }) => ({
    group,
    missing: results.filter((result) => result.state === 'missing').map((result) => result.name),
  }))
  .filter(({ missing }) => missing.length > 0);

if (checkOnly && missingGroups.length > 0) {
  process.stderr.write(
    `${missingGroups.map(({ group, missing }) => `${group.name}: ${missing.join(', ')}`).join('\n')}\n`,
  );
  process.exit(2);
}

for (const { group, missing } of missingGroups) {
  process.stdout.write(`Installing missing ${group.name} skill(s): ${missing.join(', ')}\n`);
  installMissingGroup(group, missing);
}

lock = readLock();
const finalPass = inspectGroups(lock);
const unresolved = finalPass.flatMap(({ group, results }) =>
  results
    .filter((result) => result.state !== 'ready')
    .map((result) => `${group.name}/${result.name}: ${result.reason ?? result.state}`),
);

if (unresolved.length > 0) {
  fail(`Dependency setup did not converge:\n${unresolved.map((item) => `- ${item}`).join('\n')}`);
}

const installed = missingGroups.flatMap(({ missing }) => missing);
process.stdout.write(
  `SDLC dependencies ready (${includeFrontend ? 'core + frontend' : 'core'}); `
    + `OpenSpec ${openspecVersion}; `
    + `${installed.length > 0 ? `installed ${installed.join(', ')}` : 'no install required'}.\n`,
);

function inspectGroups(currentLock) {
  return groups.map((group) => ({
    group,
    results: group.skills.map((name) => validateSkill(name, group.source, currentLock)),
  }));
}

function installMissingGroup(group, missing) {
  const scratchRoot = mkdtempSync(join(scratchBase, 'sdlc-skill-init-'));
  scratchRoots.add(scratchRoot);

  try {
    group.install(missing, scratchRoot);

    const stagedSkillsRoot = join(scratchRoot, '.agents', 'skills');
    const stagedLock = readLock(join(scratchRoot, 'skills-lock.json'));
    const stagedResults = missing.map((name) =>
      validateSkill(name, group.source, stagedLock, stagedSkillsRoot),
    );
    const invalidStaged = stagedResults.filter((result) => result.state !== 'ready');
    if (invalidStaged.length > 0) {
      fail(
        `Installer output is invalid:\n${invalidStaged
          .map((result) => `- ${group.name}/${result.name}: ${result.reason ?? result.state}`)
          .join('\n')}`,
      );
    }

    const collisions = missing.filter((name) => existsSync(join(skillsRoot, name)));
    if (collisions.length > 0) {
      fail(`Dependency appeared during setup; refusing to overwrite: ${collisions.join(', ')}`);
    }

    for (const name of missing) {
      cpSync(join(stagedSkillsRoot, name), join(skillsRoot, name), {
        recursive: true,
        force: false,
        errorOnExist: true,
      });
      // Keep the Claude Code mirror in step when the repo carries one.
      if (existsSync(claudeSkillsRoot) && !existsSync(join(claudeSkillsRoot, name))) {
        cpSync(join(stagedSkillsRoot, name), join(claudeSkillsRoot, name), {
          recursive: true,
          force: false,
          errorOnExist: true,
        });
      }
    }
    mergeLockEntries(stagedLock, missing);
  } finally {
    cleanupScratch(scratchRoot);
  }
}

function validateSkill(name, expectedSource, currentLock = readLock(), root = skillsRoot) {
  const directory = join(root, name);
  const entrypoint = join(directory, 'SKILL.md');
  const lockedSource = currentLock?.skills?.[name]?.source;

  if (
    expectedSource
    && lockedSource
    && normalizeSource(lockedSource) !== normalizeSource(expectedSource)
  ) {
    return {
      name,
      path: entrypoint,
      state: 'invalid',
      reason: `skills-lock.json source is ${lockedSource}; expected ${expectedSource}`,
    };
  }

  if (!existsSync(directory)) {
    return { name, path: entrypoint, state: 'missing' };
  }
  if (!existsSync(entrypoint)) {
    return { name, path: entrypoint, state: 'invalid', reason: 'SKILL.md is missing' };
  }

  const content = readFileSync(entrypoint, 'utf8');
  if (content.trim().length === 0) {
    return { name, path: entrypoint, state: 'invalid', reason: 'SKILL.md is empty' };
  }

  const frontmatter = content.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
  const declaredName = frontmatter?.[1].match(/^name:\s*["']?([^\r\n"']+)["']?\s*$/m)?.[1]?.trim();
  if (declaredName !== name) {
    return {
      name,
      path: entrypoint,
      state: 'invalid',
      reason: `frontmatter name is ${declaredName ?? '<missing>'}`,
    };
  }

  const missingReference = findMissingMarkdownReference(content, directory);
  if (missingReference) {
    return {
      name,
      path: entrypoint,
      state: 'invalid',
      reason: `relative reference does not resolve: ${missingReference}`,
    };
  }

  const missingLocalFile = findMissingLocalFileToken(content, directory);
  if (missingLocalFile) {
    return {
      name,
      path: entrypoint,
      state: 'invalid',
      reason: `relative file token does not resolve: ${missingLocalFile}`,
    };
  }

  return { name, path: entrypoint, state: 'ready' };
}

function findMissingLocalFileToken(content, directory) {
  const tokens = content.matchAll(
    /(?:^|[\s`("'])((?:references?|scripts|templates|agents)\/[A-Za-z0-9._/-]+\.(?:md|mjs|js|ts|sh|json|toml|ya?ml))(?=$|[\s`),"':])/gm,
  );
  for (const match of tokens) {
    if (!existsSync(resolve(directory, match[1]))) return match[1];
  }
  return null;
}

function normalizeSource(source) {
  return source.trim().replace(/\.git$/i, '').replace(/\\/g, '/').toLowerCase();
}

function findMissingMarkdownReference(content, directory) {
  const links = content.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g);
  for (const match of links) {
    const rawTarget = match[1].trim().replace(/^<|>$/g, '');
    if (
      rawTarget === 'link'
      || rawTarget.includes('<')
      || rawTarget.includes('>')
      || rawTarget.startsWith('#')
      || rawTarget.startsWith('/')
      || /^[a-z][a-z\d+.-]*:/i.test(rawTarget)
    ) {
      continue;
    }

    const target = rawTarget.split('#', 1)[0];
    if (!target) continue;
    const resolved = isAbsolute(target) ? target : resolve(directory, target);
    if (!existsSync(resolved)) return target;
  }
  return null;
}

function readLock(path = lockPath) {
  if (!existsSync(path)) return { skills: {} };
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    fail(`Invalid skills-lock.json: ${error.message}`);
  }
}

// Record staged installs in the repo lock so `npx skills check` and
// `npx skills update` track them like any other registry skill.
function mergeLockEntries(stagedLock, names) {
  const entries = names.filter((name) => stagedLock?.skills?.[name]);
  if (entries.length === 0) return;
  const current = readLock();
  const skills = { ...current.skills };
  for (const name of entries) skills[name] = stagedLock.skills[name];
  const sorted = Object.fromEntries(Object.entries(skills).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(lockPath, `${JSON.stringify({ version: 1, ...current, skills: sorted }, null, 2)}\n`);
}

function cleanupScratch(scratchRoot) {
  const resolvedRoot = resolve(scratchRoot);
  if (
    dirname(resolvedRoot) !== scratchBase
    || !basename(resolvedRoot).startsWith('sdlc-skill-init-')
  ) {
    return;
  }
  rmSync(resolvedRoot, { recursive: true, force: true, maxRetries: 2 });
  scratchRoots.delete(scratchRoot);
}

function run(command, args, { capture = false, cwd = repoRoot } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: capture ? 'utf8' : undefined,
    shell: false,
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });

  if (result.error || result.status !== 0) {
    const detail = capture ? (result.stderr || result.stdout || '').trim() : '';
    fail(
      `Command failed (${result.status ?? 'not started'}): ${command} ${args.join(' ')}`
        + `${detail ? `\n${detail}` : ''}`,
    );
  }
  return capture ? result.stdout : '';
}

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}
