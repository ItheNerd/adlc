import type { Command, DoctorCheck } from './contracts.js';
import type { Git } from './git.js';
import type { Config } from './config.js';

export function commands(_checks: DoctorCheck<Git, Config>[]): Command<Git, Config>[] {
  return [];
}
