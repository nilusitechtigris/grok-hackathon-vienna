// The scripted room, hosted in the browser. Same rules as app/server.ts for a replay room:
// one scenario per room, presence by ?as=, and the human points checked against what the room waits for.
import { initialState, reduce } from './engine/reduce.js';
import { startScenario } from './engine/mock.js';

const ID = /^[a-z0-9-]{1,32}$/;
const PICKABLE = ['grok-build', 'claude-code', 'opencode'];
const MAX_ROOMS = 20;
// The room a visitor lands in plays the scripted run through on its own when it opens, to the state the video shows:
// 20 times faster, with the prompts answered the way the film answers them. After Restart it runs at normal speed and
// waits for the visitor. A prompt for a teammate nobody is viewing as (Ana's task and her answer) still gets the film's
// answer, so one visitor can finish the run.
const LANDING = 'demo';
const TEAMMATE_MS = 1500;

class BadRequest extends Error {}

class Room {
  constructor(id, speed, landing = false) {
    this.id = id;
    this.speed = speed;
    this.landing = landing;
    this.played = landing;
    this.answered = new Set();
    this.touched = Date.now();
    this.clients = new Set();
    this.connections = new Map();
    this.state = initialState(id, 'replay');
    this.scenario = this.play();
  }

  play() {
    return startScenario((e) => this.emit(e), this.played ? 20 : this.speed, {}, () => this.state);
  }

  broadcast(event) {
    const data = JSON.stringify({ state: this.state, event });
    for (const c of this.clients) c.port.postMessage({ t: 'frame', sid: c.sid, data });
  }

  emit(e) {
    this.touched = Date.now();
    this.state = reduce(this.state, e);
    this.broadcast(e);
    if (e.type === 'guarded') this.scenario.counted();
    if (this.played && e.type === 'merged') this.endedAt = e.at; // the played run's clock stops at the merge
    if (e.type === 'agent_connected' && e.connection.live) {
      this.scenario.respond('connect', e.connection.client, e.connection.personId, e.connection.device);
    }
    if (e.type === 'person_invited' && (this.connections.get(e.person.id) ?? 0) > 0) {
      this.emit({ type: 'presence', personId: e.person.id, online: true, at: e.at });
    }
    // one timer per prompt, so a teammate's prompt stays on screen for the whole pause
    const asking = JSON.stringify(this.state.attention ?? null);
    if (this.landing && asking !== this.asking) {
      this.asking = asking;
      setTimeout(() => this.answer(), this.played ? 0 : TEAMMATE_MS);
    }
  }

  // Same answers as the film's autopilot (app/public/director.js): accept, first free task, first option, quarantine, merge.
  answer() {
    const s = this.state;
    const a = s.attention;
    if (!a) return;
    const byPage = (personId) => this.played || (this.connections.get(personId) ?? 0) === 0;
    const once = (key, path, body) => {
      if (this.answered.has(key)) return;
      this.answered.add(key);
      try {
        act(this, path, body);
      } catch (err) {
        console.error('room host', err);
      }
    };
    if (a.kind === 'take' && byPage(a.personId)) once(`take:${a.personId}`, 'take', { personId: a.personId, taskId: a.taskIds[0] });
    else if (a.kind === 'question' && s.question && byPage(s.question.askedOf)) once(`question:${s.question.id}`, 'answer', { questionId: s.question.id, answer: s.question.options[0] });
    else if (!this.played) return;
    else if (a.kind === 'accept') once(`accept:${a.jobId}`, 'accept', { jobId: a.jobId });
    else if (a.kind === 'hold' && s.hold) once(`hold:${s.hold.id}`, 'decide', { holdId: s.hold.id, decision: 'quarantine' });
    else if (a.kind === 'merge') once('merge', 'merge', {});
  }

  reset() {
    this.scenario.stop();
    this.played = false;
    this.endedAt = undefined;
    this.asking = undefined;
    this.answered.clear();
    this.state = initialState(this.id, 'replay');
    this.broadcast(null);
    this.scenario = this.play();
  }

  connect(client) {
    this.touched = Date.now();
    this.clients.add(client);
    client.port.postMessage({ t: 'frame', sid: client.sid, data: JSON.stringify({ state: this.state, event: null }) });
    const id = client.personId;
    if (!id) return;
    const count = (this.connections.get(id) ?? 0) + 1;
    this.connections.set(id, count);
    if (count === 1) this.emit({ type: 'presence', personId: id, online: true, at: this.endedAt ?? this.scenario.now() });
  }

  disconnect(client) {
    if (!this.clients.delete(client)) return;
    const id = client.personId;
    if (!id) return;
    const count = (this.connections.get(id) ?? 1) - 1;
    if (count > 0) return void this.connections.set(id, count);
    this.connections.delete(id);
    this.emit({ type: 'presence', personId: id, online: false, at: this.endedAt ?? this.scenario.now() });
  }
}

function actor(room, body, fallback) {
  if (body.by === undefined) {
    if (fallback === null) throw new BadRequest('"by" is required: say who is answering');
    return fallback;
  }
  if (typeof body.by !== 'string' || !room.state.people.some((p) => p.id === body.by)) throw new BadRequest('unknown person in "by"');
  return body.by;
}

function act(room, path, body) {
  const { state, scenario } = room;
  if (path === 'reset') {
    room.reset();
  } else if (path === 'accept') {
    if (state.attention?.kind !== 'accept' || body.jobId !== state.attention.jobId) throw new BadRequest('no job waiting for accept');
    scenario.respond('accept', 'accept', actor(room, body, 'you'));
  } else if (path === 'connect') {
    const a = state.attention;
    if (a?.kind !== 'connect' || body.personId !== a.personId) throw new BadRequest('no agent waiting to connect for this person');
    if (typeof body.client !== 'string' || !PICKABLE.includes(body.client)) throw new BadRequest('bad client');
    if (body.device !== undefined && body.device !== 'desktop' && body.device !== 'phone') throw new BadRequest('bad device');
    actor(room, body, a.personId);
    scenario.respond('connect', body.client, a.personId, body.device);
  } else if (path === 'take') {
    const a = state.attention;
    if (a?.kind !== 'take' || body.personId !== a.personId || typeof body.taskId !== 'string' || !a.taskIds.includes(body.taskId))
      throw new BadRequest('no such free task for this person');
    scenario.respond('take', body.taskId, a.personId);
  } else if (path === 'answer') {
    const q = state.question;
    if (!q || body.questionId !== q.id || typeof body.answer !== 'string' || !q.options.includes(body.answer))
      throw new BadRequest('no such open question or option');
    scenario.respond('question', body.answer, actor(room, body, q.askedOf));
  } else if (path === 'decide') {
    if (!state.hold || body.holdId !== state.hold.id || (body.decision !== 'quarantine' && body.decision !== 'keep'))
      throw new BadRequest('no such open hold or decision');
    scenario.respond('hold', body.decision, actor(room, body, 'you'));
  } else if (path === 'merge') {
    if (!state.merge) throw new BadRequest('nothing to merge');
    scenario.respond('merge', 'merge', actor(room, body, 'you'));
  } else {
    throw new BadRequest('unknown route');
  }
}

export function createHost({ speed = 1 } = {}) {
  const rooms = new Map();

  const openRoom = (id) => {
    const existing = rooms.get(id);
    if (existing) return existing;
    if (rooms.size >= MAX_ROOMS) {
      const idle = [...rooms.values()].filter((r) => r.clients.size === 0).sort((a, b) => a.touched - b.touched)[0];
      if (!idle) throw new BadRequest('too many rooms in use');
      idle.scenario.stop();
      rooms.delete(idle.id);
    }
    // The short cut (/stage.html?cut=short) names its rooms short-N: their run plays 20 times faster, as SPEED=20 does on the server.
    const room = new Room(id, id.startsWith('short-') ? 20 : speed, id === LANDING);
    rooms.set(id, room);
    return room;
  };

  const idOf = (value) => {
    if (value == null) return null;
    if (!ID.test(value)) throw new BadRequest('bad id');
    return value;
  };

  function attach(port) {
    const streams = new Map();
    const close = (sid) => {
      const s = streams.get(sid);
      if (!s) return;
      streams.delete(sid);
      s.room.disconnect(s);
      // the landing room starts over for the next visit, so a Restarted run does not replace the played one
      if (s.room.landing && s.room.clients.size === 0 && rooms.get(s.room.id) === s.room) {
        s.room.scenario.stop();
        rooms.delete(s.room.id);
      }
    };
    const closeAll = () => {
      for (const sid of [...streams.keys()]) close(sid);
    };
    port.onmessage = (ev) => {
      const m = ev.data;
      try {
        if (m.t === 'open') {
          close(m.sid);
          const room = openRoom(idOf(m.room) ?? 'demo');
          const client = { port, sid: m.sid, personId: idOf(m.as), room };
          streams.set(m.sid, client);
          room.connect(client);
        } else if (m.t === 'close') {
          close(m.sid);
        } else if (m.t === 'bye') {
          closeAll();
        } else if (m.t === 'post') {
          const room = rooms.get(idOf(m.room) ?? 'demo');
          if (!room) throw new BadRequest('unknown room: connect to /stream first');
          const body = m.body;
          if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new BadRequest('body must be a JSON object');
          act(room, m.path, body);
          room.touched = Date.now();
          port.postMessage({ t: 'res', id: m.id, status: 200, body: { ok: true } });
        }
      } catch (err) {
        if (m.t !== 'post') return void console.error('room host', err);
        const known = err instanceof BadRequest;
        if (!known) console.error('room host', err);
        port.postMessage({ t: 'res', id: m.id, status: known ? 400 : 500, body: { error: known ? err.message : 'internal error' } });
      }
    };
    return closeAll;
  }

  return { attach, rooms };
}
