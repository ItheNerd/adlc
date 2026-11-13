import { Console } from 'node:console';
import { readFile, readdir } from 'node:fs/promises';
import { statSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import * as path from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as vm from 'node:vm';

const sources = new Map<string, Promise<string>>();
const source = (file: string) => {
  if (!sources.has(file)) sources.set(file, readFile(file, 'utf8'));
  return sources.get(file)!;
};

/** Fresh packed module graph and virtual process per call; the host's globals never change. */
export async function main(
  argv: string[],
  env: NodeJS.ProcessEnv,
  cwd: string,
  bin: string,
  input = '',
) {
  let directory = cwd;
  const chunks = { stdout: '', stderr: '' };
  const stdout = new PassThrough(),
    stderr = new PassThrough();
  stdout.on('data', (chunk) => (chunks.stdout += chunk));
  stderr.on('data', (chunk) => (chunks.stderr += chunk));
  const variables = Object.fromEntries(
    Object.entries({ ...process.env, ...env }).map(([key, value]) => [
      process.platform === 'win32' ? key.toUpperCase() : key,
      value,
    ]),
  );
  const virtual = Object.create(process) as NodeJS.Process;
  Object.defineProperties(virtual, {
    argv: { value: [process.execPath, bin, ...argv] },
    env: { value: variables },
    cwd: { value: () => directory },
    chdir: {
      value: (value: string) => {
        const next = path.resolve(directory, value);
        if (!statSync(next).isDirectory()) throw new Error('Working directory must be a directory');
        directory = next;
      },
    },
    exitCode: { value: 0, writable: true },
    stdin: { value: Readable.from([input]) },
    stdout: { value: stdout },
    stderr: { value: stderr },
    exit: {
      value: () => {
        throw new Error('Process-exit commands require the packed runner');
      },
    },
  });
  const scopedPath = {
    ...path,
    resolve: (...parts: string[]) => path.resolve(directory, ...parts),
  };
  const context = vm.createContext({
    process: virtual,
    console: new Console({ stdout, stderr }),
    Buffer,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    AbortController,
    AbortSignal,
    structuredClone,
    performance,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    setImmediate,
    clearImmediate,
    queueMicrotask,
    atob,
    btoa,
  });
  context.global = context;
  const modules = new Map<string, Promise<vm.Module>>();
  const get = (id: string): Promise<vm.Module> => {
    if (modules.has(id)) return modules.get(id)!;
    const made = (async () => {
      if (isBuiltin(id)) {
        let exports = (await import(id)) as Record<string, unknown>;
        if (id === 'node:path' || id === 'path') {
          exports = { ...exports, resolve: scopedPath.resolve, default: scopedPath };
        }
        return new vm.SyntheticModule(
          Object.keys(exports),
          function () {
            for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
          },
          { context, identifier: id },
        );
      }
      const file = fileURLToPath(id);
      let code = await source(file);
      if (file === bin) {
        if (!code.includes('\nmain().catch(')) throw new Error('CLI completion marker changed');
        code = code.replace('\nmain().catch(', '\nawait main().catch(');
      }
      return new vm.SourceTextModule(code, {
        context,
        identifier: id,
        initializeImportMeta(meta) {
          meta.url = id;
          meta.filename = file;
          meta.dirname = path.dirname(file);
        },
        async importModuleDynamically(specifier, parent) {
          const imported = await get(resolveModule(specifier, parent));
          await imported.evaluate();
          return imported;
        },
      });
    })();
    modules.set(id, made);
    return made;
  };
  const resolveModule = (specifier: string, parent: vm.Module) =>
    isBuiltin(specifier) ? specifier : new URL(specifier, parent.identifier).href;
  const artifactDirectory = path.dirname(bin);
  // Link the packed chunks together first, so parallel dynamic imports share one linked graph.
  const imports = (await readdir(artifactDirectory)).filter((file) => file.endsWith('.js'));
  const root = new vm.SourceTextModule(
    imports
      .map(
        (file) =>
          `import ${JSON.stringify(pathToFileURL(path.join(artifactDirectory, file)).href)};`,
      )
      .join('\n'),
    { context },
  );
  await root.link((specifier, parent) => get(resolveModule(specifier, parent)));
  await root.evaluate();
  stdout.end();
  stderr.end();
  return { code: Number(virtual.exitCode), ...chunks, killed: false };
}
