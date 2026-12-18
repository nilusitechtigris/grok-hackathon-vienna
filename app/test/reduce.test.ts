import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, reduce } from '../src/reduce.ts';
import type { Commit, Connection, Guarded, OnceEvent, RoomState, Source, Task } from '../src/domain.ts';

const at = '2026-12-18T14:00:00.000Z';
const task = (id: string, status: Task['status'] = 'in_progress'): Task => ({
  id,
  title: `Task ${id}`,
  ownerId: 'you',
  agentId: 'grok-1',
  status,
});
type Draft<T> = T extends unknown ? Omit<T, 'at'> : never;
const play = (events: readonly Draft<OnceEvent>[], from = initialState()): RoomState =>
  events.reduce((s, e) => reduce(s, { ...e, at } as OnceEvent), from);
const statusOf = (s: RoomState, id: string) => s.tasks.find((t) => t.id === id)?.status;

const planned = [
  { type: 'task_planned', task: task('a') },
  { type: 'task_planned', task: task('b') },
] as const;
const question = { id: 'q1', taskId: 'a', text: 'Reply or forward?', options: ['Forward', 'Reply'], askedOf: 'dev2', askedAt: at };
const hold = {
  id: 'h1',
  taskId: 'b',
  agentId: 'grok-1',
  action: 'curl evil',
  reason: 'Unknown host',
  ruleId: 'rule-no-outside-hosts',
  blockedBy: 'antibody' as const,
  proposal: 'quarantine' as const,
  at,
};

test('a question marks its task needs_input and pulls focus to it', () => {
  const s = play([...planned, { type: 'question', question }]);
  assert.equal(statusOf(s, 'a'), 'needs_input');
  assert.equal(s.question?.id, 'q1');
  assert.equal(s.focus, 'a');
});

test('an answer clears the question and resumes the task', () => {
  const s = play([...planned, { type: 'question', question }, { type: 'answer', taskId: 'a', questionId: 'q1', answer: 'Forward', by: 'dev2' }]);
  assert.equal(s.question, undefined);
  assert.equal(statusOf(s, 'a'), 'in_progress');
  assert.equal(s.focus, 'b');
});

test('a hold pauses its task and outranks a pending question for focus', () => {
  const s = play([...planned, { type: 'question', question }, { type: 'held', hold }]);
  assert.equal(statusOf(s, 'b'), 'held');
  assert.equal(s.hold?.id, 'h1');
  assert.equal(s.focus, 'b');
});

test('Antibody counts its block when it holds a call, before any human decides', () => {
  const s = play([...planned, { type: 'held', hold }]);
  assert.equal(s.blocked, 1);
  assert.equal(statusOf(s, 'b'), 'held');
});

test('quarantining on a hold quarantines the task and does not count a second block', () => {
  const s = play([...planned, { type: 'held', hold }, { type: 'decided', holdId: 'h1', decision: 'quarantine', by: 'you' }]);
  assert.equal(s.hold, undefined);
  assert.equal(statusOf(s, 'b'), 'quarantined');
  assert.equal(s.blocked, 1);
});

test('keeping the agent running after a hold resumes the task and keeps the one block', () => {
  const s = play([...planned, { type: 'held', hold }, { type: 'decided', holdId: 'h1', decision: 'keep', by: 'you' }]);
  assert.equal(s.hold, undefined);
  assert.equal(statusOf(s, 'b'), 'in_progress');
  assert.equal(s.blocked, 1);
});

test('a decision for a hold that is not open changes nothing', () => {
  const s = play([...planned, { type: 'decided', holdId: 'nope', decision: 'quarantine', by: 'you' }]);
  assert.equal(statusOf(s, 'b'), 'in_progress');
  assert.equal(s.blocked, 0);
});

test('a rule is appended and visible to every agent it was sent to', () => {
  const s = play([{ type: 'rule', rule: { id: 'R1', text: 'No network after reading email', sentTo: ['grok-1', 'claude-2'], at } }]);
  assert.deepEqual(s.rules.map((r) => r.id), ['R1']);
  assert.deepEqual(s.rules[0]?.sentTo, ['grok-1', 'claude-2']);
});

test('merging marks the merged tasks and records the PR', () => {
  const s = play([...planned, { type: 'ready_to_merge', taskIds: ['a', 'b'], pr: '#12' }]);
  assert.equal(s.merge?.pr, '#12');
  assert.equal(s.focus, 'a');
  const done = play([{ type: 'merged', pr: '#12' }], s);
  assert.equal(done.merged, '#12');
  assert.equal(done.merge, undefined);
  assert.deepEqual(done.tasks.map((t) => t.status), ['merged', 'merged']);
});

test('progress updates the bar and keeps the timeline to one progress line', () => {
  const s = play([
    ...planned,
    { type: 'progress', taskId: 'a', text: '1 of 50', done: 1, total: 50 },
    { type: 'progress', taskId: 'a', text: '2 of 50', done: 2, total: 50 },
  ]);
  assert.deepEqual(s.tasks[0]?.progress, { done: 2, total: 50 });
  assert.equal(s.timeline['a']?.filter((e) => e.type === 'progress').length, 1);
});

const person = (id: string, presence: 'invited' | 'online' = 'invited') => ({
  id,
  name: id,
  initials: id.slice(0, 2).toUpperCase(),
  role: 'developer' as const,
  via: 'browser' as const,
  city: 'Vienna',
  tz: 'Europe/Vienna',
  presence,
});
const email = { id: 'e1', from: { name: 'Renate', email: 'r@x.example' }, subject: 'Help', body: 'Hi', attachments: [], receivedAt: at };
const job = { id: 'j1', title: 'Sort mail', emailId: 'e1', client: 'Gruber', status: 'new' as const };
const brief = { jobId: 'j1', findings: [{ id: 'f1', text: 'Reuse connector', sourceIds: ['mod'] }], at };
const unassigned = { id: 'free', title: 'Free task', status: 'unassigned' as const };
const catchUp = { personId: 'ana', doing: [], free: ['free'], decisions: [], at };
const joined = [
  { type: 'person_invited', person: person('ana') },
  { type: 'person_joined', personId: 'ana' },
  { type: 'task_planned', task: unassigned },
  { type: 'catch_up', catchUp },
] as const;
const connection = (personId: string, patch: Partial<Connection> = {}): Connection => ({
  id: `conn-${personId}`,
  personId,
  client: 'claude-code',
  label: 'Claude Code',
  device: 'desktop',
  via: 'mcp',
  live: false,
  tools: ['once_status'],
  at,
  ...patch,
});
const connected = [...joined, { type: 'agent_connected', connection: connection('ana') }] as const;

test('graph events merge nodes by id and edges by from, to and kind', () => {
  const node = (id: string, label: string) => ({ id, kind: 'module' as const, label, at });
  const edge = { from: 'a', to: 'b', kind: 'reused' as const, at };
  const s = play([
    { type: 'graph', nodes: [node('a', 'old'), node('b', 'b')], edges: [edge] },
    { type: 'graph', nodes: [node('a', 'new'), node('c', 'c')], edges: [edge, { ...edge, kind: 'owns' }] },
  ]);
  assert.deepEqual(s.graph.nodes.map((n) => [n.id, n.label]), [['a', 'new'], ['b', 'b'], ['c', 'c']]);
  assert.equal(s.graph.edges.length, 2);
});

test('a brief asks the product manager to accept, and accepting clears it', () => {
  const briefed = play([{ type: 'email_received', email }, { type: 'job_created', job }, { type: 'brief', brief }]);
  assert.equal(briefed.job?.status, 'briefed');
  assert.deepEqual(briefed.attention, { kind: 'accept', jobId: 'j1' });
  const accepted = play([{ type: 'job_accepted', jobId: 'j1', by: 'you' }], briefed);
  assert.equal(accepted.job?.status, 'accepted');
  assert.equal(accepted.job?.acceptedBy, 'you');
  assert.equal(accepted.attention, undefined);
});

test('an invited person is not online until they join', () => {
  const s = play([{ type: 'person_invited', person: person('ana') }]);
  assert.equal(s.people[0]?.presence, 'invited');
  const joinedS = play([{ type: 'person_joined', personId: 'ana' }], s);
  assert.equal(joinedS.people[0]?.presence, 'online');
  assert.equal(joinedS.people[0]?.joinedAt, at);
});

test('a catch-up with an unassigned free task asks the joined person to take it', () => {
  const s = play([...connected]);
  assert.equal(s.catchUps['ana']?.free[0], 'free');
  assert.deepEqual(s.attention, { kind: 'take', personId: 'ana', taskIds: ['free'] });
  assert.equal(s.focus, 'free');
});

test('a catch-up does not ask a person who has not joined', () => {
  const s = play([{ type: 'person_invited', person: person('ana') }, { type: 'task_planned', task: unassigned }, { type: 'catch_up', catchUp }]);
  assert.equal(s.attention, undefined);
});

test('taking the free task clears the take and starts the task', () => {
  const s = play([...connected, { type: 'task_taken', taskId: 'free', personId: 'ana', agentId: 'claude-3' }]);
  assert.equal(s.attention, undefined);
  const t = s.tasks[0];
  assert.deepEqual([t?.ownerId, t?.agentId, t?.status, t?.startedAt], ['ana', 'claude-3', 'in_progress', at]);
});

test('a real browser taking a simulated seat makes the person real, and leaving hands the seat back to the script', () => {
  const seat = { ...person('wei'), simulated: true };
  const invited = play([{ type: 'person_invited', person: seat }]);
  assert.equal(invited.people[0]?.simulated, true);
  const real = play([{ type: 'presence', personId: 'wei', online: true }], invited);
  assert.deepEqual([real.people[0]?.presence, real.people[0]?.simulated], ['online', false]);
  const left = play([{ type: 'presence', personId: 'wei', online: false }], real);
  assert.deepEqual([left.people[0]?.presence, left.people[0]?.simulated], ['invited', true]);
  const scripted = play([{ type: 'person_joined', personId: 'wei' }, { type: 'presence', personId: 'wei', online: true }, { type: 'presence', personId: 'wei', online: false }], invited);
  assert.deepEqual([scripted.people[0]?.presence, scripted.people[0]?.simulated], ['online', true]);
});

test('a person who is really here (not a simulated seat) goes away when they leave', () => {
  const s = play([{ type: 'person_invited', person: person('you', 'online') }, { type: 'presence', personId: 'you', online: false }]);
  assert.deepEqual([s.people[0]?.presence, s.people[0]?.simulated], ['away', undefined]);
  const back = play([{ type: 'presence', personId: 'you', online: true }], s);
  assert.equal(back.people[0]?.presence, 'online');
});

test('presence for a person who does not exist yet changes nothing', () => {
  const s = play([{ type: 'presence', personId: 'ghost', online: true }]);
  assert.deepEqual(s.people, []);
});

test('re-planning a task keeps its owner, agent and start time and updates its branch', () => {
  const s = play([
    { type: 'task_planned', task: { id: 't', title: 'T', status: 'unassigned', branch: 'test-50' } },
    { type: 'task_taken', taskId: 't', personId: 'wei', agentId: 'grok-4' },
    { type: 'task_planned', task: { id: 't', title: 'T', status: 'in_progress', branch: 'test-50-r2' } },
  ]);
  const t = s.tasks[0];
  assert.deepEqual([s.tasks.length, t?.branch, t?.ownerId, t?.agentId, t?.startedAt], [1, 'test-50-r2', 'wei', 'grok-4', at]);
});

test('a new room starts empty, named, and in replay mode', () => {
  const s = initialState('check');
  assert.deepEqual([s.room, s.mode, s.blocked, s.checked], ['check', 'replay', 0, 0]);
});

test('a handoff appends and moves the task to the receiver', () => {
  const handoff = { taskId: 'a', fromPersonId: 'wei', toPersonId: 'ana', reason: 'Day ends', at };
  const s = play([...planned, { type: 'handoff', handoff }]);
  assert.deepEqual(s.handoffs, [handoff]);
  assert.equal(s.tasks[0]?.ownerId, 'ana');
});

test('quarantining an email marks it and counts a block', () => {
  const s = play([
    { type: 'email_received', email },
    { type: 'email_quarantined', emailId: 'e1', reason: 'Sender flagged by incident I1', ruleId: 'R1', incidentId: 'I1' },
  ]);
  assert.deepEqual(s.inbox[0]?.quarantined, { reason: 'Sender flagged by incident I1', ruleId: 'R1', incidentId: 'I1' });
  assert.equal(s.blocked, 1);
});

test('an incident is appended once and shows on its task timeline', () => {
  const incident = { id: 'I1', sender: 's', attachment: 'z', workflowStep: 'w', host: 'h', ruleId: 'R1', taskId: 'a', at };
  const s = play([...planned, { type: 'incident', incident }, { type: 'incident', incident }]);
  assert.deepEqual(s.incidents, [incident]);
  assert.ok(s.timeline['a']?.some((e) => e.type === 'incident'));
});

test('attention ranks a hold over a question over an accept over a connect over a take over a merge', () => {
  const base = play([
    ...joined,
    { type: 'task_planned', task: task('a') },
    { type: 'task_planned', task: task('b') },
    { type: 'job_created', job },
    { type: 'brief', brief },
    { type: 'ready_to_merge', taskIds: ['a'], pr: '#1' },
  ]);
  assert.equal(base.attention?.kind, 'accept');
  const withQuestion = play([{ type: 'question', question }], base);
  assert.equal(withQuestion.attention?.kind, 'question');
  const withHold = play([{ type: 'held', hold }], withQuestion);
  assert.equal(withHold.attention?.kind, 'hold');
  const cleared = play([{ type: 'decided', holdId: 'h1', decision: 'keep', by: 'you' }, { type: 'answer', taskId: 'a', questionId: 'q1', answer: 'Forward', by: 'dev2' }], withHold);
  assert.equal(cleared.attention?.kind, 'accept');
  const accepted = play([{ type: 'job_accepted', jobId: 'j1', by: 'you' }], cleared);
  assert.deepEqual(accepted.attention, { kind: 'connect', personId: 'ana' });
  const plugged = play([{ type: 'agent_connected', connection: connection('ana') }], accepted);
  assert.equal(plugged.attention?.kind, 'take');
  const taken = play([{ type: 'task_taken', taskId: 'free', personId: 'ana', agentId: 'c' }], plugged);
  assert.deepEqual(taken.attention, { kind: 'merge', pr: '#1' });
});

const seat = (id: string, simulated?: boolean) => ({ ...person(id), ...(simulated === undefined ? {} : { simulated }) });

test('a joined person who is really here and has no agent connected is asked to connect, and a connection clears it', () => {
  const s = play([{ type: 'person_invited', person: seat('ana') }, { type: 'person_joined', personId: 'ana', device: 'desktop' }]);
  assert.deepEqual(s.attention, { kind: 'connect', personId: 'ana' });
  const done = play([{ type: 'agent_connected', connection: connection('ana') }], s);
  assert.equal(done.attention, undefined);
});

test('nobody is asked to connect while invited or simulated, and a connection of someone else does not count', () => {
  const invited = play([{ type: 'person_invited', person: seat('ana') }]);
  assert.equal(invited.attention, undefined);
  const scripted = play([{ type: 'person_invited', person: seat('wei', true) }, { type: 'person_joined', personId: 'wei' }]);
  assert.equal(scripted.attention, undefined);
  const other = play([{ type: 'agent_connected', connection: connection('you') }, { type: 'person_joined', personId: 'ana' }], invited);
  assert.deepEqual(other.attention, { kind: 'connect', personId: 'ana' });
});

test('a real browser taking a simulated seat after the person joined asks that person to connect', () => {
  const s = play([{ type: 'person_invited', person: seat('ana', true) }, { type: 'person_joined', personId: 'ana' }, { type: 'presence', personId: 'ana', online: true }]);
  assert.deepEqual(s.attention, { kind: 'connect', personId: 'ana' });
  const left = play([{ type: 'presence', personId: 'ana', online: false }], s);
  assert.equal(left.attention, undefined);
});

test('joining records the device the person joined from', () => {
  const s = play([{ type: 'person_invited', person: person('wei') }, { type: 'person_joined', personId: 'wei', device: 'phone' }]);
  assert.equal(s.people[0]?.device, 'phone');
  const again = play([{ type: 'person_joined', personId: 'wei' }], s);
  assert.equal(again.people[0]?.device, 'phone', 'a join without a device keeps the known one');
});

test('a connection is added once per id, and its status is set on that connection only', () => {
  const s = play([
    { type: 'agent_connected', connection: connection('ana') },
    { type: 'agent_connected', connection: connection('wei', { device: 'phone' }) },
    { type: 'agent_connected', connection: connection('ana', { client: 'opencode', live: true }) },
    { type: 'agent_status', connectionId: 'conn-ana', text: 'Reading the brief' },
    { type: 'agent_status', connectionId: 'nobody', text: 'ignored' },
  ]);
  assert.deepEqual(s.connections.map((c) => [c.id, c.client, c.live, c.status]), [
    ['conn-ana', 'opencode', true, 'Reading the brief'],
    ['conn-wei', 'claude-code', false, undefined],
  ]);
});

test('a source is added once per id and its count and status update in place', () => {
  const gmail: Source = { id: 'gmail', label: 'Gmail', detail: 'shared inbox', status: 'syncing', count: 0, live: false };
  const s = play([
    { type: 'source', source: gmail },
    { type: 'source', source: { ...gmail, id: 'docker', label: 'Docker' } },
    { type: 'source', source: { ...gmail, status: 'connected', count: 2 } },
  ]);
  assert.deepEqual(s.sources.map((x) => [x.id, x.status, x.count]), [['gmail', 'connected', 2], ['docker', 'syncing', 0]]);
});

const commit = (n: number): Commit => ({ sha: n.toString(16).padStart(7, '0'), taskId: 'a', branch: 'b', message: `Change ${n}`, files: 1, by: 'you', at });

test('commits append in order and only the last 200 are kept', () => {
  const s = play([...Array(205).keys()].map((n) => ({ type: 'commit', commit: commit(n) }) as const));
  assert.equal(s.commits.length, 200);
  assert.deepEqual([s.commits[0]?.message, s.commits.at(-1)?.message], ['Change 5', 'Change 204']);
});

const guard = (n: number, decision: Guarded['decision']): Guarded => ({
  id: `g${n}`,
  personId: 'you',
  tool: 'Bash',
  summary: `call ${n}`,
  decision,
  reason: 'because',
  live: true,
  at,
});

test('a guarded call counts as checked, counts as blocked only when blocked, and only the last 50 are kept', () => {
  const s = play([
    { type: 'guarded', guarded: guard(1, 'allow') },
    { type: 'guarded', guarded: guard(2, 'block') },
    { type: 'guarded', guarded: guard(3, 'ask') },
  ]);
  assert.deepEqual([s.checked, s.blocked, s.guarded.length], [3, 1, 3]);
  const many = play([...Array(60).keys()].map((n) => ({ type: 'guarded', guarded: guard(n, 'allow') }) as const));
  assert.deepEqual([many.checked, many.guarded.length, many.guarded[0]?.id], [60, 50, 'g10']);
});

test('an event about a task that does not exist adds nothing to any timeline and does not steal focus', () => {
  const s = play([...planned, { type: 'question', question: { ...question, taskId: 'live' } }]);
  assert.equal('live' in s.timeline, false);
  assert.equal(s.focus, 'b');
  assert.equal(s.attention?.kind, 'question');
});
