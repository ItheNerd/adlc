import type { Command } from '../contracts.js';
import type { Git } from '../git.js';
import type { Config } from '../config.js';
import type { Tracker } from './index.js';

export const commands: Command<Git, Config>[] = [];
export const adapters: Record<string, (git: Git, config: Config) => Tracker> = {};
