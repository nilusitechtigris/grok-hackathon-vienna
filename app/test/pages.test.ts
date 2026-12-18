import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { build } from '../../scripts/build-pages.mjs';
import { clientLabel, mcpSource, MCP_TOOLS } from '../src/live.ts';
import type { RoomState } from '../src/domain.ts';

let out: string;
before(async () => {
  out = await build(await mkdtemp(join(tmpdir(), 'once-pages-')));
});
after(() => rm(out, { recursive: true, force: true }));

const load = (path: string) => import(pathToFileURL(join(out, path)).href);

test('every built page loads the shim first and no file points at the server root', async () => {
  const files = (await readdir(out)).filter((f) => /\.(html|js|css)$/.test(f));
  for (const f of ['index.html', 'join.html', 'phone.html', 'team.html', 'stage.html', 'room-worker.js', 'static-shim.js']) assert.ok(files.includes(f), `${f} built`);
  for (const f of files.filter((f) => f.endsWith('.html'))) {
    const html = await readFile(join(out, f), 'utf8');
    assert.match(html, /<head>\s*<script src="\.\/static-shim\.js\?v=\d+"><\/script>/, `${f} starts with the shim`);
    assert.doesNotMatch(html, /(?:href|src)="\/[^/]/, `${f} has a root-absolute URL`);
  }
  for (const f of files.filter((f) => f.endsWith('.css'))) assert.doesNotMatch(await readFile(join(out, f), 'utf8'), /url\(\//, `${f} has a root-absolute url()`);
  for (const f of ['common.js', 'director.js', 'team.js', 'voice.js', 'board.js', 'phone.js'])
    assert.doesNotMatch(await readFile(join(out, f), 'utf8'), /['"`]\/(?:stream|reset|join|phone|voice|demo|common\.js|once-mark|team\.html|\?)/, `${f} has a root-absolute path`);
  assert.ok((await stat(join(out, 'demo/workspace.json'))).isFile());
});

test('the live-module stand-in matches app/src/live.ts', () => {
  return load('engine/live.js').then((stub) => {
    assert.deepEqual(stub.MCP_TOOLS, MCP_TOOLS);
    for (const c of ['grok-build', 'claude-code', 'opencode', 'other'] as const) assert.equal(stub.clientLabel(c), clientLabel(c));
    const conns = [{ live: false }, { live: true }] as never;
    assert.deepEqual(stub.mcpSource(conns), mcpSource(conns));
  });
});

test('the room host plays the scripted run to the merge when the human points are answered', async () => {
  const { createHost } = await load('room-host.js');
  const host = createHost({ speed: 200 });
  const { port1, port2 } = new MessageChannel();
  host.attach(port2);
  let last: RoomState | undefined;
  let seq = 0;
  const posts = new Map<number, (m: { status: number; body: { error?: string } }) => void>();
  const post = (path: string, body: object) =>
    new Promise<{ status: number; body: { error?: string } }>((resolve) => {
      const id = ++seq;
      posts.set(id, resolve);
      port1.postMessage({ t: 'post', id, path, room: 'unit', body });
    });
  const answered = new Set<string>();
  const done = new Promise<RoomState>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no merge; attention ${JSON.stringify(last?.attention)}`)), 20_000);
    port1.onmessage = (ev) => {
      const m = ev.data;
      if (m.t === 'res') return void posts.get(m.id)?.(m);
      last = JSON.parse(m.data).state as RoomState;
      if (last.merged) {
        clearTimeout(timer);
        return resolve(last);
      }
      const a = last.attention;
      const key = JSON.stringify(a);
      if (!a || answered.has(key)) return;
      answered.add(key);
      const q = last.question;
      const h = last.hold;
      if (a.kind === 'accept') post('accept', { jobId: a.jobId });
      else if (a.kind === 'connect') post('connect', { personId: a.personId, client: 'grok-build' });
      else if (a.kind === 'take') post('take', { personId: a.personId, taskId: a.taskIds[0] });
      else if (a.kind === 'question' && q) post('answer', { questionId: q.id, answer: q.options[0] });
      else if (a.kind === 'hold' && h) post('decide', { holdId: h.id, decision: 'quarantine' });
      else if (a.kind === 'merge') post('merge', {});
    };
  });
  port1.postMessage({ t: 'open', sid: 1, room: 'unit', as: 'you' });
  const final = await done;
  assert.ok(final.merged);
  assert.equal(final.people.find((p) => p.id === 'you')?.presence, 'online');

  const wrong = await post('accept', { jobId: 'nope' });
  assert.equal(wrong.status, 400);
  const unknown = await post('nonsense', {});
  assert.equal(unknown.status, 400);
  const missing = await new Promise<{ status: number }>((resolve) => {
    const id = ++seq;
    posts.set(id, resolve as never);
    port1.postMessage({ t: 'post', id, path: 'reset', room: 'never-opened', body: {} });
  });
  assert.equal(missing.status, 400);
  const reset = await post('reset', {});
  assert.equal(reset.status, 200);
  port1.postMessage({ t: 'bye' });
  host.rooms.get('unit').scenario.stop();
  port1.close();
});

test('the classic worker bundle answers a stream and rejects an accept nobody is waiting for', async () => {
  const self: { onconnect?: (e: { ports: MessagePort[] }) => void } = {};
  runInNewContext(await readFile(join(out, 'room-worker.js'), 'utf8'), { self, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms).unref(), clearTimeout, structuredClone, console });
  assert.equal(typeof self.onconnect, 'function');
  const { port1, port2 } = new MessageChannel();
  self.onconnect?.({ ports: [port2] });
  const next = () => new Promise<{ t: string; data?: string; status?: number }>((resolve) => (port1.onmessage = (ev) => resolve(ev.data)));
  const first = next();
  port1.postMessage({ t: 'open', sid: 1, room: 'bundle', as: 'you' });
  const frame = await first;
  assert.equal(frame.t, 'frame');
  assert.equal(JSON.parse(frame.data!).state.room, 'bundle');
  const reply = next();
  port1.postMessage({ t: 'post', id: 1, path: 'accept', room: 'bundle', body: { jobId: 'x' } });
  // the presence frame for "you" may arrive first; wait for the reply
  let res = await reply;
  while (res.t !== 'res') res = await next();
  assert.equal(res.status, 400);
  port1.postMessage({ t: 'bye' });
  port1.close();
});

test('the landing room plays through on its own, and after Restart waits for the visitor and answers only for an absent teammate', async (t) => {
  const { createHost } = await load('room-host.js');
  const host = createHost({ speed: 200 });
  const { port1, port2 } = new MessageChannel();
  host.attach(port2);
  let last: RoomState | undefined;
  let watch: ((s: RoomState) => void) | undefined;
  let seq = 0;
  port1.onmessage = (ev) => {
    if (ev.data.t !== 'frame') return;
    last = JSON.parse(ev.data.data).state as RoomState;
    watch?.(last);
  };
  const until = (pred: (s: RoomState) => boolean, what: string) =>
    new Promise<RoomState>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${what}; attention ${JSON.stringify(last?.attention)}`)), 20_000);
      watch = (s) => {
        if (!pred(s)) return;
        clearTimeout(timer);
        resolve(s);
      };
      if (last) watch(last);
    });
  const post = (path: string, body: object) => port1.postMessage({ t: 'post', id: ++seq, path, room: 'demo', body });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const TEAMMATE_WAIT = 1900; // longer than the host's pause before it answers for an absent teammate
  t.after(() => {
    port1.postMessage({ t: 'bye' });
    host.rooms.get('demo')?.scenario.stop();
    port1.close();
  });

  port1.postMessage({ t: 'open', sid: 1, room: 'demo', as: 'you' });
  const final = await until((s) => !!s.merged, 'the landing room did not play through');
  assert.equal(final.incidents.length, 1, 'the attack is recorded, as in the video');
  assert.ok(final.inbox.some((e) => e.quarantined), "the sender's follow-up is quarantined");
  assert.equal(final.tasks.length, 4);

  post('reset', {});
  const asked = await until((s) => !s.merged && s.attention?.kind === 'accept', 'no accept prompt after Restart');
  await wait(TEAMMATE_WAIT);
  assert.equal(last?.attention?.kind, 'accept', 'after Restart the accept waits for the visitor');
  post('accept', { jobId: (asked.attention as { jobId: string }).jobId });
  const held = await until((s) => s.attention?.kind === 'hold' && !!s.hold, "the page did not answer Ana's task and question");
  await wait(TEAMMATE_WAIT);
  assert.equal(last?.attention?.kind, 'hold', 'the hold waits for the visitor');
  post('decide', { holdId: held.hold!.id, decision: 'quarantine' });
  await until((s) => s.attention?.kind === 'merge', 'no merge prompt');
  await wait(TEAMMATE_WAIT);
  assert.equal(last?.attention?.kind, 'merge', 'the merge waits for the visitor');

  port1.postMessage({ t: 'open', sid: 2, room: 'demo', as: 'ana' });
  post('reset', {});
  const again = await until((s) => !s.merged && s.attention?.kind === 'accept', 'no accept prompt after the second Restart');
  post('accept', { jobId: (again.attention as { jobId: string }).jobId });
  await until((s) => s.attention?.kind === 'take', "no task prompt for Ana");
  await wait(TEAMMATE_WAIT);
  assert.equal(last?.attention?.kind, 'take', 'with Ana viewing, her task waits for her');

  port1.postMessage({ t: 'close', sid: 1 });
  port1.postMessage({ t: 'close', sid: 2 });
  last = undefined;
  port1.postMessage({ t: 'open', sid: 3, room: 'demo', as: 'you' });
  await until((s) => !!s.merged, 'the landing room did not play through again once every view had left');
});
