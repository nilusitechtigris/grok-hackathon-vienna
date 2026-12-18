import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beats } from '../public/film.js';

const DOS = new Set([
  'title', 'boot', 'reveal', 'note', 'caption', 'wait', 'focus', 'focusEach', 'wide', 'shot', 'click',
  'open', 'show', 'hide', 'view', 'replay', 'hold', 'wipe', 'end',
]);
const FRAMES = new Set(['main', 'ana', 'phone', 'wei']);
const DIRS = new Set([
  'inbox', 'email', 'job', 'brief', 'finding', 'accept', 'graph', 'node', 'world', 'person', 'tasks', 'task', 'catchup', 'take', 'question',
  'answer', 'hold', 'evidence', 'quarantine', 'keep', 'rule', 'incident', 'merge', 'merge-ship', 'live', 'antibody',
  'sources', 'source', 'agent-badge', 'commit', 'nav', 'memory-view', 'graph-counter',
  'join-card', 'join-continue', 'agent', 'mcp-command', 'mcp-copy', 'mcp-waiting', 'mcp-connected', 'open-board',
  'phone-card',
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

test('the film has the eleven beats of the v2 table, in order', () => {
  assert.deepEqual(beats.map((b: any) => b.id), ['title', 'email', 'brief', 'team', 'catchup', 'work', 'attack', 'never-twice', 'ship', 'memory', 'close']);
});

test('every step has a known do', () => {
  for (const { beat, s } of steps) assert.ok(DOS.has(s.do), `${beat}: unknown do ${s.do}`);
});

test('focus and click targets name a frame and a contract data-dir', () => {
  for (const { s } of steps.filter(({ s }: any) => ['focus', 'click', 'focusEach'].includes(s.do))) {
    assert.ok(FRAMES.has(s.frame), `bad frame ${s.frame}`);
    if (s.do === 'focusEach') s.list(fixture).forEach(checkDir);
    else checkDir(dirOf(s));
  }
});

test('open, show, hide, view and replay name a frame', () => {
  for (const { s } of steps.filter(({ s }: any) => ['open', 'show', 'hide', 'view', 'replay'].includes(s.do))) {
    assert.ok(FRAMES.has(s.frame), `bad frame ${s.frame}`);
  }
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

test('captions are short, one idea each', () => {
  for (const { beat, s } of steps.filter(({ s }: any) => s.do === 'caption')) assert.ok(s.text.length <= 60, `${beat}: ${s.text.length} chars`);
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
  assert.equal(at('never-twice')[1], 'shot');
});

test('beat 8 redraws the memory so the incident is seen growing', () => {
  const at = (id: string) => (beats as any[]).find((b) => b.id === id).steps.map((s: any) => s.do);
  assert.deepEqual(at('never-twice').slice(0, 3), ['view', 'shot', 'replay']);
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
  const text = close.cards.map((c: any) => [c.text, ...(c.lines ?? [])].join(' ')).join(' ');
  for (const needle of ['Make mistakes. Just never the same one twice.', 'Built today in Vienna by one person and their agents.', 'eval/results.json', '11 of 20', '24 harmless', '[after: pending]', 'scripted']) {
    assert.ok(text.includes(needle), `missing "${needle}"`);
  }
});
