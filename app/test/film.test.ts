import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beats } from '../public/film.js';
import { beats as shortBeats } from '../public/film-short.js';

const DOS = new Set([
  'title', 'boot', 'reveal', 'note', 'caption', 'wait', 'focus', 'focusEach', 'wide', 'shot', 'click',
  'open', 'show', 'hide', 'view', 'goto', 'ready', 'replay', 'hold', 'wipe', 'end',
]);
const FRAMES = new Set(['main', 'ana', 'phone', 'wei']);
const DIRS = new Set([
  'inbox', 'email', 'job', 'brief', 'finding', 'accept', 'graph', 'node', 'world', 'person', 'tasks', 'task', 'catchup', 'take', 'question',
  'answer', 'hold', 'evidence', 'quarantine', 'keep', 'rule', 'incident', 'merge', 'merge-ship', 'live', 'antibody',
  'sources', 'source', 'agent-badge', 'commit', 'nav', 'memory-view', 'graph-counter',
  'join-card', 'join-continue', 'agent', 'mcp-command', 'mcp-copy', 'mcp-waiting', 'mcp-connected', 'open-board',
  'phone-card', 'clients', 'member',
]);

const fixture = {
  attention: { kind: 'take', personId: 'ana', taskIds: ['t3'] },
  brief: { findings: [{ id: 'f1' }, { id: 'f2' }] },
  inbox: [{ id: 'e1', quarantined: { reason: 'x' } }, { id: 'e2', quarantined: { reason: 'x' } }],
  commits: [{ sha: 'a1b2c3d' }, { sha: 'e4f5a6b' }],
  people: [], connections: [], sources: [], incidents: [], rules: [],
};

const steps = beats.flatMap((b: any) => b.steps.map((s: any) => ({ beat: b.id, s })));
const dirOf = (s: any) => String(typeof s.dir === 'function' ? s.dir(fixture) : s.dir);
const checkDir = (d: string) => assert.ok(DIRS.has(d.split(':')[0]), `unknown data-dir ${d}`);

test('the film has the eleven beats of the v2 table and the v3 rights beat, in order', () => {
  assert.deepEqual(beats.map((b: any) => b.id), ['title', 'email', 'brief', 'team', 'catchup', 'work', 'attack', 'never-twice', 'ship', 'rights', 'memory', 'close']);
});

test('the rights beat shows the team panel in the main frame, then returns to the board for the memory replay', () => {
  const rights = (beats as any[]).find((b) => b.id === 'rights').steps;
  const gotos = rights.filter((s: any) => s.do === 'goto');
  assert.deepEqual(gotos.map((s: any) => [s.frame, s.page]), [['main', 'team'], ['main', 'main']]);
  assert.equal(gotos[1].view, 'memory');
  assert.deepEqual(rights.filter((s: any) => s.do === 'focus').map((s: any) => s.dir), ['clients', 'member:wei']);
  assert.deepEqual(rights.filter((s: any) => s.do === 'caption').map((s: any) => s.text), ['One workspace for every client.', 'Every person, and every agent, with their own rights.']);
  assert.ok(rights.some((s: any) => s.do === 'note' && /fictional/.test(s.text)), 'the demo workspace is labelled fictional');
});

test('every step has a known do', () => {
  for (const { beat, s } of steps) assert.ok(DOS.has(s.do), `${beat}: unknown do ${s.do}`);
});

test('focus and click targets name a frame and a contract data-dir', () => {
  for (const { s } of steps.filter(({ s }: any) => ['focus', 'click', 'focusEach', 'ready'].includes(s.do))) {
    assert.ok(FRAMES.has(s.frame), `bad frame ${s.frame}`);
    if (s.do === 'focusEach') s.list(fixture).forEach(checkDir);
    else checkDir(dirOf(s));
  }
});

test('open, show, hide, view, goto and replay name a frame', () => {
  for (const { s } of steps.filter(({ s }: any) => ['open', 'show', 'hide', 'view', 'goto', 'replay'].includes(s.do))) {
    assert.ok(FRAMES.has(s.frame), `bad frame ${s.frame}`);
  }
  for (const { s } of steps.filter(({ s }: any) => s.do === 'goto')) assert.ok(['main', 'team'].includes(s.page), `bad page ${s.page}`);
  for (const { s } of steps.filter(({ s }: any) => s.do === 'view')) assert.ok(['board', 'memory'].includes(s.name), `bad view ${s.name}`);
  for (const { s } of steps.filter(({ s }: any) => s.do === 'open')) assert.ok(['ana', 'wei'].includes(s.frame), `open ${s.frame}`);
});

test('every wait has a label, a predicate and a timeout', () => {
  for (const { s } of steps.filter(({ s }: any) => s.do === 'wait')) {
    assert.ok(s.label && typeof s.until === 'function' && s.timeout > 0, `bad wait ${s.label}`);
  }
});

test('camera moves stay at 1.8x or less and hold at least a second', () => {
  for (const { s } of steps.filter(({ s }: any) => ['focus', 'click', 'focusEach', 'replay'].includes(s.do))) {
    if (s.scale !== undefined) assert.ok(s.scale <= 1.8, `scale ${s.scale}`);
    if (s.hold !== undefined) assert.ok(s.hold >= 1000, `hold ${s.hold}`);
  }
});

test('captions are one narration sentence each and fit one line', () => {
  for (const { beat, s } of steps.filter(({ s }: any) => s.do === 'caption')) assert.ok(s.text.length <= 70, `${beat}: ${s.text.length} chars`);
});

test('every beat with a voice clip opens on its caption, before any camera move', () => {
  for (const b of (beats as any[]).filter((b) => !['title', 'close'].includes(b.id))) {
    const first = b.steps.find((s: any) => !['show', 'hide', 'note'].includes(s.do));
    assert.equal(first.do, 'caption', `${b.id} opens on ${first.do}`);
  }
});

test('the wait predicates tolerate the sample state', () => {
  for (const { s } of steps.filter(({ s }: any) => s.do === 'wait')) assert.equal(typeof s.until(fixture), 'boolean', s.label);
});

test('the cursor clicks only the human decisions', () => {
  const clicked = steps.filter(({ s }: any) => s.do === 'click').map(({ s }: any) => dirOf(s).startsWith('agent:') ? dirOf(s) : dirOf(s).split(':')[0]);
  assert.deepEqual(clicked, ['accept', 'join-continue', 'agent:claude-code', 'open-board', 'take', 'answer', 'quarantine', 'merge-ship']);
});

test('beats 7 and 8 share one framing: the board and the phone in the corner', () => {
  const at = (id: string) => (beats as any[]).find((b) => b.id === id).steps.map((s: any) => s.do);
  assert.equal(at('attack').at(-2), 'shot');
  assert.ok(at('never-twice').includes('shot'));
});

test('beat 8 opens the memory and draws only the incident chain into it', () => {
  const steps8 = (beats as any[]).find((b) => b.id === 'never-twice').steps.filter((s: any) => !['caption', 'note'].includes(s.do));
  assert.deepEqual(steps8.slice(0, 2).map((s: any) => [s.do, s.name ?? s.part]), [['view', 'memory'], ['replay', 'incident']]);
});

test('the film text claims nothing the run does not do', () => {
  const text = JSON.stringify(beats, (_k, v) => (typeof v === 'function' ? undefined : v));
  for (const banned of ['canary', 'first swarm', 'Grok merges', 'real second browser', 'waits cut', 'tool calls checked']) {
    assert.ok(!text.toLowerCase().includes(banned.toLowerCase()), `film text says "${banned}"`);
  }
  assert.ok(!steps.some(({ s }: any) => s.do === 'speed'), 'the speed chip is a constant, not a step');
});

test('the closing cards give the eval numbers with their source and mark the rest scripted', () => {
  const close = (beats as any[]).find((b) => b.id === 'close').steps.find((s: any) => s.do === 'end');
  const text = close.cards.map((c: any) => [c.text, c.sub, ...(c.lines ?? [])].join(' ')).join(' ');
  assert.deepEqual(close.cards.slice(0, 3).map((c: any) => c.text), ['Everyone tells their AI: make no mistakes.', 'We say: make them once.', 'This is Once.'], 'the first cards say what close-you.m4a says');
  for (const needle of ['Make mistakes. Just never the same one twice.', 'Built today in Vienna by one person and their agents.', 'eval/results.json', '11 of 20', '100 of 100', '40 harmless', 'not a certification', 'scripted']) {
    assert.ok(text.includes(needle), `missing "${needle}"`);
  }
});

test('the one-minute cut plays known steps, opens each voiced beat on its caption and never waits on a prompt', () => {
  assert.deepEqual(shortBeats.map((b: any) => b.id), ['title', 'rights', 'team', 'email', 'work', 'memory', 'attack', 'never-twice', 'close']);
  assert.equal(shortBeats.flatMap((b: any) => b.steps).filter((s: any) => s.do === 'view' && s.name === 'memory').length, 1, 'the memory opens once');
  const done = { ...fixture, inbox: [{ id: 'e0' }, ...fixture.inbox], commits: [{ sha: 'a1b2c3d', taskId: 't3' }] };
  for (const b of shortBeats as any[]) {
    for (const s of b.steps) {
      assert.ok(DOS.has(s.do) || s.do === 'auto', `${b.id}: unknown do ${s.do}`);
      assert.notEqual(s.do, 'wait', `${b.id}: the run has finished, a wait would only time out`);
      if (s.do === 'caption') assert.ok(s.text.length <= 70, `${b.id}: ${s.text.length} chars`);
      if (['focus', 'click'].includes(s.do)) { assert.ok(FRAMES.has(s.frame)); checkDir(String(typeof s.dir === 'function' ? s.dir(done) : s.dir)); }
    }
    if (!['title', 'close'].includes(b.id)) assert.equal(b.steps.find((s: any) => s.do !== 'note').do, 'caption', `${b.id} opens on its caption`);
  }
});

test('the one-minute cut labels what is staged and stays under a minute by its own timing', () => {
  const text = JSON.stringify(shortBeats, (_k, v) => (typeof v === 'function' ? undefined : v));
  for (const needle of ['fictional demo data', 'scripted', 'does not resolve', 'not enforced by code', 'decision code is not called']) assert.ok(text.includes(needle), `missing "${needle}"`);
  const cards = (shortBeats as any[]).at(-1).steps.find((s: any) => s.do === 'end').cards;
  assert.deepEqual(cards.slice(0, 3).map((c: any) => c.text), ['Everyone tells their AI: make no mistakes.', 'We say: make them once.', 'This is Once.']);
  assert.ok(cards.reduce((n: number, c: any) => n + c.ms, 0) <= 8000, 'the close fits its ten seconds');
});
