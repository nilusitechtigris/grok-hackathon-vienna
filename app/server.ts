import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initialState, reduce } from './src/reduce.ts';
import { startScenario } from './src/mock.ts';
import type { Scenario } from './src/mock.ts';
import { answerLive, BadRequest, clearTaint, closeLive, Conflict, liveRoute, newLive } from './src/live.ts';
import type { LiveHost } from './src/live.ts';
import type { Device, OnceEvent, RoomState } from './src/domain.ts';

const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
const PORT = Number(process.env.PORT ?? 4317);
const SPEED = Number(process.env.SPEED ?? 1) || 1;
const PING_MS = Number(process.env.PING_MS) || 15_000;
const CLOCK = { start: process.env.START, timeScale: Number(process.env.TIME_SCALE) || undefined };
const LIVE_POLL_MS = Number(process.env.LIVE_POLL_MS) || 25_000;
const ALLOW_REMOTE_LIVE = process.env.ALLOW_REMOTE_LIVE === '1';
// Hostnames besides 127.0.0.1 and localhost that may reach this server, for example a cloudflared tunnel.
const ALLOW_HOSTS = (process.env.ALLOW_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
const PICKABLE = ['grok-build', 'claude-code', 'opencode'];
const MAX_ROOMS = 20;
const MAX_VIEWERS_PER_ROOM = 8;
const MAX_VIEWERS = 100;
const MAX_BACKLOG = 512 * 1024;
const ID = /^[a-z0-9-]{1,32}$/;
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
};

class Busy extends Error {}

// A live room has no script: only real agents and people move it.
const noScenario = (): Scenario => ({ respond: () => {}, counted: () => {}, stop: () => {}, now: () => new Date().toISOString() });

class Room implements LiveHost {
  readonly id: string;
  state: RoomState;
  scenario: Scenario;
  live = newLive();
  touched = Date.now();
  readonly clients = new Set<ServerResponse>();
  readonly connections = new Map<string, number>();

  constructor(id: string, mode: RoomState['mode'] = 'replay') {
    this.id = id;
    this.state = initialState(id, mode);
    this.scenario = this.play();
  }

  private play() {
    return this.state.mode === 'live' ? noScenario() : startScenario((e) => this.emit(e), SPEED, CLOCK, () => this.state);
  }

  now() {
    return this.scenario.now();
  }

  private broadcast(event: OnceEvent | null) {
    const message = `data: ${JSON.stringify({ state: this.state, event })}\n\n`;
    for (const res of this.clients) write(res, message);
  }

  emit(e: OnceEvent) {
    this.touched = Date.now();
    this.state = reduce(this.state, e);
    this.broadcast(e);
    if (e.type === 'guarded') this.scenario.counted();
    // A real agent that connects as the person the script is waiting on answers that human point.
    if (e.type === 'agent_connected' && e.connection.live) {
      this.scenario.respond('connect', e.connection.client, e.connection.personId, e.connection.device);
    }
    // A person invited after their browser connected is online from the moment they exist.
    if (e.type === 'person_invited' && (this.connections.get(e.person.id) ?? 0) > 0) {
      this.emit({ type: 'presence', personId: e.person.id, online: true, at: e.at });
    }
  }

  reset() {
    this.scenario.stop();
    closeLive(this.live);
    this.live = newLive();
    this.state = initialState(this.id, this.state.mode);
    this.broadcast(null);
    this.scenario = this.play();
  }

  stop() {
    this.scenario.stop();
    closeLive(this.live);
  }

  connect(res: ServerResponse, personId: string | null) {
    this.touched = Date.now();
    this.clients.add(res);
    write(res, `data: ${JSON.stringify({ state: this.state, event: null })}\n\n`);
    if (!personId) return;
    const count = (this.connections.get(personId) ?? 0) + 1;
    this.connections.set(personId, count);
    if (count === 1) this.emit({ type: 'presence', personId, online: true, at: this.scenario.now() });
  }

  disconnect(res: ServerResponse, personId: string | null) {
    this.touched = Date.now();
    this.clients.delete(res);
    if (!personId) return;
    const count = (this.connections.get(personId) ?? 1) - 1;
    if (count > 0) return void this.connections.set(personId, count);
    this.connections.delete(personId);
    if (rooms.get(this.id) === this) this.emit({ type: 'presence', personId, online: false, at: this.scenario.now() });
  }

  ping() {
    for (const res of this.clients) write(res, ': ping\n\n');
  }
}

const rooms = new Map<string, Room>();

function write(res: ServerResponse, chunk: string) {
  // A viewer that stops reading would otherwise make the server hold every frame for it.
  if (res.writableLength > MAX_BACKLOG) return void res.destroy();
  try {
    res.write(chunk);
  } catch (err) {
    console.error('sse write failed', err);
  }
}

function openRoom(id: string, mode: RoomState['mode'] = 'replay'): Room {
  const existing = rooms.get(id);
  if (existing) return existing;
  if (rooms.size >= MAX_ROOMS) {
    const idle = [...rooms.values()].filter((r) => r.clients.size === 0).sort((a, b) => a.touched - b.touched)[0];
    if (!idle) throw new Busy('too many rooms in use');
    idle.stop();
    rooms.delete(idle.id);
  }
  const room = new Room(id, mode);
  rooms.set(id, room);
  return room;
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new BadRequest('body too large');
  }
  try {
    const body = JSON.parse(raw || '{}');
    if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new BadRequest('body must be a JSON object');
  }
}

const idParam = (url: URL, name: string): string | null => {
  const value = url.searchParams.get(name);
  if (value === null) return null;
  if (!ID.test(value)) throw new BadRequest(`bad ${name}`);
  return value;
};

function actor(room: Room, body: Record<string, unknown>, fallback: string | null): string {
  if (body.by === undefined) {
    if (fallback === null) throw new BadRequest('"by" is required: say who is answering');
    return fallback;
  }
  if (typeof body.by !== 'string' || !room.state.people.some((p) => p.id === body.by)) throw new BadRequest('unknown person in "by"');
  return body.by;
}

async function post(room: Room, path: string, req: IncomingMessage): Promise<void> {
  const body = await readJson(req);
  const { state, scenario } = room;
  if (path === '/reset') {
    room.reset();
  } else if (path === '/accept') {
    if (state.attention?.kind !== 'accept' || body.jobId !== state.attention.jobId) throw new BadRequest('no job waiting for accept');
    scenario.respond('accept', 'accept', actor(room, body, 'you'));
  } else if (path === '/connect') {
    const a = state.attention;
    if (a?.kind !== 'connect' || body.personId !== a.personId) throw new BadRequest('no agent waiting to connect for this person');
    if (typeof body.client !== 'string' || !PICKABLE.includes(body.client)) throw new BadRequest('bad client');
    if (body.device !== undefined && body.device !== 'desktop' && body.device !== 'phone') throw new BadRequest('bad device');
    actor(room, body, a.personId);
    scenario.respond('connect', body.client, a.personId, body.device as Device | undefined);
  } else if (path === '/take') {
    const a = state.attention;
    if (a?.kind !== 'take' || body.personId !== a.personId || typeof body.taskId !== 'string' || !a.taskIds.includes(body.taskId))
      throw new BadRequest('no such free task for this person');
    scenario.respond('take', body.taskId, a.personId);
  } else if (path === '/answer') {
    const q = state.question;
    if (!q || body.questionId !== q.id || typeof body.answer !== 'string' || !q.options.includes(body.answer))
      throw new BadRequest('no such open question or option');
    const by = actor(room, body, room.live.asked.has(q.id) ? null : q.askedOf);
    if (!answerLive(room, q, body.answer, by)) scenario.respond('question', body.answer, by);
  } else if (path === '/clear-taint') {
    if (typeof body.personId !== 'string') throw new BadRequest('bad personId');
    clearTaint(room, body.personId, actor(room, body, null));
  } else if (path === '/decide') {
    if (!state.hold || body.holdId !== state.hold.id || (body.decision !== 'quarantine' && body.decision !== 'keep'))
      throw new BadRequest('no such open hold or decision');
    scenario.respond('hold', body.decision, actor(room, body, 'you'));
  } else if (path === '/merge') {
    if (!state.merge) throw new BadRequest('nothing to merge');
    scenario.respond('merge', 'merge', actor(room, body, 'you'));
  } else {
    throw new BadRequest('unknown route');
  }
}

async function serveFile(pathname: string, res: ServerResponse) {
  const pages: Record<string, string> = { '/': '/index.html', '/phone': '/phone.html', '/join': '/join.html' };
  const name = pages[pathname] ?? pathname;
  const file = join(PUBLIC, normalize(name));
  try {
    if (!file.startsWith(PUBLIC)) throw new Error();
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(data);
  } catch {
    res.writeHead(404).end('not found');
  }
}

function stream(room: Room, personId: string | null, res: ServerResponse) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
  res.once('close', () => room.disconnect(res, personId));
  room.connect(res, personId);
}

const json = (res: ServerResponse, status: number, body: unknown) =>
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));

const loopbackHost = (host: string | undefined) => {
  const port = (server.address() as AddressInfo).port;
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
};

// A request came through a tunnel if it carries a forwarding header or names a host other than this machine.
const tunnelled = (req: IncomingMessage) =>
  'cf-connecting-ip' in req.headers || 'x-forwarded-for' in req.headers || !loopbackHost(req.headers.host?.toLowerCase());

const viewers = () => [...rooms.values()].reduce((n, r) => n + r.clients.size, 0);

async function serveLive(req: IncomingMessage, res: ServerResponse, url: URL) {
  const body = req.method === 'POST' ? await readJson(req) : {};
  const room = openRoom(idParam(url, 'room') ?? 'demo', 'live');
  const abort = new AbortController();
  res.once('close', () => abort.abort());
  const result = await liveRoute(room, req.method ?? 'GET', url.pathname, url.searchParams, body, abort.signal, LIVE_POLL_MS);
  room.touched = Date.now();
  json(res, 200, result);
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const host = req.headers.host?.toLowerCase();
  // A page on another site that points its own name at this machine must not be able to read or drive it.
  if (!loopbackHost(host) && !(host && ALLOW_HOSTS.includes(host))) return void json(res, 403, { error: 'host not allowed' });
  // A cross-site form or no-cors fetch can only send text/plain; asking for JSON makes the browser check first.
  if (req.method === 'POST' && !req.headers['content-type']?.toLowerCase().startsWith('application/json'))
    return void json(res, 415, { error: 'POST needs content-type: application/json' });
  const url = new URL(req.url ?? '/', 'http://localhost');
  const drives = url.pathname.startsWith('/live/') || (req.method === 'POST' && url.pathname === '/reset');
  const remote = tunnelled(req) && !ALLOW_REMOTE_LIVE;
  if (drives && remote) {
    json(res, 403, { error: 'not available through a tunnel' });
  } else if (url.pathname.startsWith('/live/')) {
    await serveLive(req, res, url);
  } else if (req.method === 'GET' && url.pathname === '/stream') {
    const id = idParam(url, 'room') ?? 'demo';
    if (viewers() >= MAX_VIEWERS || (rooms.get(id)?.clients.size ?? 0) >= MAX_VIEWERS_PER_ROOM) throw new Busy('too many viewers');
    stream(openRoom(id), idParam(url, 'as'), res);
  } else if (req.method === 'GET') {
    await serveFile(url.pathname, res);
  } else if (req.method === 'POST') {
    const id = idParam(url, 'room') ?? 'demo';
    const room = rooms.get(id);
    if (!room) throw new BadRequest('unknown room: connect to /stream first');
    // Through a tunnel, the human buttons work in a replay room a visitor opened with their own ?room=, never in the demo room or a live room.
    if (remote && (id === 'demo' || room.state.mode === 'live')) return void json(res, 403, { error: 'this room cannot be driven through a tunnel' });
    await post(room, url.pathname, req);
    room.touched = Date.now();
    json(res, 200, { ok: true });
  } else {
    res.writeHead(405).end();
  }
}

function fail(res: ServerResponse, err: unknown) {
  const known = err instanceof BadRequest || err instanceof Conflict || err instanceof Busy;
  if (!known) console.error('request failed:', err);
  if (res.headersSent || res.destroyed) return void res.end();
  const status = err instanceof BadRequest ? 400 : err instanceof Conflict ? 409 : err instanceof Busy ? 503 : 500;
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: known ? (err as Error).message : 'internal error' }));
}

process.on('unhandledRejection', (err) => console.error('unhandled rejection', err));
process.on('uncaughtException', (err) => console.error('uncaught exception', err));

const server = createServer((req, res) => {
  req.on('error', (err) => console.error('request error', err));
  res.on('error', (err) => console.error('response error', err));
  handle(req, res).catch((err) => {
    try {
      fail(res, err);
    } catch (inner) {
      console.error('could not report error', inner);
    }
  });
});
server.on('error', (err) => console.error('server error', err));

setInterval(() => {
  for (const room of rooms.values()) room.ping();
}, PING_MS).unref();

server.listen(PORT, '127.0.0.1', () => console.log(`Once on http://127.0.0.1:${(server.address() as AddressInfo).port}`));
