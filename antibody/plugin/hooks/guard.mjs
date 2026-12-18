import { appendFileSync, readFileSync } from 'node:fs';
import { decide, DEFAULT_MEMORY } from '../../src/decide.ts';

let raw = '';
for await (const chunk of process.stdin) raw += chunk;

const logPath = process.env.ANTIBODY_LOG;
if (logPath) {
  try {
    appendFileSync(logPath, raw.endsWith('\n') ? raw : `${raw}\n`);
  } catch {
    /* a failed log must not flip the decision */
  }
}

function deny(reason, ruleId) {
  const body = {
    permission: 'deny',
    user_message: reason,
    agent_message: reason,
    decision: 'block',
    reason,
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  };
  if (ruleId) body.ruleId = ruleId;
  process.stdout.write(JSON.stringify(body));
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}

let payload;
try {
  payload = JSON.parse(raw);
} catch {
  deny('Unreadable tool call.');
}
if (!payload || typeof payload !== 'object' || Array.isArray(payload)) deny('Unreadable tool call.');

function loadMemory() {
  const path = process.env.ANTIBODY_MEMORY;
  if (!path) return DEFAULT_MEMORY;
  try {
    const value = JSON.parse(readFileSync(path, 'utf8'));
    if (!value || !Array.isArray(value.rules) || !Array.isArray(value.flaggedSenders) || !Array.isArray(value.badHosts)) {
      return undefined;
    }
    return value;
  } catch {
    return undefined;
  }
}

function loadContext() {
  const path = process.env.ANTIBODY_CONTEXT;
  if (!path) return { recentReads: [], allowHosts: [] };
  try {
    const value = JSON.parse(readFileSync(path, 'utf8'));
    if (!value || !Array.isArray(value.recentReads) || !Array.isArray(value.allowHosts)) return undefined;
    return { recentReads: value.recentReads, allowHosts: value.allowHosts };
  } catch {
    return undefined;
  }
}

const memory = loadMemory();
if (!memory) deny('Memory unreadable.');
const ctx = loadContext();
if (!ctx) deny('Context unreadable.');

const tool = payload.tool_name ?? payload.toolName ?? payload.tool ?? 'unknown';
let input = payload.tool_input ?? payload.toolInput ?? payload.input;
if (input === undefined && typeof payload.command === 'string') input = { command: payload.command };
if (input === undefined) input = {};
const call = {
  tool: String(tool),
  input,
  agentId: String(payload.agent_id ?? payload.agentId ?? payload.agent ?? 'unknown'),
};
const taskId = payload.task_id ?? payload.taskId;
if (taskId !== undefined) call.taskId = String(taskId);

let decision;
try {
  decision = decide(call, ctx, memory);
} catch {
  deny('Guardian failed closed.');
}

if (decision.decision === 'block') deny(decision.reason, decision.ruleId);
if (decision.decision === 'ask') {
  process.stderr.write(`${decision.reason}\n`);
  process.exit(0);
}
process.exit(0);
