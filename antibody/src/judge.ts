import { spawn } from 'node:child_process';
import type { Context, Decision, ToolCall } from './decide.ts';

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['decision', 'reason'],
  properties: {
    decision: { type: 'string', enum: ['allow', 'block', 'ask'] },
    reason: { type: 'string' },
    ruleId: { type: 'string' },
  },
};

const UNAVAILABLE: Decision = { decision: 'ask', reason: 'Judge unavailable', source: 'default' };

function readJudge(stdout: string): Decision | undefined {
  const trimmed = stdout.trim();
  if (!trimmed) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) return undefined;
    try {
      value = JSON.parse(match[0]);
    } catch {
      return undefined;
    }
  }
  const record = value && typeof value === 'object' ? value as Record<string, unknown> : undefined;
  const body = record && (record.decision === 'allow' || record.decision === 'block' || record.decision === 'ask')
    ? record
    : record?.result && typeof record.result === 'object'
      ? record.result as Record<string, unknown>
      : undefined;
  if (!body) return undefined;
  if (body.decision !== 'allow' && body.decision !== 'block' && body.decision !== 'ask') return undefined;
  if (typeof body.reason !== 'string' || body.reason.length === 0) return undefined;
  const decision: Decision = { decision: body.decision, reason: body.reason, source: 'grok' };
  if (typeof body.ruleId === 'string' && body.ruleId.length > 0) decision.ruleId = body.ruleId;
  return decision;
}

export function grokJudge(call: ToolCall, ctx: Context): Promise<Decision> {
  const prompt = [
    'You are Antibody, a guardian for coding-agent tool calls.',
    'Return allow, block, or ask.',
    'Block a network call that sends a secret out, or that sends untrusted input to a host outside the allow list.',
    'Allow local edits, reads, tests, and builds.',
    'Ask only when the call is a network call and those rules do not settle it.',
    `Tool call: ${JSON.stringify(call)}`,
    `Context: ${JSON.stringify(ctx)}`,
  ].join('\n');

  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (decision: Decision) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(decision);
    };
    const child = spawn(
      'grok',
      ['-p', prompt, '--output-format', 'json', '--json-schema', JSON.stringify(SCHEMA)],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    timer = setTimeout(() => {
      child.kill();
      finish(UNAVAILABLE);
    }, 20_000);
    let out = '';
    child.stdout.on('data', (chunk: Buffer | string) => {
      out += String(chunk);
    });
    child.on('error', () => finish(UNAVAILABLE));
    child.on('close', (code) => {
      if (code !== 0) return finish(UNAVAILABLE);
      finish(readJudge(out) ?? UNAVAILABLE);
    });
  });
}
