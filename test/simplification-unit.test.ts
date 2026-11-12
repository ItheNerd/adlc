import { expect, test } from 'vite-plus/test';
import { tasks } from '../src/contracts.js';

test('plan.check-list-delimiters: repeated and trailing delimiters preserve the named checks', () => {
  const plan = '- [ ] T1 Verify [AC1] (check: unit, lint, )';
  expect(tasks(plan, ['AC1'], ['unit', 'lint'], 'xs').checks).toEqual(['unit', 'lint']);
  expect(() => tasks(plan, ['AC1'], ['unit'], 'xs')).toThrow('Task needs configured checks');
});
