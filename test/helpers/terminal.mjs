// Test driver only: emulate a terminal's typed confirmation without a production bypass flag.
import { createRequire, syncBuiltinESMExports } from 'node:module';
Object.defineProperty(process.stdin, 'isTTY', { value: true });
const readline = createRequire(import.meta.url)('node:readline/promises');
const create = readline.createInterface;
readline.createInterface = (options) => {
  const input = create(options);
  input.question = async () => 'yes';
  return input;
};
syncBuiltinESMExports();
