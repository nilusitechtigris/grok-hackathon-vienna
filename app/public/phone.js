import { FILM, MIRROR, ROOM, bindActions, connChip, connect, esc, publish, setHtml } from './common.js';

const q = new URLSearchParams(location.search);
const ME = q.get('as') || 'you';
const THEME = ['ocean', 'aurora', 'graphite'].includes(q.get('theme')) ? q.get('theme') : null;
if (THEME) document.documentElement.dataset.theme = THEME;

const $ = (id) => document.getElementById(id);
let armed = false;
let ctx = null;
let lastHold = '';

function tone() {
  navigator.vibrate?.(200);
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.value = 660;
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + 0.45);
}

function arm() {
  if (armed || MIRROR) return;
  armed = true;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume?.();
  const chip = $('arm');
  chip.textContent = 'Alerts on';
  chip.setAttribute('aria-pressed', 'true');
  chip.classList.add('chip-protected');
  tone();
}

if (!MIRROR && !FILM) {
  $('arm').hidden = false;
  $('arm').addEventListener('click', arm);
  document.addEventListener('pointerdown', arm, { once: true });
}

const first = (n) => (n ?? '').split(' ')[0];

function card(S) {
  const needs = (html) => ({ html, calm: false });
  const calm = (html) => ({ html, calm: true });
  const me = S.people.find((p) => p.id === ME);
  const pm = me?.role === 'product_manager' || (!me && ME === 'you');
  const task = (id) => S.tasks.find((t) => t.id === id);
  const a = S.attention;

  if (S.hold && pm) {
    const agent = S.agents.find((x) => x.id === S.hold.agentId)?.label ?? 'the agent';
    const flag = S.hold.evidence ? ' and flag the sender' : '';
    return needs(`<section class="pcard alert" data-dir="phone-card" aria-label="Needs you now">
      <div class="row"><span class="chip chip-infected">Needs you</span><span class="chip chip-protected"><span class="mark mark-anti" aria-hidden="true"></span>Antibody</span></div>
      <h1>Antibody blocked a call.</h1>
      <p class="q">Quarantine ${esc(agent)}${flag}?</p>
      <p class="why">${esc(S.hold.reason)}</p>
      <p class="code"><span class="p">$ </span>${esc(S.hold.action)}</p>
      <div class="btns">
        <button type="button" class="btn btn-primary" data-dir="quarantine" data-act="decide" data-id="${esc(S.hold.id)}" data-value="quarantine">Quarantine ${esc(agent)}</button>
        <button type="button" class="btn" data-dir="keep" data-act="decide" data-id="${esc(S.hold.id)}" data-value="keep">Keep running</button>
      </div></section>`);
  }
  if (a?.kind === 'accept' && pm && S.job) {
    const n = S.brief?.findings.length;
    return needs(`<section class="pcard" data-dir="phone-card" aria-label="Needs you now">
      <div class="row"><span class="chip chip-accent">Needs you</span></div>
      <h1>${esc(S.job.title)}</h1>
      <p class="why">${esc(S.job.client)}. ${n ? `The brief lists <span class="mono">${n}</span> ${n === 1 ? 'finding' : 'findings'} from seeded history.` : 'The brief is ready.'}</p>
      <div class="btns"><button type="button" class="btn btn-primary" data-dir="accept" data-act="accept" data-id="${esc(S.job.id)}">Accept the job</button></div></section>`);
  }
  if (a?.kind === 'connect' && a.personId === ME) {
    const p = new URLSearchParams({ room: ROOM, as: ME, device: 'phone' });
    if (FILM) p.set('film', '1');
    if (THEME) p.set('theme', THEME);
    return needs(`<section class="pcard" data-dir="phone-card" aria-label="Needs you now">
      <div class="row"><span class="chip chip-accent">Needs you</span></div>
      <h1>Connect your agent</h1><p class="why">Pick the coding agent you use. It joins this room over MCP.</p>
      <div class="btns"><a class="btn btn-primary" href="/join?${esc(p)}">Connect your agent</a></div></section>`);
  }
  if (a?.kind === 'question' && a.personId === ME && S.question) {
    const qn = S.question;
    return needs(`<section class="pcard" data-dir="phone-card" aria-label="Needs you now">
      <div class="row"><span class="chip chip-accent">Needs you</span><span class="sub">${esc(task(qn.taskId)?.title ?? '')}</span></div>
      <h1>${esc(qn.text)}</h1>
      <div class="btns">${qn.options.map((o, i) => `<button type="button" class="btn ${i === 0 ? 'btn-primary' : ''}" data-dir="answer:${i}" data-act="answer" data-id="${esc(qn.id)}" data-value="${esc(o)}">${esc(o)}</button>`).join('')}</div></section>`);
  }
  if (a?.kind === 'take' && a.personId === ME) {
    return needs(`<section class="pcard" data-dir="phone-card" aria-label="Needs you now">
      <div class="row"><span class="chip chip-accent">Needs you</span></div>
      <h1>Free for you</h1><p class="why">Take one and your agent starts on it.</p>
      <div class="btns">${a.taskIds.map((id, i) => `<button type="button" class="btn ${i === 0 ? 'btn-primary' : ''}" data-dir="take:${esc(id)}" data-act="take" data-id="${esc(id)}">Take: ${esc(task(id)?.title ?? id)}</button>`).join('')}</div></section>`);
  }
  if (a?.kind === 'merge' && pm && S.merge) {
    const n = S.merge.taskIds.length;
    return needs(`<section class="pcard" data-dir="phone-card" aria-label="Needs you now">
      <div class="row"><span class="chip chip-accent">Needs you</span></div>
      <h1>${n} ${n === 1 ? 'branch is' : 'branches are'} ready</h1><p class="why">Scripted run: tasks report green.</p>
      <div class="btns"><button type="button" class="btn btn-primary" data-dir="merge-ship" data-act="merge">Merge ${n} ${n === 1 ? 'branch' : 'branches'}</button></div></section>`);
  }
  if (S.merged)
    return calm(`<section class="pcard live" data-dir="phone-card" aria-label="Status"><div class="row"><span class="chip chip-live">Merged</span></div>
      <h1>Every branch shows as merged.</h1><p class="why">Scripted: nothing was deployed.</p></section>`);
  return calm(`<section class="pcard" data-dir="phone-card" aria-label="Status"><h1>Nothing needs you.</h1><p class="why">Agents are working.</p></section>`);
}

function feed(S) {
  const label = (id) => S.agents.find((x) => x.id === id)?.label;
  const items = [
    ...S.commits.map((c) => ({ at: c.at, cls: '', text: c.message, meta: `commit ${c.sha.slice(0, 7)} on ${c.branch}` })),
    ...S.guarded.map((g) => ({
      at: g.at,
      cls: g.decision === 'block' ? 'block' : 'guard',
      text: g.decision === 'block' ? `Antibody blocked ${g.tool}` : `Antibody checked ${g.tool}`,
      meta: g.summary,
    })),
    ...Object.entries(S.timeline).flatMap(([taskId, events]) => {
      const e = events.findLast((x) => x.type === 'progress');
      const t = S.tasks.find((x) => x.id === taskId);
      return e ? [{ at: e.at, cls: '', text: e.text, meta: label(t?.agentId) ?? '' }] : [];
    }),
  ];
  return items.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 3);
}

function work(S, calm) {
  const active = S.tasks.filter((t) => t.status === 'in_progress' || t.status === 'needs_input').slice(0, 3);
  const rows = active
    .map((t) => {
      const p = t.progress;
      const pct = p?.total ? Math.round((p.done / p.total) * 100) : 0;
      const by = S.agents.find((a) => a.id === t.agentId)?.label;
      return `<li class="task"><div class="r"><span>${esc(t.title)}</span>${p ? `<span class="n">${p.done}/${p.total}</span>` : ''}</div>
        <div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>${by ? `<span class="by">${esc(by)}</span>` : ''}</li>`;
    })
    .join('');
  const items = (calm ? feed(S) : [])
    .map((i) => `<li><span class="dot ${i.cls}" aria-hidden="true"></span><span class="t">${esc(i.text)}${i.meta ? `<span class="m">${esc(i.meta)}</span>` : ''}</span></li>`)
    .join('');
  if (!rows && !items) return `<h2>Agents</h2><p class="empty">${S.tasks.length ? 'No agent is working right now.' : 'No agent has started yet.'}</p>`;
  return `<h2>${rows ? 'Still working' : 'Latest'}</h2>${rows ? `<ul class="tasks">${rows}</ul>` : ''}${items ? `<ul class="feed">${items}</ul>` : ''}`;
}

function paint({ state, event }) {
  const view = card(state);
  setHtml($('phone'), view.html);
  setHtml($('work'), work(state, view.calm));
  const me = state.people.find((p) => p.id === ME);
  $('who').textContent = [first(me?.name), me?.city].filter(Boolean).join(' · ');
  $('proj').textContent = state.job?.client ?? 'Once';
  $('counts').textContent = state.mode === 'replay' ? `${state.checked} scripted calls · ${state.blocked} stopped` : `${state.checked} checked · ${state.blocked} blocked`;
  const mode = $('mode');
  mode.hidden = state.mode !== 'replay';
  mode.textContent = 'Scripted run · same event stream a real agent uses';

  const pm = me?.role === 'product_manager' || (!me && ME === 'you');
  if (state.hold && pm && state.hold.id !== lastHold) {
    lastHold = state.hold.id;
    if (event) {
      tone();
      const el = $('phone').firstElementChild;
      el.classList.add('buzz');
      el.addEventListener('animationend', () => el.classList.remove('buzz'), { once: true });
    }
  }
  if (!state.hold) lastHold = '';
  publish(state, event);
}

bindActions();
connect(paint, connChip());
