import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { request } from 'node:http';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { OnceEvent, RoomState } from '../src/domain.ts';

type Frame = { state: RoomState; event: OnceEvent | null };

type Server = { child: ChildProcess; base: string; log: () => string };

async function startServer(env: Record<string, string> = {}): Promise<Server> {
  let log = '';
  const child = spawn(process.execPath, [fileURLToPath(new URL('../server.ts', import.meta.url))], {
    env: { ...process.env, PORT: '0', SPEED: '40', PING_MS: '100', ...env },
  });
  child.stderr.on('data', (d) => (log += d));
  const base = await new Promise<string>((resolve, reject) => {
    child.stdout.on('data', (d) => {
      const m = /http:\/\/127\.0\.0\.1:\d+/.exec(String(d));
      if (m) resolve(m[0]);
    });
    child.once('exit', () => reject(new Error(`server exited early: ${log}`)));
  });
  return { child, base, log: () => log };
}

let main: Server;
let base: string;
before(async () => {
  main = await startServer();
  base = main.base;
});
after(() => main.child.kill());

function openStream(query: string) {
  const ctl = new AbortController();
  const frames: Frame[] = [];
  const pings: string[] = [];
  const waiters = new Set<() => void>();
  const ready = fetch(`${base}/stream?${query}`, { signal: ctl.signal }).then(async (res) => {
    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of res.body!) {
      buffer += decoder.decode(chunk, { stream: true });
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (block.startsWith('data: ')) frames.push(JSON.parse(block.slice(6)));
        else if (block.startsWith(':')) pings.push(block);
        for (const w of waiters) w();
      }
    }
  }).catch(() => undefined);
  const until = (pred: (f: Frame) => boolean, ms = 8000) =>
    new Promise<Frame>((resolve, reject) => {
      const check = () => {
        const hit = frames.find(pred);
        if (!hit) return;
        waiters.delete(check);
        clearTimeout(timer);
        resolve(hit);
      };
      const timer = setTimeout(() => {
        waiters.delete(check);
        reject(new Error(`timed out waiting on ${query}; last event ${JSON.stringify(frames.at(-1)?.event?.type)}`));
      }, ms);
      waiters.add(check);
      check();
    });
  return { frames, pings, until, close: () => ctl.abort(), ready, last: () => frames.at(-1)!.state };
}

const post = (path: string, room: string, body: unknown = {}) =>
  fetch(`${base}${path}?room=${room}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const rawGet = (path: string) =>
  new Promise<number>((resolve, reject) => {
    request({ host: '127.0.0.1', port: new URL(base).port, path, method: 'GET' }, (res) => {
      res.resume();
      resolve(res.statusCode!);
    }).on('error', reject).end();
  });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('the server survives a malformed POST, a bad id and a request that throws, and still serves', async () => {
  assert.equal((await post('/accept', 'nobody-here')).status, 400);
  const live = openStream('room=survive');
  await live.until((f) => f.state.room === 'survive');
  assert.equal((await post('/accept', 'survive', '{not json')).status, 400);
  assert.equal((await post('/accept', 'survive', '[1,2]')).status, 400);
  assert.equal((await post('/accept', 'survive', { jobId: 'nope' })).status, 400);
  assert.equal((await post('/decide', 'survive', { holdId: 'h1', decision: 'block' })).status, 400);
  assert.equal((await post('/nowhere', 'survive')).status, 400);
  assert.equal((await post('/connect', 'survive', { personId: 'ana', client: 'grok-build' })).status, 400, 'nobody is waiting to connect');
  assert.equal((await post('/reset', 'Bad Room!')).status, 400);
  assert.equal((await fetch(`${base}/stream?room=UPPER`)).status, 400);
  assert.equal((await fetch(`${base}/stream?room=${'a'.repeat(33)}`)).status, 400);
  assert.equal((await fetch(`${base}/stream?room=ok&as=Wei!`)).status, 400);
  assert.equal(await rawGet('//'), 500, 'a request target that makes URL parsing throw is a 500, not a crash');
  assert.match(main.log(), /request failed/);
  const again = openStream('room=survive-2');
  const first = await again.until((f) => f.state.room === 'survive-2');
  assert.equal(first.state.mode, 'replay');
  assert.equal((await fetch(`${base}/nothing-here`)).status, 404);
  live.close();
  again.close();
});

test('rooms are isolated: each room runs its own scenario and reset touches only its own', async () => {
  const a = openStream('room=iso-a');
  await a.until((f) => f.state.job?.status === 'briefed');
  const b = openStream('room=iso-b');
  const bFirst = await b.until((f) => f.state.room === 'iso-b');
  assert.notEqual(bFirst.state.job?.status, 'briefed', 'room b starts at its own beginning, not where room a is');
  assert.equal(bFirst.state.brief, undefined);
  assert.equal((await post('/accept', 'iso-a', { jobId: 'job-1' })).status, 200);
  await a.until((f) => f.state.job?.status === 'accepted');
  await b.until((f) => f.state.job?.status === 'briefed');
  await sleep(200);
  assert.equal(b.last().job?.status, 'briefed', 'accepting in room a does not accept in room b');
  assert.equal((await post('/reset', 'iso-a')).status, 200);
  await a.until((f) => f.event === null && f.state.job === undefined && f.state.tasks.length === 0);
  assert.equal(a.last().room, 'iso-a');
  assert.equal(b.last().job?.status, 'briefed', 'reset in room a leaves room b alone');
  assert.equal(b.last().room, 'iso-b');
  await a.until((f) => f.state.job?.status === 'briefed');
  a.close();
  b.close();
});

test('presence fires only when a person goes from no connections to one and back', async () => {
  const watcher = openStream('room=presence');
  await watcher.until((f) => f.state.room === 'presence');
  const presenceOf = (person: string, online: boolean) =>
    watcher.frames.filter((f) => f.event?.type === 'presence' && f.event.personId === person && f.event.online === online).length;
  const first = openStream('room=presence&as=you');
  await watcher.until((f) => f.event?.type === 'presence' && f.event.personId === 'you' && f.event.online);
  const second = openStream('room=presence&as=you');
  await second.until((f) => f.state.room === 'presence');
  await sleep(100);
  assert.equal(presenceOf('you', true), 1, 'a second connection as the same person adds no event');
  assert.equal(watcher.last().people.find((p) => p.id === 'you')?.presence, 'online');
  first.close();
  await sleep(150);
  assert.equal(presenceOf('you', false), 0, 'still connected once, so still online');
  second.close();
  const gone = await watcher.until((f) => f.event?.type === 'presence' && f.event.personId === 'you' && !f.event.online);
  assert.equal(gone.state.people.find((p) => p.id === 'you')?.presence, 'away');
  assert.equal(presenceOf('you', false), 1);
  watcher.close();
});

test('a real browser connected as wei makes him real, and he stays simulated when nobody is connected', async () => {
  const alone = openStream('room=seat-script');
  const real = openStream('room=seat-real&as=wei');
  for (const [room, stream] of [['seat-script', alone], ['seat-real', real]] as const) {
    await stream.until((f) => f.state.job?.status === 'briefed');
    await post('/accept', room, { jobId: 'job-1' });
  }
  const scripted = await alone.until((f) => f.state.people.some((p) => p.id === 'wei'));
  assert.equal(scripted.state.people.find((p) => p.id === 'wei')?.simulated, true);
  const live = await real.until((f) => f.state.people.find((p) => p.id === 'wei')?.simulated === false && f.state.people.some((p) => p.id === 'ana'));
  assert.equal(live.state.people.find((p) => p.id === 'wei')?.presence, 'online');
  assert.equal(live.state.people.find((p) => p.id === 'ana')?.simulated, true);
  alone.close();
  real.close();
});

test('the stream sends a heartbeat comment so idle connections stay open', async () => {
  const s = openStream('room=beat');
  await s.until((f) => f.state.room === 'beat');
  await sleep(450);
  assert.ok(s.pings.length >= 2, `pings seen: ${s.pings.length}`);
  assert.ok(s.pings.every((p) => p === ': ping'));
  s.close();
});

test('the whole story can be driven over HTTP with "by", and Antibody blocks before anyone is asked', { timeout: 30_000 }, async () => {
  const s = openStream('room=drive&as=you');
  const ok = async (path: string, body: unknown) => assert.equal((await post(path, 'drive', body)).status, 200, path);
  await s.until((f) => f.state.attention?.kind === 'accept');
  await ok('/accept', { jobId: 'job-1', by: 'you' });
  const take = await s.until((f) => f.state.attention?.kind === 'take');
  assert.equal((take.state.attention as { personId: string }).personId, 'ana');
  assert.equal((await post('/take', 'drive', { personId: 'wei', taskId: 't3' })).status, 400, 'only the person asked can take');
  await ok('/take', { personId: 'ana', taskId: 't3' });
  const question = await s.until((f) => f.state.attention?.kind === 'question');
  assert.equal((await post('/answer', 'drive', { questionId: 'q1', answer: 'Forward to caretaker', by: 'nobody' })).status, 400);
  await ok('/answer', { questionId: 'q1', answer: question.state.question!.options[0], by: 'ana' });
  const hold = await s.until((f) => f.state.attention?.kind === 'hold');
  assert.equal(hold.state.hold?.blockedBy, 'antibody');
  assert.equal(hold.state.blocked, 1);
  await ok('/decide', { holdId: hold.state.hold!.id, decision: 'quarantine', by: 'you' });
  const decided = await s.until((f) => f.event?.type === 'decided');
  assert.equal((decided.event as Extract<OnceEvent, { type: 'decided' }>).by, 'you');
  await s.until((f) => f.state.attention?.kind === 'merge');
  await ok('/merge', {});
  const end = await s.until((f) => f.state.merged === '4 branches');
  assert.equal(end.state.blocked, 2);
  assert.equal(end.state.incidents[0]?.id, 'I1');
  s.close();
});

test('at most 20 rooms are kept: the oldest idle room is dropped and starts over if it comes back', { timeout: 30_000 }, async () => {
  const own = await startServer();
  const url = (room: string) => `${own.base}/stream?room=${room}`;
  const snapshot = async (room: string) => {
    const ctl = new AbortController();
    const res = await fetch(url(room), { signal: ctl.signal });
    const reader = res.body!.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    await sleep(150);
    ctl.abort();
    return JSON.parse(first.slice(6, first.indexOf('\n\n'))).state as RoomState;
  };
  try {
    for (let i = 0; i < 21; i++) await snapshot(`cap-${i}`);
    const back = await snapshot('cap-0');
    assert.equal(back.room, 'cap-0');
    assert.equal(back.brief, undefined, 'a dropped room is rebuilt from the start');
    const kept = await snapshot('cap-20');
    assert.ok(kept.brief !== undefined, 'a recent room keeps its progress');
  } finally {
    own.child.kill();
  }
});

test('/connect answers the connect point for the person asked, with a client the picker offers', { timeout: 30_000 }, async () => {
  const s = openStream('room=plug&as=ana');
  await s.until((f) => f.state.attention?.kind === 'accept');
  await post('/accept', 'plug', { jobId: 'job-1' });
  const asked = await s.until((f) => f.state.attention?.kind === 'connect');
  assert.deepEqual(asked.state.attention, { kind: 'connect', personId: 'ana' });
  const bad = (body: unknown) => post('/connect', 'plug', body).then((r) => r.status);
  assert.equal(await bad({ personId: 'wei', client: 'opencode' }), 400, 'only the person asked');
  assert.equal(await bad({ personId: 'ana', client: 'other' }), 400, 'other is not a client you can pick');
  assert.equal(await bad({ personId: 'ana', client: 'cursor' }), 400);
  assert.equal(await bad({ personId: 'ana' }), 400);
  assert.equal(await bad({ personId: 'ana', client: 'opencode', device: 'watch' }), 400);
  assert.equal(await bad({ personId: 'ana', client: 'opencode', by: 'nobody' }), 400);
  assert.equal(await bad({ personId: 'ana', client: 'opencode', device: 'phone', by: 'ana' }), 200);
  const done = await s.until((f) => f.state.connections.some((c) => c.personId === 'ana'));
  const ana = done.state.connections.find((c) => c.personId === 'ana');
  assert.deepEqual([ana?.client, ana?.label, ana?.device, ana?.live], ['opencode', 'OpenCode', 'phone', false]);
  await s.until((f) => f.state.attention?.kind === 'take');
  s.close();
});

test('/join is served from app/public/join.html, like /phone', async () => {
  const [page, file] = await Promise.all([fetch(`${base}/join`), fetch(`${base}/join.html`)]);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(await page.text(), await file.text());
});

const rawRequest = (server: Server, path: string, headers: Record<string, string> = {}, method = 'GET') =>
  new Promise<number>((resolve, reject) => {
    request({ host: '127.0.0.1', port: new URL(server.base).port, path, method, headers }, (res) => {
      res.resume();
      resolve(res.statusCode!);
    }).on('error', reject).end(method === 'POST' ? '{}' : undefined);
  });

test('a request that names another host is refused, so a rebinding page cannot read or drive the server', async () => {
  const port = new URL(base).port;
  assert.equal(await rawRequest(main, '/', { host: `rebind.evil.example:${port}` }), 403);
  assert.equal(await rawRequest(main, '/', { host: `rebind.evil.example` }), 403);
  assert.equal(await rawRequest(main, '/', { host: '127.0.0.1' }), 403, 'the port must match too');
  assert.equal(await rawRequest(main, '/stream?room=host-a', { host: `evil.example:${port}` }), 403);
  assert.equal(await rawRequest(main, '/', { host: `localhost:${port}` }), 200);
  assert.equal(await rawRequest(main, '/', { host: `LOCALHOST:${port}` }), 200);
  assert.equal(await rawRequest(main, '/', { host: `127.0.0.1:${port}` }), 200);
});

test('ALLOW_HOSTS names the hosts a tunnel may use, and those requests still count as tunnelled', async () => {
  const own = await startServer({ ALLOW_HOSTS: 'Demo.example.org, other.example.org' });
  try {
    assert.equal(await rawRequest(own, '/', { host: 'demo.example.org' }), 200);
    assert.equal(await rawRequest(own, '/', { host: 'other.example.org' }), 200);
    assert.equal(await rawRequest(own, '/', { host: 'third.example.org' }), 403);
    assert.equal(await rawRequest(own, '/live/memory', { host: 'demo.example.org' }), 403, 'no forwarding header needed to be treated as a tunnel');
    assert.equal(await rawRequest(own, '/reset', { host: 'demo.example.org', 'content-type': 'application/json' }, 'POST'), 403);
  } finally {
    own.child.kill();
  }
});

test('a POST must be application/json, so a cross-site form or no-cors fetch cannot reach a handler', async () => {
  const hit = (headers: Record<string, string>) => rawRequest(main, '/reset?room=ct', headers, 'POST');
  assert.equal(await hit({}), 415);
  assert.equal(await hit({ 'content-type': 'text/plain' }), 415);
  assert.equal(await hit({ 'content-type': 'application/x-www-form-urlencoded' }), 415);
  assert.equal(await hit({ 'content-type': 'application/json; charset=utf-8' }), 400, 'JSON gets through to the handler, which says the room is unknown');
  assert.equal((await fetch(`${base}/live/connect?room=ct`, { method: 'POST', body: '{"personId":"x","client":"other"}' })).status, 415);
});

async function viewer(server: Server, query: string) {
  const ctl = new AbortController();
  const res = await fetch(`${server.base}/stream?${query}`, { signal: ctl.signal });
  // The closure keeps `res` reachable: a response that is garbage collected unread closes its connection.
  return { status: res.status, close: () => (ctl.abort(), res.body?.cancel().catch(() => {})) };
}

test('a room takes 8 viewers and the server 100; one more is refused and the rest keep working', { timeout: 30_000 }, async () => {
  // Slow script: these viewers never read, and a fast script would fill their backlog and drop them.
  const own = await startServer({ SPEED: '1' });
  const open: { close: () => void }[] = [];
  try {
    for (let i = 0; i < 8; i++) {
      const v = await viewer(own, 'room=crowd');
      assert.equal(v.status, 200);
      open.push(v);
    }
    assert.equal((await viewer(own, 'room=crowd')).status, 503, 'the ninth viewer in one room');
    assert.equal((await viewer(own, 'room=quiet')).status, 200, 'another room is not affected');
    for (let room = 0; open.length < 100; room++) {
      for (let i = 0; i < 8 && open.length < 100; i++) {
        const v = await viewer(own, `room=fill-${room}`);
        assert.equal(v.status, 200);
        open.push(v);
      }
    }
    assert.equal((await viewer(own, 'room=one-more')).status, 503, 'the 101st viewer on the server');
    open.splice(0, 2).forEach((v) => v.close());
    await sleep(100);
    assert.equal((await viewer(own, 'room=crowd')).status, 200, 'a freed place is taken again');
  } finally {
    open.forEach((v) => v.close());
    own.child.kill();
  }
});

test('a viewer that stops reading is dropped once 512 KB are waiting for it', { timeout: 30_000 }, async () => {
  const room = 'slow';
  const watcher = openStream(`room=${room}`);
  await watcher.until((f) => f.state.room === room);
  const slow = connect(Number(new URL(base).port), '127.0.0.1');
  slow.on('error', () => {});
  slow.write(`GET /stream?room=${room}&as=you HTTP/1.1\r\nHost: 127.0.0.1:${new URL(base).port}\r\n\r\n`);
  slow.pause();
  await watcher.until((f) => f.event?.type === 'presence' && f.event.personId === 'you' && f.event.online);
  for (let i = 0; i < 300 && !watcher.frames.some((f) => f.event?.type === 'presence' && f.event.personId === 'you' && !f.event.online); i++) {
    await fetch(`${base}/live/check?room=${room}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ personId: 'you', tool: 'Bash', input: { command: `echo ${'x'.repeat(100)}` } }),
    });
  }
  await watcher.until((f) => f.event?.type === 'presence' && f.event.personId === 'you' && !f.event.online, 2000);
  slow.destroy();
  watcher.close();
});
