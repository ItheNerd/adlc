import type { Command } from './contracts.js';
import type { Git } from './git.js';
import type { Config } from './config.js';

export const commands: Command<Git, Config>[] = [];
