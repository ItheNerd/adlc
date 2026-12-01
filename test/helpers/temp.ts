export function checkTempEntries(before: string[], after: string[]) {
  const added = after.filter((name) => name.startsWith('adlc-') && !before.includes(name));
  if (added.length) throw new Error(`OS temp leaks: ${added.join(', ')}`);
}
