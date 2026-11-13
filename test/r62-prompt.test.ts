import { expect, test, vi } from 'vite-plus/test';
import { confirmApproval } from '../src/approval.js';
import { document, memoryGit, session } from './helpers/memory.js';

vi.mock('node:readline/promises', () => ({
  createInterface: () => ({ question: async () => 'yes', close() {} }),
}));

test('R62-C.merge-prompt: the human sees the Answers covered by the merge signature', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(process.stdin, 'isTTY');
  Object.defineProperty(process.stdin, 'isTTY', { value: true, configurable: true });
  const output = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  const git = memoryGit([]);
  git.exec = async () => 'a'.repeat(40);
  try {
    await confirmApproval(
      git,
      document(session(), '## Brief\nA change\n## Answers\nH1: Approved exception\n'),
    );
    expect(output.mock.calls.flat().join('')).toContain('Answers:\nH1: Approved exception');
  } finally {
    output.mockRestore();
    if (descriptor) Object.defineProperty(process.stdin, 'isTTY', descriptor);
    else Reflect.deleteProperty(process.stdin, 'isTTY');
  }
});
