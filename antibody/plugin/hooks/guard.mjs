import { appendFileSync, readFileSync } from 'node:fs';
import { decide, DEFAULT_MEMORY, toolInputText } from '../../src/decide.ts';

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

const ONCE_MS = 1500;

const RANK = { allow: 0, ask: 1, block: 2 };

function stricter(local, remote) {
  if (RANK[local.decision] > RANK[remote.decision]) return local;
  return remote;
}

function finish(decision) {
  if (decision.decision === 'block') deny(decision.reason, decision.ruleId);
  if (decision.decision === 'ask') {
    deny(`Antibody needs a person to approve this: ${decision.reason}`, decision.ruleId);
  }
  process.exit(0);
}

function localDecision() {
  const memory = loadMemory();
  if (!memory) deny('Memory unreadable.');
  const ctx = loadContext();
  if (!ctx) deny('Context unreadable.');
  try {
    return decide(call, ctx, memory);
  } catch {
    deny('Guardian failed closed.');
  }
}

function parseOnce(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { decision, reason, ruleId, source } = value;
  if (decision !== 'allow' && decision !== 'block' && decision !== 'ask') return undefined;
  if (typeof reason !== 'string' || typeof source !== 'string') return undefined;
  if (ruleId !== undefined && typeof ruleId !== 'string') return undefined;
  const parsed = { decision, reason, source };
  if (typeof ruleId === 'string') parsed.ruleId = ruleId;
  return parsed;
}

async function askOnce() {
  const base = process.env.ONCE_URL;
  const room = process.env.ONCE_ROOM;
  if (!base || !room) return undefined;
  const text = toolInputText(call);
  if (text === undefined) return undefined;
  let url;
  try {
    url = new URL(`${String(base).replace(/\/+$/, '')}/live/check`);
  } catch {
    return undefined;
  }
  url.searchParams.set('room', room);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      personId: process.env.ONCE_AS || 'you',
      client: process.env.ONCE_CLIENT || 'grok-build',
      tool: call.tool,
      input: text,
    }),
    signal: AbortSignal.timeout(ONCE_MS),
  });
  if (!res.ok) return undefined;
  return parseOnce(await res.json());
}

let remote;
try {
  remote = await askOnce();
} catch {
  remote = undefined;
}
const local = localDecision();
finish(remote ? stricter(local, remote) : local);
