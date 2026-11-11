import type { Command, DoctorCheck, CommandGuard } from './contracts.js';
import type { Git } from './git.js';
import type { Config } from './config.js';
import type { Document, Gate, ApprovalRule } from './session.js';

export const commands: Command<Git, Config, Document>[] = [];
export const gates: Record<string, Gate> = {};
export const approvals: ApprovalRule[] = [];
export const approveArgs: import('node:util').ParseArgsConfig['options'] = {};

export const doctorChecks: DoctorCheck<Git, Config>[] = [];

export const beforeCommands: CommandGuard<Git, Config>[] = [];
