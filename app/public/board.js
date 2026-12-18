import { AS, MIRROR, ROOM, THEME, VENDOR, bindActions, connChip, connect, esc, h, keyed, publish, setHtml, setText } from './common.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let S;
let E;
let clock = '';
let selected;
let lastAttention = '';
let finding;
let view = params.get('view') === 'memory' ? 'memory' : 'board';

const person = (id) => S.people.find((p) => p.id === id);
const agent = (id) => S.agents.find((a) => a.id === id);
const task = (id) => S.tasks.find((t) => t.id === id);
const nodeLabel = (id) => S.graph.nodes.find((n) => n.id === id)?.label ?? id;
const first = (n) => (n ?? '').split(' ')[0];
const name = (id) => person(id)?.name ?? id;
const agentName = (a) => (a ? `${a.label}${VENDOR[a.kind] ? ` (${VENDOR[a.kind]})` : ''}` : '');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const pmPerson = () => S.people.find((p) => p.role === 'product_manager');
const who = (id) => (id === AS ? 'you' : person(id)?.name === 'You' ? 'the product manager' : first(name(id)));
const ico = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const sha7 = (c) => c.sha.slice(0, 7);
const when = (iso) => Date.parse(iso) || 0;
const fmt = (iso, tz) => (iso ? new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)) : '--:--');

function arm(btn, id) {
  if (btn.dataset.id === id) return;
  btn.dataset.id = id;
  btn.disabled = false;
}

function latestAt() {
  const all = [];
  for (const list of Object.values(S.timeline)) if (list.length) all.push(list.at(-1).at);
  for (const n of S.graph.nodes) all.push(n.at);
  for (const e of S.inbox) all.push(e.receivedAt);
  for (const p of S.people) if (p.joinedAt) all.push(p.joinedAt);
  for (const c of S.commits) all.push(c.at);
  if (S.brief) all.push(S.brief.at);
  return all.sort().at(-1) ?? '';
}

/* Graph module: loaded on its own so the board still works if it is mid-rewrite. */
let G = null;
let compact = null;
let full = null;
let replaying = false;
const guard = (fn) => {
  try {
    return fn();
  } catch (err) {
    console.warn('graph', err);
  }
};

function tagGraphs() {
  const active = view === 'memory' ? 'full' : 'compact';
  for (const [kind, host] of [['compact', $('graph-compact')], ['full', $('graph-full')]]) {
    const root = host.querySelector(':scope > .gx');
    if (!root) continue;
    const on = kind === active;
    root.dataset.dir = on ? 'graph' : `graph:${kind}`;
    const counter = root.querySelector('.gx-counter');
    if (counter) counter.dataset.dir = on ? 'graph-counter' : `graph-counter:${kind}`;
  }
}

function mountFull() {
  const handle = guard(() => G.mountGraph($('graph-full'), { mode: 'full' }));
  if (!handle) return;
  full = {
    ...handle,
    replay: (ms, opts) => {
      replaying = true;
      $('memory-view').classList.toggle('replaying', !opts?.only);
      return Promise.resolve(guard(() => handle.replay(ms, opts))).finally(() => {
        replaying = false;
        $('memory-view').classList.remove('replaying');
        guard(() => handle.update(S));
      });
    },
  };
  window.onceGraph = full;
  if (S) guard(() => handle.update(S));
}

function ensureGraphs() {
  if (!G?.mountGraph) return;
  if (!compact) compact = guard(() => G.mountGraph($('graph-compact'), { mode: 'compact' })) ?? null;
  if (view === 'memory' && !full) mountFull();
  tagGraphs();
  if (S) paintGraphs();
}

function paintGraphs() {
  if (compact && view === 'board') guard(() => compact.update(S));
  if (full && view === 'memory' && !replaying) guard(() => full.update(S));
}

import('./graph.js').then((m) => ((G = m), ensureGraphs())).catch((err) => console.warn('graph module unavailable', err));

let pulseKey = '';
let pulseTimer;
function pulseGraphs(ids) {
  for (const g of [compact, full]) if (g) guard(() => g.pulse(ids, 'protected'));
}
function setPulse(ids) {
  const key = ids.join('|');
  if (key === pulseKey) return;
  pulseKey = key;
  clearInterval(pulseTimer);
  if (!ids.length) return;
  pulseGraphs(ids);
  pulseTimer = setInterval(() => pulseGraphs(ids), 2600);
}

function setView(next) {
  if (next !== 'board' && next !== 'memory') return;
  view = next;
  $('board-view').hidden = view !== 'board';
  $('memory-view').hidden = view !== 'memory';
  for (const b of document.querySelectorAll('button[data-dir^="nav:"]')) b.setAttribute('aria-pressed', String(b.dataset.value === view));
  document.body.dataset.view = view;
  if (view === 'memory' && G?.mountGraph && !full) mountFull();
  tagGraphs();
  paintGraphs();
  if (S) exposeTargets();
}
window.onceView = setView;
$('nav-team').href = `/team.html?room=${encodeURIComponent(ROOM)}&as=${encodeURIComponent(AS ?? 'you')}`;

/* Top bar */
function paintTop() {
  clock = E?.at && E.at > clock ? E.at : E ? clock : latestAt();
  if (!clock) clock = latestAt();
  const mail = S.inbox.find((e) => e.id === S.job?.emailId) ?? S.inbox[0];
  setText($('pname'), S.job?.client ?? 'Once');
  setText($('psub'), mail ? `Started from a client email at ${fmt(mail.receivedAt, 'Europe/Vienna')}` : 'Waiting for a client email');
  const order = ['Vienna', 'São Paulo', 'Singapore'];
  const cities = [...new Set(S.people.map((p) => p.city))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  keyed(
    $('world'),
    cities,
    (c) => c,
    () => h('<span class="cell"><span class="city"></span><span class="t mono"></span><span class="dots"></span></span>'),
    (el, city) => {
      const people = S.people.filter((p) => p.city === city);
      setText(el.querySelector('.city'), city);
      setText(el.querySelector('.t'), fmt(clock, people[0].tz));
      keyed(
        el.querySelector('.dots'),
        people,
        (p) => p.id,
        () => h('<span class="d"></span>'),
        (d, p) => {
          d.className = `d ${p.presence === 'online' ? 'online' : ''}${p.simulated ? ' sim' : ''}`;
          d.title = `${p.name}, ${p.city}, ${p.presence}${p.simulated ? ', simulated' : ''}`;
        },
      );
    },
  );
  const mode = $('mode');
  mode.hidden = S.mode !== 'replay';
  setText(mode, 'Scripted run · same event stream a real agent uses');
}

/* Hero: whatever needs the viewer */
const waitingOn = (a) => ({ accept: pmPerson()?.id, hold: pmPerson()?.id, merge: pmPerson()?.id, connect: a.personId, take: a.personId, question: a.personId })[a.kind];

function pulseSet() {
  const ids = new Set();
  if (!S.brief || S.job?.status !== 'briefed') return ids;
  for (const f of S.brief.findings) if (!finding || finding === f.id) f.sourceIds.forEach((i) => ids.add(i));
  return ids;
}

function paintJob(show, kind, mine) {
  const job = S.job;
  $('jobcard').hidden = !(show && job);
  if (!job || !show) return;
  const accepted = job.status === 'accepted';
  setText($('job-title'), job.title);
  const state = accepted ? `accepted by ${who(job.acceptedBy)}` : job.status === 'briefed' ? 'brief ready' : 'new job from the inbox';
  setText($('job-sub'), `${job.client} · ${state}`);
  const a = kind === 'accept' ? S.attention : null;
  $('accept').hidden = !(a && mine);
  if (a) arm($('accept'), a.jobId);
  $('accept-wait').hidden = !(a && !mine);
  setText($('accept-wait'), `Waiting for ${who(pmPerson()?.id)}`);
  $('brief').hidden = !S.brief;
  keyed(
    $('findings'),
    S.brief?.findings ?? [],
    (f) => f.id,
    (f) => h(`<li><button type="button" class="finding" data-dir="finding:${esc(f.id)}"></button></li>`),
    (li, f) => {
      const b = li.firstElementChild;
      b.setAttribute('aria-pressed', String(finding === f.id));
      const chips = f.sourceIds
        .map((id) => {
          const n = S.graph.nodes.find((x) => x.id === id);
          return `<span class="chip chip-protected">${esc(nodeLabel(id))}${n?.seeded ? ' <em>seeded</em>' : ''}</span>`;
        })
        .join('');
      setHtml(b, `<span class="ftext">${esc(f.text)}</span><span class="srcs">${chips}</span>`);
    },
  );
}

function paintCatchup(a) {
  setText($('cu-name'), first(name(a.personId)));
  const cu = S.catchUps[a.personId];
  keyed(
    $('cu-doing'),
    cu?.doing ?? [],
    (d) => `${d.taskId}:${d.personId}`,
    () => h('<li></li>'),
    (li, d) => {
      const p = person(d.personId);
      setHtml(li, `<span class="av">${esc(p?.initials ?? '?')}</span><span class="who"><span>${esc(task(d.taskId)?.title ?? d.taskId)}</span><span class="sub">${esc(first(p?.name))}, ${esc(p?.city ?? '')} · ${esc(agentName(agent(d.agentId)))}</span></span>`);
    },
  );
  keyed(
    $('cu-free'),
    a.taskIds,
    (id) => id,
    (id) => h(`<li><span class="who"><span></span></span><button type="button" class="btn btn-primary" data-dir="take:${esc(id)}" data-act="take" data-id="${esc(id)}">Take it</button></li>`),
    (li, id) => setText(li.querySelector('.who > span'), task(id)?.title ?? id),
  );
  keyed(
    $('cu-dec'),
    cu?.decisions ?? [],
    (d) => d,
    () => h('<li class="chip chip-protected"></li>'),
    (li, d) => setText(li, d),
  );
}

function paintQuestion(mine) {
  const q = S.question;
  const t = task(q.taskId);
  setText($('q-who'), mine ? 'Your call' : `Needs input from ${who(q.askedOf)}`);
  setText($('q-text'), q.text);
  setText($('q-sub'), `${agentName(agent(t?.agentId)) || 'An agent'} on ${t?.title ?? q.taskId}`);
  $('q-options').hidden = !mine;
  keyed(
    $('q-options'),
    q.options,
    (o) => `${q.id}:${o}`,
    () => h('<button type="button" class="btn"></button>'),
    (b, o) => {
      const i = q.options.indexOf(o);
      b.dataset.dir = `answer:${i}`;
      b.dataset.act = 'answer';
      b.dataset.id = q.id;
      b.dataset.value = o;
      b.classList.toggle('btn-primary', i === 0);
      setText(b, o);
    },
  );
}

function paintHold(mine) {
  const hold = S.hold;
  const ag = agent(hold.agentId);
  const t = task(hold.taskId);
  setText($('hold-sub'), `${ag?.label ?? 'An agent'} is held${t ? ` on “${t.title}”` : ''}. The other agents keep working.`);
  setText($('hold-action'), hold.action);
  const rule = hold.ruleId ? ` <span class="chip chip-protected">${esc(nodeLabel(hold.ruleId))}</span>` : '';
  setHtml($('hold-reason'), `${esc(hold.reason)}${rule}`);
  const ev = hold.evidence;
  $('evidence').hidden = !ev;
  $('hold-cols').classList.toggle('solo', !ev);
  if (ev) {
    setText($('ev-head'), `Evidence · email #${String(ev.emailId).replace(/^\D+/, '') || ev.emailId}`);
    setText($('ev-from'), ev.from);
    setText($('ev-subject'), ev.subject);
    setText($('ev-visible'), ev.visible);
    setText($('ev-hidden'), ev.hidden);
  }
  $('hold-actions').hidden = !mine;
  $('hold-wait').hidden = mine;
  setText($('hold-wait'), `Waiting for ${who(pmPerson()?.id)} to decide`);
  arm($('quarantine'), hold.id);
  arm($('keep'), hold.id);
  setText($('quarantine'), `Quarantine ${ag?.label ?? 'agent'}`);
}

function branchList(ul, ids) {
  keyed(
    ul,
    ids,
    (id) => id,
    () => h('<li><span class="mono"></span><span class="sub"></span></li>'),
    (li, id) => {
      const t = task(id);
      setText(li.querySelector('.mono'), t?.branch ?? id);
      setText(li.querySelector('.sub'), t?.title ?? '');
    },
  );
}

function paintMerge(mine) {
  const m = S.merge;
  const n = m.taskIds.length;
  setText($('merge-title'), `Merge ${n} branches`);
  setText($('merge-sub'), `All ${n} tasks report ready (scripted).`);
  branchList($('merge-list'), m.taskIds);
  $('merge-ship').parentElement.hidden = !mine;
  setText($('merge-ship'), `Merge ${n} branches`);
  arm($('merge-ship'), m.pr);
  $('merge-wait').hidden = mine;
  setText($('merge-wait'), `Waiting for ${who(pmPerson()?.id)}`);
}

function paintLive() {
  const done = S.tasks.filter((t) => t.status === 'merged').map((t) => t.id);
  setText($('live-sub'), `All ${done.length} branches show as merged (scripted). Nothing was deployed.`);
  branchList($('live-list'), done);
}

function calmText(note) {
  if (note) return note;
  if (!S.job) return 'Waiting for the client’s email.';
  if (S.job.status === 'new') return 'Antibody is reading the team’s memory for a brief.';
  if (S.tasks.length === 0) return 'The job is accepted. Antibody is planning the tasks.';
  const running = S.tasks.filter((t) => t.status === 'in_progress').length;
  return running ? `${running} of ${S.tasks.length} tasks running. Nobody has to decide anything.` : 'Agents are working on their own.';
}

function paintNow(show) {
  const live = S.tasks.filter((t) => ['in_progress', 'needs_input', 'held'].includes(t.status)).slice(0, 4);
  $('now').hidden = !(show && live.length);
  keyed(
    $('now'),
    live,
    (t) => t.id,
    () => h('<li><span class="av"></span><span class="what"><b></b><span class="sub"></span></span><span class="prog"><span class="bar"><b></b></span><span class="num"></span></span></li>'),
    (li, t) => {
      const last = (S.timeline[t.id] ?? []).findLast((e) => e.type === 'progress');
      const p = t.progress;
      setText(li.querySelector('.av'), person(t.ownerId)?.initials ?? '');
      setText(li.querySelector('.what b'), t.title);
      setText(li.querySelector('.what .sub'), `${agentName(agent(t.agentId)) || 'No agent yet'}${last ? ` · ${last.text}` : ''}`);
      const bar = li.querySelector('.bar');
      bar.className = `bar ${t.status === 'held' ? 'held' : ''}`;
      bar.firstElementChild.style.width = `${p ? Math.round((100 * p.done) / p.total) : 0}%`;
      setText(li.querySelector('.num'), p ? `${p.done}/${p.total}` : '');
    },
  );
}

function paintBanners() {
  const parts = [];
  if (!S.hold && S.blocked > 0 && !S.merge && !S.merged) parts.push('<div class="banner infected"><strong>Antibody blocked a call.</strong> The other agents kept working.</div>');
  if (S.overlap) parts.push(`<div class="banner protected"><strong>Antibody:</strong> ${esc(S.overlap)}</div>`);
  setHtml($('banners'), parts.join(''));
}

function paintInbox() {
  const mails = [...S.inbox].reverse().slice(0, 2);
  setText($('inbox-label'), `Inbox · ${S.inbox.length}`);
  const scripted = !S.sources.find((s) => s.id === 'gmail')?.live;
  keyed(
    $('inbox'),
    mails,
    (e) => e.id,
    (e) => h(`<li class="email" data-dir="email:${esc(e.id)}"><span class="from"></span><span class="subj"></span><span class="chips"></span></li>`),
    (li, e) => {
      li.className = `email${e.quarantined ? ' quarantined' : ''}${li.classList.contains('enter') ? ' enter' : ''}`;
      setText(li.querySelector('.from'), e.from.name);
      setText(li.querySelector('.subj'), e.subject);
      const att = e.attachments[0] ? `<span class="chip tiny mono">${esc(e.attachments[0])}</span>` : '';
      const state = e.quarantined ? `<span class="chip chip-infected tiny">Quarantined: ${esc(e.quarantined.reason)}</span>` : scripted ? '<span class="chip tiny">scripted email</span>' : '';
      setHtml(li.querySelector('.chips'), `${att}${state}`);
    },
  );
}

function paintHero() {
  const a = S.attention;
  const waiting = a ? waitingOn(a) : undefined;
  const mine = Boolean(a && !MIRROR && waiting === AS);
  let kind = a ? a.kind : S.merged ? 'live' : 'calm';
  if ((kind === 'take' || kind === 'connect') && !mine) kind = 'calm';
  const note = a && kind === 'calm' ? `${cap(who(a.personId))} is ${a.kind === 'take' ? 'catching up and choosing a task' : 'connecting a coding agent'}.` : null;

  const chip = $('hero-chip');
  const running = S.tasks.filter((t) => t.status === 'in_progress').length;
  if (kind === 'live') {
    setText($('hero-title'), 'Shipped');
    chip.className = 'chip chip-live';
    setText(chip, 'Live');
  } else if (a && kind !== 'calm' && mine) {
    setText($('hero-title'), 'Needs you now');
    chip.className = 'chip chip-ink';
    setText(chip, '1 decision');
  } else if (a && kind !== 'calm') {
    setText($('hero-title'), MIRROR ? 'Happening now' : `Waiting on ${who(waiting)}`);
    chip.className = 'chip';
    setText(chip, MIRROR ? '' : 'Not for you');
  } else {
    setText($('hero-title'), 'Nothing needs you');
    chip.className = 'chip';
    setText(chip, running ? `${running} running` : '');
  }
  chip.hidden = !chip.textContent;

  $('hero').classList.toggle('accepted', S.job?.status === 'accepted');
  paintBanners();
  paintJob(kind === 'accept' || kind === 'calm', kind, mine);
  $('calm-line').hidden = kind !== 'calm';
  if (kind === 'calm') setText($('calm-line'), calmText(note));
  paintNow(kind === 'calm');

  $('p-connect').hidden = kind !== 'connect';
  if (kind === 'connect') {
    const p = new URLSearchParams({ room: ROOM, as: AS });
    if (THEME) p.set('theme', THEME);
    $('cn-link').href = `/join?${p}`;
    setText($('cn-text'), 'Pick the coding agent you work with, run one command, and Once connects to it over MCP.');
  }
  $('p-take').hidden = kind !== 'take';
  if (kind === 'take') paintCatchup(a);
  $('p-question').hidden = kind !== 'question';
  if (kind === 'question') paintQuestion(mine);
  $('p-hold').hidden = kind !== 'hold';
  if (kind === 'hold') paintHold(mine);
  $('p-merge').hidden = kind !== 'merge';
  if (kind === 'merge') paintMerge(mine);
  $('p-live').hidden = kind !== 'live';
  if (kind === 'live') paintLive();

  $('inbox-band').hidden = ['hold', 'question', 'take', 'connect'].includes(kind);
  paintInbox();
  const scripted = S.mode === 'replay';
  setText($('n-checked'), String(S.checked));
  setText($('n-blocked'), String(S.blocked));
  setText($('l-checked'), scripted ? 'scripted calls' : 'checked');
  setText($('l-blocked'), scripted ? 'stopped' : 'blocked');
  setText($('ab-sub'), scripted ? 'scripted run' : 'on guard');
  setText($('n-rules'), String(S.rules.length));
  setText($('n-lessons'), String(S.lessons.length));
  const ids = [...pulseSet()];
  setPulse(ids);
}

/* People and agents */
const ROLE = { product_manager: 'Product manager', developer: 'Developer', client: 'Client' };

function paintPeople() {
  const live = S.connections.filter((c) => c.live).length;
  const chip = $('people-chip');
  chip.hidden = S.connections.length === 0;
  setText(chip, `${S.connections.length} connected over MCP${live ? ` · ${live} live` : ' (scripted)'}`);
  keyed(
    $('people'),
    S.people,
    (p) => p.id,
    (p) => h(`<li class="person" data-dir="person:${esc(p.id)}"><span class="av"></span><div class="who"><b></b><span class="sub"></span></div><div class="agent" data-dir="agent-badge:${esc(p.id)}"></div></li>`),
    (li, p) => {
      const c = S.connections.find((x) => x.personId === p.id);
      const av = li.querySelector('.av');
      av.className = `av${p.id === AS ? ' you' : ''}${p.simulated ? ' sim' : ''}${p.presence === 'invited' ? ' invited' : ''}`;
      setText(av, p.initials);
      const tag = p.simulated ? '<span class="chip">simulated</span>' : p.simulated === false ? '<span class="chip">second browser view</span>' : '';
      setHtml(li.querySelector('b'), `<span class="nm">${esc(p.name)}</span>${tag}`);
      const device = p.device ?? c?.device ?? (p.via === 'email' ? 'email' : undefined);
      const dev = device ? `${ico(device === 'phone' ? 'phone' : device === 'email' ? 'mail' : 'monitor')}${esc(device)}` : '';
      setHtml(li.querySelector('.who .sub'), `${esc(ROLE[p.role] ?? p.role)} · ${esc(p.city)}${dev ? ` · ${dev}` : ''}`);
      const line = c
        ? `<span class="row">${c.live ? '<span class="dot dot-on" title="live MCP client"></span>' : ''}${esc(c.label)}<span class="sub">over MCP${c.live ? '' : ', scripted'}</span></span>`
        : `<span class="row none">${p.role === 'client' ? 'by email' : p.presence === 'invited' ? 'not joined yet' : 'no agent connected'}</span>`;
      setHtml(li.querySelector('.agent'), `${line}${c?.live ? '<span class="chip chip-protected">live</span>' : ''}`);
    },
  );
}

/* Tasks */
const STATUS = {
  unassigned: ['', 'Free'],
  up_next: ['', 'Up next'],
  in_progress: ['chip-accent', 'Running'],
  held: ['chip-infected', 'Held by Antibody'],
  quarantined: ['chip-infected', 'Quarantined'],
  ready_to_merge: ['chip-ready', 'Ready'],
  merged: ['chip-live', 'Merged'],
};

function statusOf(t) {
  if (t.status === 'needs_input') return ['chip-ink', `Needs ${first(cap(who(S.question?.taskId === t.id ? S.question.askedOf : t.ownerId)))}`];
  return STATUS[t.status] ?? ['', t.status];
}

function paintTasks() {
  $('tasks-empty').hidden = S.tasks.length > 0;
  $('tasks').hidden = S.tasks.length === 0;
  const sim = S.agents.filter((a) => a.simulated).length;
  setText($('tasks-sub'), S.tasks.length ? `${S.tasks.length} tasks · scripted agents ${sim} of ${S.agents.length}` : '');
  keyed(
    $('tasks'),
    S.tasks,
    (t) => t.id,
    (t) =>
      h(
        `<li><button type="button" class="task" data-dir="task:${esc(t.id)}" data-task="${esc(t.id)}"><span class="t1"><span class="tt"></span><span class="r"><span class="sha-slot"></span><span class="chip st"></span></span></span><span class="t2"><span class="meta"></span><span class="prog"><span class="bar"><b></b></span><span class="num"></span></span></span></button></li>`,
      ),
    (li, t) => {
      const btn = li.firstElementChild;
      const owner = person(t.ownerId);
      const ag = agent(t.agentId);
      const [cls, label] = statusOf(t);
      const p = t.progress;
      btn.classList.toggle('on', t.id === selected);
      setText(btn.querySelector('.tt'), t.title);
      const st = btn.querySelector('.st');
      st.className = `chip st ${cls}`;
      setHtml(st, `${t.status === 'in_progress' ? '<span class="pulse-dot"></span>' : ''}${esc(label)}`);
      const sb = ag?.sandbox;
      const box = sb ? ` · <span class="${sb.state === 'quarantined' ? 'box-q' : ''}" title="${esc(sb.container)}">${ico('box')} ${esc(sb.state)}</span>` : '';
      setHtml(
        btn.querySelector('.meta'),
        `${owner ? esc(owner.name) : 'Nobody yet'}${ag ? ` · ${esc(agentName(ag))}` : ''}${t.playbook ? ` · <span class="mono">${esc(t.playbook)}</span>` : ''}${t.branch ? ` · <span class="mono">${esc(t.branch)}</span>` : ''}${box}`,
      );
      const bar = btn.querySelector('.bar');
      bar.className = `bar ${t.status === 'held' || t.status === 'quarantined' ? 'held' : t.status === 'merged' ? 'merged' : ''}`;
      bar.firstElementChild.style.width = `${p ? Math.round((100 * p.done) / p.total) : 0}%`;
      btn.querySelector('.prog').hidden = !p;
      setText(btn.querySelector('.num'), p ? `${p.done}/${p.total}` : '');
      const last = S.commits.filter((c) => c.taskId === t.id).at(-1);
      keyed(
        btn.querySelector('.sha-slot'),
        last ? [last] : [],
        (c) => c.sha,
        (c) => h(`<span class="chip sha" data-dir="commit:${esc(c.sha)}"></span>`),
        (el, c) => {
          setText(el, sha7(c));
          el.title = `${c.message} · ${c.files} files · ${c.branch}`;
        },
      );
    },
  );
}

/* Live activity */
const TL = {
  progress: (e) => ({ icon: 'check', html: esc(e.text) }),
  tool_call: (e) => ({ icon: 'shield', html: `<span class="mono">${esc(e.tool)}</span> ${esc(e.summary)}` }),
  question: (e) => ({ icon: 'chat', html: `Asked ${esc(who(e.question.askedOf))}: ${esc(e.question.text)}` }),
  answer: (e) => ({ icon: 'check', html: `${esc(cap(who(e.by)))} answered <strong>${esc(e.answer)}</strong>` }),
  task_taken: (e) => ({ icon: 'user', html: `${esc(cap(who(e.personId)))} took ${esc(task(e.taskId)?.title ?? e.taskId)}` }),
  handoff: (e) => ({ icon: 'user', html: `Handed to ${esc(who(e.handoff.toPersonId))}: ${esc(e.handoff.reason)}` }),
  overlap: (e) => ({ icon: 'shield', tone: 'good', html: esc(e.text) }),
  held: (e) => ({ icon: 'alert', tone: 'bad', html: `Antibody blocked <span class="mono">${esc(e.hold.action)}</span>` }),
  decided: (e) => ({ icon: 'flag', html: `${e.decision === 'quarantine' ? 'Quarantined' : 'Kept running'} by ${esc(who(e.by))}` }),
  quarantined: () => ({ icon: 'alert', tone: 'bad', html: 'Agent quarantined, its work discarded' }),
  ready_to_merge: () => ({ icon: 'check', tone: 'good', html: 'Branches ready to merge' }),
  merged: () => ({ icon: 'check', tone: 'good', html: 'Merged' }),
};

function feedItems() {
  const items = new Map();
  const add = (id, at, f, extra = {}) => items.has(id) || items.set(id, { id, at, ...f, ...extra });
  for (const [taskId, list] of Object.entries(S.timeline))
    for (const e of list) {
      const f = TL[e.type]?.(e);
      if (!f) continue;
      add(`${e.type}|${e.at}|${e.taskId ?? ''}|${e.text ?? e.tool ?? e.answer ?? ''}`, e.at, f, { taskId: e.taskId ?? taskId, br: task(e.taskId ?? taskId)?.branch });
    }
  for (const c of S.commits) add(`commit|${c.sha}`, c.at, { icon: 'branch', html: `<span class="mono">${esc(sha7(c))}</span> ${esc(c.message)}` }, { taskId: c.taskId, br: c.branch });
  for (const g of S.guarded) {
    const f = g.decision === 'block' ? { icon: 'alert', tone: 'bad', html: `Antibody blocked <span class="mono">${esc(g.tool)}</span> ${esc(g.summary)}` }
      : g.decision === 'ask' ? { icon: 'chat', html: `Antibody asked about <span class="mono">${esc(g.tool)}</span> ${esc(g.summary)}` }
      : { icon: 'shield', tone: 'good', html: `Antibody allowed <span class="mono">${esc(g.tool)}</span> ${esc(g.summary)}` };
    add(`guarded|${g.id}`, g.at, f, { br: first(name(g.personId)) });
  }
  for (const m of S.inbox) add(`email|${m.id}`, m.receivedAt, { icon: 'mail', tone: m.quarantined ? 'bad' : '', html: `${m.quarantined ? 'Quarantined email from' : 'Email from'} ${esc(m.from.name)}` });
  return [...items.values()].sort((a, b) => when(b.at) - when(a.at)).slice(0, 5);
}

function paintFeed() {
  const items = feedItems();
  $('feed-empty').hidden = items.length > 0;
  $('feed').hidden = items.length === 0;
  keyed(
    $('feed'),
    items,
    (i) => i.id,
    () => h('<li></li>'),
    (li, i) => {
      li.className = `${i.tone ?? ''}${i.taskId && i.taskId === selected ? ' sel' : ''}${li.classList.contains('enter') ? ' enter' : ''}`;
      setHtml(li, `<span class="ic">${ico(i.icon)}</span><span class="tm">${fmt(i.at, 'Europe/Vienna')}</span><span class="tx">${i.html}</span><span class="br">${esc(i.br ?? '')}</span>`);
    },
  );
}

/* Sources */
const SRC = { gmail: ['mail', 'email'], github: ['branch', 'branch'], docker: ['box', 'sandbox'], mcp: ['plug', 'agent'] };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : word.endsWith('x') || word.endsWith('ch') ? 'es' : 's'}`;

function paintSources() {
  $('sources-empty').hidden = S.sources.length > 0;
  $('sources').hidden = S.sources.length === 0;
  keyed(
    $('sources'),
    S.sources,
    (s) => s.id,
    (s) => h(`<li class="src" data-dir="source:${esc(s.id)}"></li>`),
    (li, s) => {
      const [icon, unit] = SRC[s.id] ?? ['plug', 'item'];
      const status = s.live ? s.status : 'scripted';
      const detail = !s.live && s.id === 'docker' ? 'scripted sandboxes' : s.detail;
      setHtml(
        li,
        `<span class="ic">${ico(icon)}</span><span class="n"><b>${esc(s.label)}</b><span class="sub" title="${esc(detail)}">${esc(detail)}</span></span><span class="val">${s.live ? '<span class="chip chip-protected tiny">live</span>' : '<span class="chip tiny">scripted</span>'}${esc(plural(s.count, unit))}<span class="dot ${s.live && s.status === 'connected' ? 'dot-on' : ''}"></span><span class="sr">${esc(status)}</span></span>`,
      );
    },
  );
}

/* Memory view */
function paintMemory() {
  setText($('mem-chip'), `${S.lessons.length} lessons · ${S.rules.length} rules`);
  keyed(
    $('rules'),
    S.rules,
    (r) => r.id,
    (r) => h(`<section class="glass rule" data-dir="rule:${esc(r.id)}"></section>`),
    (el, r) => {
      const vendors = [...new Set(r.sentTo.map(agent).filter(Boolean).map((a) => VENDOR[a.kind]).filter(Boolean))].join(' and ');
      setHtml(el, `<header><span class="chip chip-protected mono">${esc(r.id)}</span><strong>${S.mode === 'replay' ? 'Rule recorded (scripted; not enforced by code)' : 'New rule'}</strong></header><p>${esc(r.text)}</p><span class="sub">${S.mode === 'replay' ? 'Shown as sent to' : 'Sent to'} ${r.sentTo.length} agents${vendors ? `: ${esc(vendors)}` : ''}</span>`);
    },
  );
  const inc = S.incidents.at(-1);
  $('memory-view').classList.toggle('has-side', Boolean(inc) || S.rules.length > 0);
  $('incident').hidden = !inc;
  if (inc)
    setHtml(
      $('inc-list'),
      [['Sender', inc.sender], ['Attachment', inc.attachment], ['Step', inc.workflowStep], ['Host', inc.host], ['Rule', inc.ruleId]]
        .map(([k, v]) => `<div><dt>${k}</dt><dd class="${k === 'Step' ? '' : 'mono'}">${esc(v)}</dd></div>`)
        .join(''),
    );
}

const DIRS = ['inbox-band', 'jobcard', 'brief', 'accept', 'p-take', 'p-question', 'p-hold', 'evidence', 'quarantine', 'keep', 'p-merge', 'merge-ship', 'p-live', 'cn-link', 'incident', 'memory-view'].map((id) => {
  const el = $(id);
  return [el, el.dataset.dir];
});

// A click target exists only while it is on screen, so a director waiting for it waits for the real moment.
function exposeTargets() {
  for (const [el, dir] of DIRS) {
    if (el.hidden || el.closest('[hidden]')) el.removeAttribute('data-dir');
    else if (el.dataset.dir !== dir) el.dataset.dir = dir;
  }
}

function pickFocus() {
  const a = S.attention;
  const key = a ? JSON.stringify(a) : '';
  const cur = task(selected);
  const done = cur && ['merged', 'ready_to_merge', 'quarantined'].includes(cur.status) && S.focus !== selected;
  if (key !== lastAttention || !selected || done) {
    if (key !== lastAttention || !selected) selected = S.focus ?? selected;
    else if (done) selected = S.focus;
    if (a?.taskId) selected = a.taskId;
    if (a?.kind === 'take') selected = a.taskIds[0];
    lastAttention = key;
  }
}

function paint({ state, event }) {
  S = state;
  E = event;
  if (!event) clock = '';
  pickFocus();
  paintTop();
  paintHero();
  paintPeople();
  paintTasks();
  paintFeed();
  paintSources();
  paintMemory();
  paintGraphs();
  exposeTargets();
  publish(S, E);
}

const status = connChip();
bindActions();
document.addEventListener('click', (e) => {
  const act = e.target.closest('[data-act="view"], [data-act="replay"]');
  if (act) {
    if (act.dataset.act === 'view') setView(act.dataset.value);
    else {
      if (view !== 'memory') setView('memory');
      full?.replay(9000);
    }
    return;
  }
  const f = e.target.closest('.finding');
  if (f && S) {
    const id = f.dataset.dir.split(':')[1];
    finding = finding === id ? undefined : id;
    paint({ state: S, event: E });
    return;
  }
  const row = e.target.closest('[data-task]');
  if (row && S && !MIRROR) {
    selected = row.dataset.task;
    paint({ state: S, event: E });
  }
});
setView(view);
connect(paint, status);
