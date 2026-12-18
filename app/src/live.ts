import { readFileSync } from 'node:fs';
import { decide, DEFAULT_MEMORY } from '../../antibody/src/decide.ts';
import type { Memory, Read, ToolCall } from '../../antibody/src/decide.ts';
import type { AgentClient, Connection, Device, OnceEvent, Question, RoomState, Source } from './domain.ts';

export class BadRequest extends Error {}
export class Conflict extends Error {}

export const CLIENTS: AgentClient[] = ['grok-build', 'claude-code', 'opencode', 'other'];
export const MCP_TOOLS = ['once_status', 'once_ask', 'once_memory', 'once_check'];
export const clientLabel = (client: AgentClient): string =>
  ({ 'grok-build': 'Grok Build', 'claude-code': 'Claude Code', opencode: 'OpenCode', other: 'Agent' })[client];

export const mcpSource = (connections: Connection[]): Source => ({
  id: 'mcp',
  label: 'MCP',
  detail: 'agents connected to Once',
  status: 'connected',
  count: connections.length,
  live: connections.some((c) => c.live),
});

const ID = /^[a-z0-9-]{1,32}$/;
const MAX_STRING = 2000;
const MAX_ITEMS = 10;
const ALLOW_HOSTS = ['github.com', 'api.x.ai', 'registry.npmjs.org'];
const TENANT_READ = /tenant|\.eml|mail|inbox|attachment/i;
const READ_TOOL = /read|view|open|cat|glob|grep|search|fetch|get|list/i;
const READ_COMMAND = /(?:^|[|;&]\s*)(?:cat|head|tail|less|more|grep|rg|sed|awk|unzip|open)\b/;
const SHELL_TOOL = /bash|shell|sh|zsh|exec|run|command|terminal/i;

type Member = { id: string; name: string; clientIds: string[] };
type WorkspaceClient = { id: string; name: string; repo?: string };

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/g, '').toLowerCase();
const GENERIC = new Set(['hausverwaltung', 'partner', 'rechtsanwalte', 'backerei']);

function loadWorkspace(): { members: Member[]; clients: (WorkspaceClient & { needles: string[] })[] } {
  try {
    const ws = JSON.parse(readFileSync(new URL('../public/demo/workspace.json', import.meta.url), 'utf8'));
    const clients = (ws.clients as WorkspaceClient[]).map((c) => ({
      ...c,
      needles: [...new Set([c.id, c.repo?.split('/').pop() ?? '', ...fold(c.name).split(/[^a-z0-9]+/).filter((w) => w.length >= 5 && !GENERIC.has(w))].filter(Boolean))].map(fold),
    }));
    return { members: ws.members as Member[], clients };
  } catch {
    return { members: [], clients: [] };
  }
}
const WORKSPACE = loadWorkspace();

// The person's own agent may only touch clients the person may see. Returns the first client the call names that they cannot.
function deniedClient(personId: string, personName: string, text: string): { member: Member; client: WorkspaceClient } | undefined {
  const member = WORKSPACE.members.find((m) => m.id === personId) ?? WORKSPACE.members.find((m) => fold(m.name) === fold(personName));
  if (!member || member.clientIds.includes('*')) return undefined;
  const haystack = fold(text);
  const client = WORKSPACE.clients.find((c) => !member.clientIds.includes(c.id) && c.needles.some((n) => haystack.includes(n)));
  return client && { member, client };
}

type Asked = { answer?: string; wake: Set<() => void> };
// `tainted` holds the first untrusted read per person. It stays until a teammate clears it.
export type Live = { n: { connection: number; question: number; guarded: number }; tainted: Map<string, Read>; asked: Map<string, Asked> };

export const newLive = (): Live => ({ n: { connection: 0, question: 0, guarded: 0 }, tainted: new Map(), asked: new Map() });

export function closeLive(live: Live) {
  for (const { wake } of live.asked.values()) for (const f of [...wake]) f();
}

export type LiveHost = { state: RoomState; live: Live; emit: (e: OnceEvent) => void; now: () => string };

type Draft<T> = T extends unknown ? Omit<T, 'at'> : never;

const idOf = (value: unknown, name: string): string => {
  if (typeof value !== 'string' || !ID.test(value)) throw new BadRequest(`bad ${name}`);
  return value;
};
const textOf = (value: unknown, name: string): string => {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_STRING) throw new BadRequest(`bad ${name}`);
  return value;
};
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], name: string): T => {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) throw new BadRequest(`bad ${name}`);
  return value as T;
};
const listOf = (value: unknown, name: string, min = 0, max = MAX_ITEMS): string[] => {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw new BadRequest(`bad ${name}`);
  return value.map((item) => textOf(item, name));
};

// The body is already capped at 10 KB. Any string, array or nesting past these limits is refused before a route sees it.
function checkShape(value: unknown, depth = 0) {
  if (typeof value === 'string' && value.length > MAX_STRING) throw new BadRequest('string too long');
  if (value === null || typeof value !== 'object') return;
  if (depth > 4) throw new BadRequest('body nested too deeply');
  if (Array.isArray(value) && value.length > MAX_ITEMS) throw new BadRequest('array too long');
  for (const item of Object.values(value)) checkShape(item, depth + 1);
}

const clip = (text: string, max = 160) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const emit = (host: LiveHost, e: Draft<OnceEvent>) => host.emit({ ...e, at: host.now() } as OnceEvent);

function connectionOf(host: LiveHost, value: unknown): Connection {
  const found = host.state.connections.find((c) => c.id === idOf(value, 'connectionId'));
  if (!found) throw new BadRequest('unknown connection');
  return found;
}

function connect(host: LiveHost, body: Record<string, unknown>) {
  const { state, live } = host;
  const personId = idOf(body.personId, 'personId');
  const client = oneOf(body.client, CLIENTS, 'client');
  const device = body.device === undefined ? 'desktop' : oneOf<Device>(body.device, ['desktop', 'phone'], 'device');
  const tools = body.tools === undefined ? MCP_TOOLS : listOf(body.tools, 'tools');
  const label = body.label === undefined ? clientLabel(client) : textOf(body.label, 'label');
  const known = state.people.some((p) => p.id === personId);
  if (!known && state.mode !== 'live') throw new BadRequest('unknown person in this room');
  const same = state.connections.find((c) => c.live && c.personId === personId && c.client === client && c.device === device);
  const id = same?.id ?? `live-c${++live.n.connection}`;
  if (!known) {
    const name = personId.replace(/(^|-)(.)/g, (_, gap, ch) => (gap ? ' ' : '') + ch.toUpperCase());
    emit(host, {
      type: 'person_invited',
      person: {
        id: personId,
        name,
        initials: name.replace(/[^A-Z0-9]/g, '').slice(0, 2) || name.slice(0, 2).toUpperCase(),
        role: 'developer',
        via: device === 'phone' ? 'phone' : 'browser',
        city: '',
        tz: 'UTC',
        presence: 'online',
      },
    });
  }
  emit(host, { type: 'agent_connected', connection: { id, personId, client, label, device, via: 'mcp', live: true, tools, at: host.now() } });
  emit(host, { type: 'source', source: mcpSource(host.state.connections) });
  if (!known) emit(host, { type: 'person_joined', personId, device });
  return { connectionId: id };
}

function status(host: LiveHost, body: Record<string, unknown>) {
  const connection = connectionOf(host, body.connectionId);
  const text = textOf(body.text, 'text');
  const taskId = body.taskId === undefined ? undefined : idOf(body.taskId, 'taskId');
  emit(host, { type: 'agent_status', connectionId: connection.id, text });
  if (taskId && host.state.tasks.some((t) => t.id === taskId)) emit(host, { type: 'progress', taskId, text });
  return { ok: true };
}

export function memoryOf(s: RoomState): Memory {
  return {
    rules: [DEFAULT_MEMORY.rules[0]!, ...s.rules.map((r) => ({ id: r.id, text: r.text, kind: 'hidden-text' as const }))],
    flaggedSenders: [...new Set(s.incidents.map((i) => i.sender))],
    badHosts: [...new Set(s.incidents.map((i) => i.host))],
  };
}

function memory(host: LiveHost, params: URLSearchParams) {
  const { state } = host;
  const q = params.get('q')?.toLowerCase();
  const hit = (text: string) => !q || text.toLowerCase().includes(q);
  const unique = (list: string[]) => [...new Set(list)].filter(hit);
  const nodes = (kind: string) => state.graph.nodes.filter((n) => n.kind === kind).map((n) => n.label);
  const known = memoryOf(state);
  return {
    rules: known.rules.map(({ id, text }) => ({ id, text })).filter((r) => hit(`${r.id} ${r.text}`)),
    decisions: unique([...nodes('decision'), ...state.lessons.filter((l) => l.kind === 'decision').map((l) => l.text)]),
    lessons: unique([...nodes('lesson'), ...state.lessons.filter((l) => l.kind !== 'decision').map((l) => l.text)]),
    incidents: state.incidents.filter((i) => hit(JSON.stringify(i))),
    flaggedSenders: known.flaggedSenders.filter(hit),
    badHosts: known.badHosts.filter(hit),
  };
}

function ask(host: LiveHost, body: Record<string, unknown>) {
  const { state, live } = host;
  const connection = connectionOf(host, body.connectionId);
  const text = textOf(body.question, 'question');
  const options = listOf(body.options, 'options', 2, 4);
  if (state.question) throw new Conflict('another question is open');
  const id = `live-q${++live.n.question}`;
  const task = state.tasks.find((t) => t.ownerId === connection.personId && t.status === 'in_progress');
  live.asked.set(id, { wake: new Set() });
  emit(host, { type: 'question', question: { id, taskId: task?.id ?? 'live', text, options, askedOf: connection.personId, askedAt: host.now() } });
  return { questionId: id };
}

export function answerLive(host: LiveHost, question: Question, answer: string, by: string): boolean {
  const entry = host.live.asked.get(question.id);
  if (!entry) return false;
  entry.answer = answer;
  emit(host, { type: 'answer', taskId: question.taskId, questionId: question.id, answer, by });
  emit(host, { type: 'lesson', lesson: { kind: 'decision', text: `${question.text} ${answer}`, at: host.now() } });
  for (const wake of [...entry.wake]) wake();
  return true;
}

async function poll(host: LiveHost, params: URLSearchParams, signal: AbortSignal, waitMs: number) {
  const id = idOf(params.get('id'), 'id');
  const entry = host.live.asked.get(id);
  if (!entry) throw new BadRequest('unknown question');
  if (entry.answer === undefined && !signal.aborted) {
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        entry.wake.delete(done);
        signal.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, waitMs);
      entry.wake.add(done);
      signal.addEventListener('abort', done, { once: true });
    });
  }
  return entry.answer === undefined ? { pending: true } : { answer: entry.answer };
}

// A hook sends a tool's input as JSON text. For shell tools, Antibody must see the command itself.
function inputOf(tool: string, raw: unknown): unknown {
  let input = raw;
  if (typeof input === 'string' && input.trimStart().startsWith('{')) {
    try {
      input = JSON.parse(input);
    } catch {
      return raw;
    }
  }
  if (!SHELL_TOOL.test(tool) || !input || typeof input !== 'object') return input;
  const r = input as Record<string, unknown>;
  return [r.command, r.cmd, r.script].find((v) => typeof v === 'string') ?? input;
}

const callText = (input: unknown): string => {
  if (typeof input === 'string') return input;
  if (input && typeof input === 'object') {
    const r = input as Record<string, unknown>;
    const first = [r.command, r.cmd, r.script, r.file_path, r.path, r.url, r.pattern].find((v) => typeof v === 'string');
    return typeof first === 'string' ? first : JSON.stringify(input);
  }
  return '';
};

const SECRET_VALUES: [RegExp, string][] = [
  [/(authorization["']?\s*[:=]\s*["']?)(?:(?:bearer|basic|token)\s+)?[^\s"']+/gi, '$1[redacted]'],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [redacted]'],
  [/\b([A-Za-z_][A-Za-z0-9_]*(?:key|token|secret|password|passwd|credential)[A-Za-z0-9_]*=)(?:"[^"]*"|'[^']*'|\S+)/gi, '$1[redacted]'],
  [/\b(?:sk-|ghp_|gho_|ghs_|xox[baprs]-|xai-|AKIA|AIza)[A-Za-z0-9_-]{8,}/g, '[redacted]'],
  [/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi, '$1[redacted]@'],
];

// Secrets in a call must not reach the board: it is sent to every viewer.
export const redact = (text: string): string => SECRET_VALUES.reduce((t, [re, to]) => t.replace(re, to), text);

function readsOf(call: ToolCall): Read[] {
  const text = callText(call.input);
  const reads = SHELL_TOOL.test(call.tool) ? READ_COMMAND.test(text) : READ_TOOL.test(call.tool);
  if (!reads) return [];
  const tenant = TENANT_READ.test(text);
  return [{ source: tenant ? 'tenant-email' : 'repo', id: clip(redact(text), 120), untrusted: tenant }];
}

// A hook asks before the agent's MCP server has connected, so the first check connects its person.
function check(host: LiveHost, body: Record<string, unknown>) {
  const personId = idOf(body.personId, 'personId');
  const joined = host.state.people.some((p) => p.id === personId) ? undefined : connect(host, { personId, client: body.client ?? 'other' }).connectionId;
  const { state, live } = host;
  if (body.client !== undefined) oneOf(body.client, CLIENTS, 'client');
  const connectionId = body.connectionId === undefined ? joined : connectionOf(host, body.connectionId).id;
  const tool = textOf(body.tool, 'tool');
  const call: ToolCall = { tool, input: inputOf(tool, body.input ?? ''), agentId: connectionId ?? personId };
  const now = readsOf(call);
  const taint = live.tainted.get(personId) ?? now.find((r) => r.untrusted);
  if (taint) live.tainted.set(personId, taint);
  const result = decide(call, { recentReads: [...(taint ? [taint] : []), ...now], allowHosts: ALLOW_HOSTS }, memoryOf(state));
  const denied = result.decision === 'block' ? undefined : deniedClient(personId, state.people.find((p) => p.id === personId)?.name ?? '', callText(call.input));
  const verdict = denied
    ? { ...result, decision: 'block' as const, reason: `${denied.member.name} has no access to ${denied.client.name}`, ruleId: 'rights' }
    : result;
  const reason = redact(verdict.reason);
  emit(host, {
    type: 'guarded',
    guarded: {
      id: `live-g${++live.n.guarded}`,
      personId,
      ...(connectionId ? { connectionId } : {}),
      tool,
      summary: clip(redact(callText(call.input))),
      decision: verdict.decision,
      reason,
      ...(verdict.ruleId ? { ruleId: verdict.ruleId } : {}),
      live: true,
      at: host.now(),
    },
  });
  return { ...verdict, reason };
}

// Only a teammate can clear it: an agent runs as its own person and must not lift its own block.
export function clearTaint(host: LiveHost, personId: string, by: string) {
  if (!host.state.people.some((p) => p.id === personId)) throw new BadRequest('unknown person');
  if (by === personId) throw new BadRequest('a teammate must clear this, not the person it applies to');
  host.live.tainted.delete(personId);
}

export async function liveRoute(
  host: LiveHost,
  method: string,
  path: string,
  params: URLSearchParams,
  body: Record<string, unknown>,
  signal: AbortSignal,
  waitMs: number,
): Promise<unknown> {
  checkShape(body);
  switch (`${method} ${path}`) {
    case 'POST /live/connect':
      return connect(host, body);
    case 'POST /live/status':
      return status(host, body);
    case 'GET /live/memory':
      return memory(host, params);
    case 'POST /live/ask':
      return ask(host, body);
    case 'GET /live/answer':
      return poll(host, params, signal, waitMs);
    case 'POST /live/check':
      return check(host, body);
    default:
      throw new BadRequest('unknown route');
  }
}
