#!/usr/bin/env node
import pkg from '../package.json' with { type: 'json' };

const [flag, ...rest] = process.argv.slice(2);
if (flag === '--version' && rest.length === 0) {
  console.log(pkg.version);
} else if (flag === '--help' && rest.length === 0) {
  console.log(
    'Usage: adlc --help | --version\n\n  --help     Show help\n  --version  Show version',
  );
} else {
  console.error('Usage: adlc --help | --version\nNEXT: adlc --help');
  process.exitCode = 2;
}
