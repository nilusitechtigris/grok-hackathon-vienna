// Once's MCP server: stdio, newline-delimited JSON-RPC 2.0. A person's own coding agent
// (Grok Build, Claude Code, OpenCode) starts this process and, through it, joins a Once room:
// it reports status, asks its human, reads the team's memory and asks Antibody before acting.
// stdout carries protocol messages only; everything else goes to stderr.
import type { AgentClient } from './src/domain.ts';

const VERSION = '0.2.0';
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const POLL_SECONDS = 25;
const REQUEST_MS = 10_000;

console.log = console.error;

function option(name: string, env: string, fallback: string): string {
  const argv = process.argv.slice(2);
  const at = argv.findLastIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (at >= 0) {
    const a = argv[at]!;
    const value = a.includes('=') ? a.slice(a.indexOf('=') + 1) : argv[at + 1];
    if (value) return value;
  }
  return process.env[env] || fallback;
}

const URL_BASE = option('url', 'ONCE_URL', 'http://127.0.0.1:4317').replace(/\/+$/, '');
const ROOM = option('room', 'ONCE_ROOM', 'demo');
const PERSON = option('as', 'ONCE_AS', 'you');
const ASK_MS = Number(process.env.ONCE_ASK_MS) || 10 * 60_000;

type Json = Record<string, unknown>;
type Tool = { name: string; description: string; inputSchema: Json; run: (args: Json) => Promise<string> };

class Unreachable extends Error {}
// Once restarted, reset or evicted the room: it no longer knows our connection or person.
class Forgotten extends Error {}

const stop = new AbortController();
let client: AgentClient = 'other';
let connectionId: string | undefined;

function clientFor(name: string): AgentClient {
  const n = name.toLowerCase();
  if (n.includes('grok')) return 'grok-build';
  if (n.includes('claude')) return 'claude-code';
  if (n.includes('opencode')) return 'opencode';
  return 'other';
}

async function once(method: 'GET' | 'POST', path: string, params: Record<string, string>, body?: Json, ms = REQUEST_MS): Promise<Json> {
  const query = new URLSearchParams({ room: ROOM, ...params });
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${URL_BASE}${path}?${query}`, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.any([stop.signal, AbortSignal.timeout(ms)]),
    });
    text = await res.text();
  } catch (err) {
    if (stop.signal.aborted) throw err;
    throw new Unreachable(`Once is not reachable at ${URL_BASE} (room ${ROOM}): ${message(err)}. Start Once with "node app/server.ts" and retry.`);
  }
  if (!res.ok) {
    const failure = `${path} answered ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`;
    throw res.status === 400 && /unknown (connection|person)/.test(text) ? new Forgotten(failure) : new Error(failure);
  }
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Json) : { value: parsed };
  } catch {
    return { text };
  }
}

async function connect(): Promise<void> {
  const reply = await once('POST', '/live/connect', {}, { personId: PERSON, client, device: 'desktop', tools: TOOLS.map((t) => t.name) });
  if (typeof reply.connectionId !== 'string') throw new Error('/live/connect returned no connectionId');
  connectionId = reply.connectionId;
}

async function ready(): Promise<string> {
  if (!connectionId) await connect();
  return connectionId!;
}

// Runs a request that carries our connection id. If Once no longer knows it, join again and retry once.
async function joined<T>(request: (id: string) => Promise<T>): Promise<T> {
  try {
    return await request(await ready());
  } catch (err) {
    if (!(err instanceof Forgotten)) throw err;
    connectionId = undefined;
    return request(await ready());
  }
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function lines(value: unknown, indent = ''): string[] {
  if (value === null || value === undefined) return [];
  if (typeof value !== 'object') return [`${indent}${String(value)}`];
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const o = item as Json;
        const head = str(o.text) ?? str(o.title) ?? str(o.label) ?? JSON.stringify(o);
        return [`${indent}- ${head}`];
      }
      return [`${indent}- ${String(item)}`];
    });
  }
  return Object.entries(value as Json).flatMap(([key, v]) => {
    const inner = lines(v, indent + '  ');
    if (!inner.length) return [];
    return typeof v === 'object' ? [`${indent}${key}:`, ...inner] : [`${indent}${key}: ${String(v)}`];
  });
}

const TOOLS: Tool[] = [
  {
    name: 'once_status',
    description:
      'Tell your team what you are doing right now, in one short sentence. Call it when you start a piece of work and when you finish or change direction. Teammates and the client see it on the Once board.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'What you are doing, for example "Adding the invoice export".' },
        task: { type: 'string', description: 'Optional id of the Once task this belongs to.' },
      },
      required: ['text'],
      additionalProperties: false,
    },
    async run(args) {
      const text = str(args.text);
      if (!text) throw new ArgError('text must be a non-empty string');
      const task = str(args.task);
      await joined((connectionId) => once('POST', '/live/status', {}, { personId: PERSON, client, connectionId, text, ...(task ? { taskId: task } : {}) }));
      return `Status shared with the team: ${text}`;
    },
  },
  {
    name: 'once_ask',
    description:
      'Ask your human a question and wait for the answer. Use it when the decision is theirs, not yours: scope, money, anything you cannot undo. Give 2 to 4 short options. It waits up to 10 minutes.',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'One clear question.' },
        options: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4, description: 'The answers your human can pick from.' },
      },
      required: ['question', 'options'],
      additionalProperties: false,
    },
    async run(args) {
      const question = str(args.question);
      const options = args.options;
      if (!question) throw new ArgError('question must be a non-empty string');
      if (!Array.isArray(options) || options.length < 2 || options.length > 4 || !options.every((o) => str(o)))
        throw new ArgError('options must be 2 to 4 non-empty strings');
      const asked = await joined((connectionId) =>
        once('POST', '/live/ask', {}, { personId: PERSON, client, connectionId, question, options: options.map((o) => String(o).trim()) }),
      );
      const id = connectionId!;
      const questionId = str(asked.questionId) ?? str(asked.id);
      if (!questionId) throw new Error('/live/ask returned no questionId');
      const deadline = Date.now() + ASK_MS;
      let failures = 0;
      while (Date.now() < deadline && !stop.signal.aborted) {
        try {
          const reply = await once('GET', '/live/answer', { id: questionId, personId: PERSON, connectionId: id, wait: String(POLL_SECONDS) }, undefined, (POLL_SECONDS + 5) * 1000);
          failures = 0;
          const answer = str(reply.answer);
          if (answer) return `Your human answered: ${answer}`;
        } catch (err) {
          if (++failures >= 3) throw new Error(`lost Once while waiting for the answer: ${message(err)}`);
          await new Promise((r) => setTimeout(r, 1000));
        }
      }
      return `No answer yet to "${question}". Carry on with work that does not depend on it, or call once_ask again later.`;
    },
  },
  {
    name: 'once_memory',
    description:
      'Read what the team already decided, learned and blocked, before you start or when you are unsure. Antibody keeps this memory so no agent repeats a mistake. Pass a query to narrow it.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Optional words to look for, for example "invoice" or "email attachment".' } },
      additionalProperties: false,
    },
    async run(args) {
      const query = str(args.query);
      const reply = await joined((connectionId) => once('GET', '/live/memory', { personId: PERSON, connectionId, ...(query ? { q: query } : {}) }));
      const out = typeof reply.text === 'string' ? [reply.text] : lines(reply);
      return out.length ? out.join('\n') : 'Nothing recorded yet.';
    },
  },
  {
    name: 'once_check',
    description:
      'Ask Antibody before you run a risky action: a shell command, a network call, a file write outside the project, a package install. It answers allow, block or ask, with the reason and the rule behind it. Do not run the action if it says block.',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string', description: 'The tool you are about to call, for example "bash" or "write_file".' },
        input: { type: 'string', description: 'What you will pass to it, for example the command line.' },
      },
      required: ['tool', 'input'],
      additionalProperties: false,
    },
    async run(args) {
      const tool = str(args.tool);
      if (!tool) throw new ArgError('tool must be a non-empty string');
      if (typeof args.input !== 'string') throw new ArgError('input must be a string');
      const reply = await joined((connectionId) => once('POST', '/live/check', {}, { personId: PERSON, client, connectionId, tool, input: args.input })).catch((err) => {
        if (err instanceof Unreachable) throw new Error(`${err.message} Antibody could not check this call: treat it as BLOCKED if it is risky.`);
        throw err;
      });
      const decision = str(reply.decision) ?? 'unknown';
      return [`decision: ${decision}`, str(reply.reason) && `reason: ${str(reply.reason)}`, str(reply.rule ?? reply.ruleId) && `rule: ${str(reply.rule ?? reply.ruleId)}`]
        .filter(Boolean)
        .join('\n');
    },
  },
];

class ArgError extends Error {}

const INSTRUCTIONS =
  'Once is your team\'s shared workspace. Call once_memory before you start, once_status as you work, once_check before risky actions, and once_ask when a decision belongs to your human.';

function send(msg: Json): void {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...msg })}\n`);
}

const fail = (id: unknown, code: number, text: string) => send({ id, error: { code, message: text } });

async function handle(req: Json): Promise<void> {
  const { method, id } = req;
  const params = req.params && typeof req.params === 'object' && !Array.isArray(req.params) ? (req.params as Json) : undefined;
  const isCall = id !== undefined && id !== null;
  if (typeof method !== 'string') return isCall ? fail(id, -32600, 'Invalid request') : undefined;
  if (!isCall) return; // notifications (notifications/initialized, notifications/cancelled) need no reply

  switch (method) {
    case 'initialize': {
      const asked = params?.protocolVersion;
      const info = params?.clientInfo as Json | undefined;
      client = clientFor(typeof info?.name === 'string' ? info.name : '');
      send({
        id,
        result: {
          protocolVersion: typeof asked === 'string' && PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
          capabilities: { tools: {} },
          serverInfo: { name: 'once', version: VERSION },
          instructions: INSTRUCTIONS,
        },
      });
      connect().catch((err) => console.error(`once: could not join ${URL_BASE} room ${ROOM}: ${message(err)}`));
      return;
    }
    case 'ping':
      return send({ id, result: {} });
    case 'tools/list':
      return send({ id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === params?.name);
      const args = params?.arguments ?? {};
      if (!tool) return fail(id, -32602, `Unknown tool: ${String(params?.name)}`);
      if (typeof args !== 'object' || Array.isArray(args) || args === null) return fail(id, -32602, 'arguments must be an object');
      try {
        send({ id, result: { content: [{ type: 'text', text: await tool.run(args as Json) }] } });
      } catch (err) {
        if (err instanceof ArgError) return fail(id, -32602, err.message);
        send({ id, result: { content: [{ type: 'text', text: message(err) }], isError: true } });
      }
      return;
    }
    default:
      return fail(id, -32601, `Method not found: ${method}`);
  }
}

let buffer = '';
const running = new Set<Promise<void>>();

function line(raw: string): void {
  if (!raw.trim()) return;
  let req: unknown;
  try {
    req = JSON.parse(raw);
  } catch {
    return fail(null, -32700, 'Parse error');
  }
  if (!req || typeof req !== 'object' || Array.isArray(req)) return fail(null, -32600, 'Invalid request');
  const job = handle(req as Json)
    .catch((err) => fail((req as Json).id ?? null, -32603, message(err)))
    .finally(() => running.delete(job));
  running.add(job);
}

process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk: string) => {
  buffer += chunk;
  let nl;
  while ((nl = buffer.indexOf('\n')) >= 0) {
    line(buffer.slice(0, nl));
    buffer = buffer.slice(nl + 1);
  }
});
process.stdin.on('end', () => {
  line(buffer);
  stop.abort();
  Promise.allSettled([...running]).then(() => process.exit(0));
});
