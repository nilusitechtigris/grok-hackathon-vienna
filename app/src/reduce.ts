import type { Attention, OnceEvent, RoomState, Task, TaskStatus } from './domain.ts';

export function initialState(room = 'demo', mode: RoomState['mode'] = 'replay'): RoomState {
  return {
    room,
    mode,
    inbox: [],
    people: [],
    agents: [],
    tasks: [],
    timeline: {},
    catchUps: {},
    handoffs: [],
    rules: [],
    lessons: [],
    incidents: [],
    connections: [],
    sources: [],
    commits: [],
    guarded: [],
    graph: { nodes: [], edges: [] },
    checked: 0,
    blocked: 0,
  };
}

const MAX_COMMITS = 200;
const MAX_GUARDED = 50;

type Handlers = { [K in OnceEvent['type']]: (s: RoomState, e: Extract<OnceEvent, { type: K }>) => RoomState };

const put = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

const mergeBy = <T>(current: T[], added: T[], key: (item: T) => string): T[] => {
  const merged = new Map(current.map((item) => [key(item), item]));
  for (const item of added) merged.set(key(item), { ...merged.get(key(item)), ...item });
  return [...merged.values()];
};

const patchTask = (s: RoomState, id: string, patch: (t: Task) => Partial<Task>): RoomState => ({
  ...s,
  tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch(t) } : t)),
});

const setStatus = (s: RoomState, id: string, status: TaskStatus, at: string): RoomState =>
  patchTask(s, id, (t) => ({ status, startedAt: t.startedAt ?? (status === 'in_progress' ? at : undefined) }));

const handlers: Handlers = {
  email_received: (s, e) => ({ ...s, inbox: put(s.inbox, e.email) }),
  email_quarantined: (s, e) => {
    const email = s.inbox.find((m) => m.id === e.emailId);
    if (!email) return s;
    const quarantined = { reason: e.reason, ruleId: e.ruleId, incidentId: e.incidentId };
    return {
      ...s,
      inbox: s.inbox.map((m) => (m === email ? { ...m, quarantined } : m)),
      blocked: email.quarantined ? s.blocked : s.blocked + 1,
    };
  },
  job_created: (s, e) => ({ ...s, job: e.job }),
  brief: (s, e) => ({
    ...s,
    brief: e.brief,
    job: s.job?.id === e.brief.jobId ? { ...s.job, status: 'briefed' } : s.job,
  }),
  job_accepted: (s, e) => ({
    ...s,
    job: s.job?.id === e.jobId ? { ...s.job, status: 'accepted', acceptedBy: e.by } : s.job,
  }),
  person_invited: (s, e) => ({ ...s, people: put(s.people, e.person) }),
  person_joined: (s, e) => ({
    ...s,
    people: s.people.map((p) =>
      p.id === e.personId ? { ...p, presence: 'online', joinedAt: e.at, ...(e.device ? { device: e.device } : {}) } : p,
    ),
  }),
  agent_connected: (s, e) => ({ ...s, connections: put(s.connections, e.connection) }),
  agent_status: (s, e) => ({
    ...s,
    connections: s.connections.map((c) => (c.id === e.connectionId ? { ...c, status: e.text } : c)),
  }),
  source: (s, e) => ({ ...s, sources: put(s.sources, e.source) }),
  commit: (s, e) => ({ ...s, commits: [...s.commits, e.commit].slice(-MAX_COMMITS) }),
  guarded: (s, e) => ({
    ...s,
    guarded: [...s.guarded, e.guarded].slice(-MAX_GUARDED),
    checked: s.checked + 1,
    blocked: s.blocked + (e.guarded.decision === 'block' ? 1 : 0),
  }),
  presence: (s, e) => ({
    ...s,
    people: s.people.map((p) => {
      if (p.id !== e.personId) return p;
      if (e.online) return { ...p, presence: 'online', simulated: p.simulated ? false : p.simulated };
      return p.simulated === false
        ? { ...p, simulated: true, presence: p.joinedAt ? 'online' : 'invited' }
        : { ...p, presence: 'away' };
    }),
  }),
  catch_up: (s, e) => ({ ...s, catchUps: { ...s.catchUps, [e.catchUp.personId]: e.catchUp } }),
  task_taken: (s, e) =>
    setStatus(patchTask(s, e.taskId, () => ({ ownerId: e.personId, agentId: e.agentId })), e.taskId, 'in_progress', e.at),
  handoff: (s, e) => ({
    ...patchTask(s, e.handoff.taskId, () => ({ ownerId: e.handoff.toPersonId })),
    handoffs: [...s.handoffs, e.handoff],
  }),
  agent_started: (s, e) => ({ ...s, agents: put(s.agents, e.agent) }),
  task_planned: (s, e) => ({ ...s, tasks: mergeBy(s.tasks, [e.task], (t) => t.id) }),
  status: (s, e) => setStatus(s, e.taskId, e.status, e.at),
  progress: (s, { taskId, done, total }) =>
    done === undefined || total === undefined ? s : patchTask(s, taskId, () => ({ progress: { done, total } })),
  tool_call: (s) => s,
  question: (s, e) => setStatus({ ...s, question: e.question }, e.question.taskId, 'needs_input', e.at),
  answer: (s, e) => setStatus({ ...s, question: undefined }, e.taskId, 'in_progress', e.at),
  overlap: (s, e) => ({ ...s, overlap: e.text }),
  held: (s, e) =>
    setStatus({ ...s, hold: e.hold, blocked: s.hold?.id === e.hold.id ? s.blocked : s.blocked + 1 }, e.hold.taskId, 'held', e.at),
  decided: (s, e) => {
    const hold = s.hold?.id === e.holdId ? s.hold : undefined;
    if (!hold) return s;
    return setStatus({ ...s, hold: undefined }, hold.taskId, e.decision === 'quarantine' ? 'quarantined' : 'in_progress', e.at);
  },
  quarantined: (s, e) =>
    setStatus(
      {
        ...s,
        agents: s.agents.map((a) =>
          a.id === e.agentId && a.sandbox ? { ...a, sandbox: { ...a.sandbox, state: 'quarantined' } } : a,
        ),
      },
      e.taskId,
      'quarantined',
      e.at,
    ),
  rule: (s, e) => ({ ...s, rules: put(s.rules, e.rule) }),
  lesson: (s, e) => ({ ...s, lessons: [...s.lessons, e.lesson] }),
  incident: (s, e) => ({ ...s, incidents: put(s.incidents, e.incident) }),
  graph: (s, e) => ({
    ...s,
    graph: {
      nodes: mergeBy(s.graph.nodes, e.nodes, (n) => n.id),
      edges: mergeBy(s.graph.edges, e.edges, (g) => `${g.from}>${g.to}>${g.kind}`),
    },
  }),
  ready_to_merge: (s, e) =>
    e.taskIds.reduce((acc, id) => setStatus(acc, id, 'ready_to_merge', e.at), {
      ...s,
      merge: { pr: e.pr, taskIds: e.taskIds },
    } as RoomState),
  merged: (s, e) => {
    const ids = s.merge?.taskIds ?? [];
    return ids.reduce((acc, id) => setStatus(acc, id, 'merged', e.at), { ...s, merged: e.pr, merge: undefined } as RoomState);
  },
  checked: (s, e) => ({ ...s, checked: e.count }),
};

function taskIdsOf(s: RoomState, e: OnceEvent): string[] {
  switch (e.type) {
    case 'task_planned':
      return [e.task.id];
    case 'question':
      return [e.question.taskId];
    case 'held':
      return [e.hold.taskId];
    case 'decided':
      return s.hold?.id === e.holdId ? [s.hold.taskId] : [];
    case 'ready_to_merge':
      return e.taskIds;
    case 'merged':
      return s.merge?.taskIds ?? [];
    case 'handoff':
      return [e.handoff.taskId];
    case 'incident':
      return [e.incident.taskId];
    case 'task_taken':
    case 'status':
    case 'progress':
    case 'tool_call':
    case 'answer':
    case 'overlap':
    case 'quarantined':
      return [e.taskId];
    default:
      return [];
  }
}

function withTimeline(prev: RoomState, next: RoomState, e: OnceEvent): RoomState {
  const ids = taskIdsOf(prev, e).filter((id) => next.tasks.some((t) => t.id === id));
  if (ids.length === 0) return next;
  const timeline = { ...next.timeline };
  for (const id of ids) {
    const events = timeline[id] ?? [];
    const last = events.at(-1);
    timeline[id] = e.type === 'progress' && last?.type === 'progress' ? [...events.slice(0, -1), e] : [...events, e];
  }
  return { ...next, timeline };
}

function pendingTake(s: RoomState): Extract<Attention, { kind: 'take' }> | undefined {
  for (const [personId, catchUp] of Object.entries(s.catchUps)) {
    if (!s.people.some((p) => p.id === personId && p.presence !== 'invited')) continue;
    const taskIds = catchUp.free.filter((id) => s.tasks.some((t) => t.id === id && !t.ownerId));
    if (taskIds.length > 0) return { kind: 'take', personId, taskIds };
  }
  return undefined;
}

function pendingConnect(s: RoomState): Extract<Attention, { kind: 'connect' }> | undefined {
  const person = s.people.find((p) => p.joinedAt && !p.simulated && !s.connections.some((c) => c.personId === p.id));
  return person && { kind: 'connect', personId: person.id };
}

function withDerived(s: RoomState): RoomState {
  const take = pendingTake(s);
  const attention: Attention | undefined = s.hold
    ? { kind: 'hold', holdId: s.hold.id, taskId: s.hold.taskId }
    : s.question
      ? { kind: 'question', questionId: s.question.id, taskId: s.question.taskId, personId: s.question.askedOf }
      : s.job?.status === 'briefed'
        ? { kind: 'accept', jobId: s.job.id }
        : (pendingConnect(s) ?? take ?? (s.merge ? { kind: 'merge', pr: s.merge.pr } : undefined));
  const active = [...s.tasks].reverse().find((t) => t.status === 'in_progress');
  const known = (id?: string) => (s.tasks.some((t) => t.id === id) ? id : undefined);
  const focus =
    known(s.hold?.taskId) ??
    known(s.question?.taskId) ??
    take?.taskIds[0] ??
    s.merge?.taskIds[0] ??
    active?.id ??
    s.focus ??
    s.tasks.at(-1)?.id;
  return { ...s, focus, attention };
}

export function reduce(state: RoomState, e: OnceEvent): RoomState {
  const handler = handlers[e.type] as (s: RoomState, e: OnceEvent) => RoomState;
  return withDerived(withTimeline(state, handler(state, e), e));
}
