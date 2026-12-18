import { FILM, MIRROR, ROOM, api, connChip, connect, esc, publish, setHtml } from './common.js';

const q = new URLSearchParams(location.search);
const ME = q.get('as') || 'you';
const THEME = ['ocean', 'aurora', 'graphite'].includes(q.get('theme')) ? q.get('theme') : null;
const DEVICE = q.get('device') === 'phone' || (q.get('device') !== 'desktop' && innerWidth < 600) ? 'phone' : 'desktop';
if (THEME) document.documentElement.dataset.theme = THEME;
document.documentElement.classList.add(`device-${DEVICE}`);

const DEFAULT_URL = 'http://127.0.0.1:4317';
const $ = (id) => document.getElementById(id);

const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="3"/><path d="M15 9V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/>'),
  term: svg('<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M7.5 10l3 2.5-3 2.5M13 15h3.5"/>'),
  phone: svg('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>'),
  laptop: svg('<rect x="5" y="5" width="14" height="10" rx="2"/><path d="M3 19h18"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
};

const AGENTS = [
  { id: 'grok-build', name: 'Grok Build', note: DEVICE === 'phone' ? 'cloud agent' : '' },
  { id: 'claude-code', name: 'Claude Code', note: '' },
  { id: 'opencode', name: 'OpenCode', note: '' },
];
const agentName = (id) => AGENTS.find((a) => a.id === id)?.name ?? 'your agent';

function command(client) {
  const url = location.origin === DEFAULT_URL ? '' : ` --url ${location.origin}`;
  const args = `--room ${ROOM} --as ${ME}${url}`;
  if (client === 'grok-build') return { text: `grok mcp add once -- node app/mcp.ts ${args}`, prompt: true };
  if (client === 'claude-code') return { text: `claude mcp add once -- node app/mcp.ts ${args}`, prompt: true };
  const argv = ['node', 'app/mcp.ts', '--room', ROOM, '--as', ME, ...(url ? ['--url', location.origin] : [])];
  return { text: `{\n  "mcp": {\n    "once": {\n      "type": "local",\n      "command": ${JSON.stringify(argv).replaceAll('","', '", "')}\n    }\n  }\n}`, prompt: false };
}

const boardUrl = () => {
  const p = new URLSearchParams({ room: ROOM, as: ME });
  if (FILM) p.set('film', '1');
  if (THEME) p.set('theme', THEME);
  return `/?${p}`;
};

let last = null;
let step = 1;
let choice = null;
let sent = false;
let failed = false;
let focusHead = false;

const stepOf = (conn, person) => (conn ? 3 : MIRROR ? (person?.joinedAt ? 2 : 1) : step);

function topBar(person, s, n) {
  const simulated = person ? person.simulated === true : MIRROR;
  const tag = simulated
    ? '<span class="chip">Simulated teammate</span>'
    : person && person.role === 'developer'
      ? '<span class="chip">Second browser view</span>'
      : '';
  const dev = `<span class="chip">${DEVICE === 'phone' ? ICON.phone + 'Phone' : ICON.laptop + 'Laptop'}</span>`;
  const dots = [1, 2, 3].map((i) => `<li${i === n ? ' aria-current="step"' : i < n ? ' data-s="done"' : ''}></li>`).join('');
  return `<header class="top"><span class="brand"><span class="mark" aria-hidden="true"></span>Once</span>${tag}${dev}<span class="spacer"></span><ol class="steps" aria-label="Step ${n} of 3">${dots}</ol></header>`;
}

function invited(s, person) {
  const pm = s.people.find((p) => p.role === 'product_manager');
  const project = s.job?.client ?? ROOM;
  const name = person?.name ?? ME;
  const role = person?.role === 'product_manager' ? 'Product manager' : person?.role === 'client' ? 'Client' : 'Developer';
  const by = pm ? `the product manager${pm.city ? ` in ${esc(pm.city)}` : ''}` : 'the product manager';
  return `<div class="intro"><h1 tabindex="-1">Join ${esc(project)}</h1>
    <p class="lede">You were invited by <b>${by}</b>. Your own coding agent joins the room as a teammate and can ask Antibody to check its calls.</p></div>
    <div class="who"><span class="av" aria-hidden="true">${esc(person?.initials ?? name.slice(0, 2).toUpperCase())}</span><div><b>${esc(name)}</b><span>${role}${person?.city ? ` · ${esc(person.city)}` : ''}</span></div></div>
    <div class="actions"><button type="button" class="btn btn-primary big" data-dir="join-continue" data-go="2">Continue as ${esc(name)}${ICON.arrow}</button></div>
    <p class="fine">This is a demo link: it only names who you are. There is no sign-in.</p>`;
}

function choose(client) {
  const buttons = AGENTS.map((a) => {
    const label = a.note ? `${a.name} · ${a.note}` : a.name;
    return `<button type="button" class="choice" data-dir="agent:${esc(a.id)}" data-agent="${esc(a.id)}" aria-pressed="${client === a.id}">${ICON.term}<span class="lbl">${esc(label)}</span><span class="tick">${ICON.check}</span></button>`;
  }).join('');
  const lede = MIRROR
    ? 'The agent this teammate already uses joins the room.'
    : 'Pick the coding agent you already use. It joins this room as a teammate.';
  return `<div class="intro"><h1 tabindex="-1">Bring your own agent</h1><p class="lede">${lede}</p></div>
    <div class="choices" role="group" aria-label="Agent">${buttons}</div>`;
}

function connectStep(client, conn) {
  const name = agentName(client);
  const cmd = command(client);
  const shown = esc(cmd.text).replace(/^/, cmd.prompt ? '<span class="p">$ </span>' : '');
  const note = cmd.prompt
    ? 'Run it once in the repo root, then start your agent.'
    : 'Add it to opencode.json in the repo root. The format comes from OpenCode’s docs and was not run here.';
  let status;
  if (conn) {
    const tools = conn.tools.map((t) => `<span class="chip">${esc(t)}</span>`).join('');
    const mark = conn.live ? '<span class="chip chip-protected"><span class="dot dot-on"></span>Live</span>' : '<span class="chip">Scripted</span>';
    status = `<div class="status ok" data-dir="mcp-connected" role="status"><span class="ic">${ICON.check}</span><div class="body">
      <div class="head"><b>Connected over MCP</b>${mark}</div>
      <p class="sub">${esc(conn.label)} on ${conn.device === 'phone' ? 'a phone' : 'a laptop'}${conn.status ? ` · ${esc(conn.status)}` : ''}</p>
      ${tools ? `<div class="tools">${tools}</div>` : ''}</div></div>`;
  } else {
    status = `<div class="status" data-dir="mcp-waiting" role="status"><span class="pulse"><i></i></span><div class="body"><b>Waiting for ${esc(name)} to connect</b>
      <p class="sub">This page updates the moment the agent joins.</p>${failed ? '<p class="err">Once did not accept that choice. Pick the agent again.</p>' : ''}</div></div>`;
  }
  const actions = MIRROR
    ? ''
    : `<div class="actions"><a class="btn btn-primary big" data-dir="open-board" href="${esc(boardUrl())}">Open the board${ICON.arrow}</a>${
        conn ? '' : '<button type="button" class="btn big ghost" data-go="2">Pick a different agent</button>'
      }</div>`;
  return `<div class="intro"><h1 tabindex="-1">Connect Once to ${esc(name)}</h1></div>
    <div class="step"><div class="cmd" data-dir="mcp-command"><pre id="cmdtext">${shown}</pre>${
      MIRROR ? '' : `<button type="button" class="btn" data-dir="mcp-copy" data-copy>${ICON.copy}<span>Copy</span></button>`
    }</div><p class="hint">${note}</p></div>${status}${actions}`;
}

function render() {
  const s = last;
  if (!s) return;
  const person = s.people.find((p) => p.id === ME);
  const conn = s.connections.find((c) => c.personId === ME);
  const n = stepOf(conn, person);
  const client = conn?.client ?? choice;
  const body = n === 1 ? invited(s, person) : n === 2 ? choose(client) : connectStep(client, conn);
  setHtml($('card'), topBar(person, s, n) + body);
  const mode = $('mode');
  mode.hidden = s.mode !== 'replay';
  mode.textContent = 'Scripted run · same event stream a real agent uses';
  if (focusHead) {
    focusHead = false;
    $('card').querySelector('h1')?.focus({ preventScroll: true });
  }
}

async function maybeConnect() {
  const a = last?.attention;
  if (MIRROR || !choice || sent || failed) return;
  if (a?.kind !== 'connect' || a.personId !== ME || last.connections.some((c) => c.personId === ME)) return;
  sent = true;
  try {
    const r = await api('/connect', { personId: ME, client: choice, device: DEVICE });
    if (!r.ok) throw new Error(String(r.status));
  } catch {
    sent = false;
    failed = true;
    render();
  }
}

function go(n) {
  step = n;
  focusHead = true;
  render();
}

function pick(client) {
  choice = client;
  sent = false;
  failed = false;
  go(3);
  maybeConnect();
}

async function copy(btn) {
  const text = command(choice ?? last?.connections.find((c) => c.personId === ME)?.client).text;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const range = document.createRange();
    range.selectNodeContents($('cmdtext'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    document.execCommand('copy');
  }
  const label = btn.querySelector('span');
  label.textContent = 'Copied';
  setTimeout(() => (label.textContent = 'Copy'), 1600);
}

document.addEventListener('click', (e) => {
  if (MIRROR) return;
  const t = e.target.closest('button, a');
  if (!t || t.disabled) return;
  if (t.dataset.agent) pick(t.dataset.agent);
  else if (t.dataset.go) go(Number(t.dataset.go));
  else if ('copy' in t.dataset) copy(t);
});

function paint({ state, event }) {
  last = state;
  maybeConnect();
  render();
  publish(state, event);
}

connect(paint, connChip());
