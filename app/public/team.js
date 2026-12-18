import { esc, setHtml, setText, keyed, h, MIRROR } from '/common.js';

const FILE = '/demo/workspace.json';
const AGENTS = { 'grok-build': 'Grok Build', 'claude-code': 'Claude Code', opencode: 'OpenCode' };
const MAKER = { 'grok-build': 'xAI', 'claude-code': 'Anthropic', opencode: 'open source' };
const AUTONOMY = { ask_first: 'Asks first', sandbox_auto: 'Auto in sandbox', full_auto: 'Full auto' };
const NETWORK = { allow_list: 'Allow-list only', none: 'No network' };
const ACTIONS = {
  role_changed: 'Role changed',
  access_granted: 'Access granted',
  access_removed: 'Access removed',
  member_invited: 'Invited',
  agent_connected: 'Agent connected',
  rule_added: 'Rule changed',
  member_suspended: 'Suspended',
};
const EDIT_ROLES = ['owner', 'pm'];

const SAMPLE = {
  fictional: true,
  note: 'Sample while the demo file loads',
  workspace: { id: 'pending', name: 'Loading', city: '', foundedAt: '' },
  roles: [
    { id: 'owner', label: 'Owner', description: 'Everything' },
    { id: 'pm', label: 'Project manager', description: 'Runs projects' },
    { id: 'developer', label: 'Developer', description: 'Builds' },
    { id: 'contractor', label: 'Contractor', description: 'Scoped builder' },
    { id: 'client', label: 'Client', description: 'Sees own project' },
    { id: 'viewer', label: 'Viewer', description: 'Read only' },
  ],
  capabilities: [
    { id: 'accept_jobs', label: 'Accept jobs' },
    { id: 'assign_tasks', label: 'Assign tasks' },
    { id: 'answer_agents', label: 'Answer agent questions' },
    { id: 'quarantine_agents', label: 'Quarantine agents' },
    { id: 'merge_main', label: 'Merge to main' },
    { id: 'read_client_data', label: 'Read client data' },
    { id: 'invite_people', label: 'Invite people' },
    { id: 'edit_rules', label: 'Edit rules' },
    { id: 'connect_agents', label: 'Connect agents' },
  ],
  rolePermissions: {
    owner: ['accept_jobs', 'assign_tasks', 'answer_agents', 'quarantine_agents', 'merge_main', 'read_client_data', 'invite_people', 'edit_rules', 'connect_agents'],
    pm: ['accept_jobs', 'assign_tasks', 'answer_agents', 'quarantine_agents', 'read_client_data', 'invite_people'],
    developer: ['answer_agents', 'read_client_data', 'connect_agents'],
    contractor: ['answer_agents'],
    client: [],
    viewer: [],
  },
  members: [
    { id: 'm1', name: 'Mara Lindqvist', initials: 'ML', role: 'owner', title: 'Founder', city: 'Vienna', tz: 'Europe/Vienna', device: 'desktop', clientIds: ['*'], agent: null, status: 'active', joinedAt: '2026-01-05', lastActiveAt: new Date().toISOString() },
    { id: 'm2', name: 'Ana Costa', initials: 'AC', role: 'developer', title: 'Developer', city: 'Lisbon', tz: 'Europe/Lisbon', device: 'desktop', clientIds: ['c1'], agent: { client: 'claude-code', label: 'Ana on Claude Code', autonomy: 'sandbox_auto', network: 'allow_list' }, status: 'active', joinedAt: '2026-02-01', lastActiveAt: new Date().toISOString() },
  ],
  clients: [
    { id: 'c1', name: 'Sample client', sector: 'Retail', city: 'Vienna', contact: { name: 'Contact', email: 'contact@client.example' }, inbox: 'jobs@agency.example', repo: 'agency/sample', risk: 'standard', dataRules: ['No customer data leaves the sandbox'], since: '2026-02-01', activity: [1, 2, 1, 3, 2, 4, 3, 2, 5, 3, 4, 6, 4, 5] },
  ],
  projects: [],
  history: [],
  audit: [],
};

let data = SAMPLE;
let source = 'sample';
let st = fresh(SAMPLE);
let viewerId = null;
let filterClient = null;
let selClient = null;
let invDone = false;

const $ = (id) => document.getElementById(id);
const key = () => `once.team.${data.workspace.id}`;

function fresh(d) {
  const s = structuredClone({ members: d.members, rolePermissions: d.rolePermissions, audit: d.audit ?? [] });
  s.rolePermissions.owner = d.capabilities.map((c) => c.id);
  return s;
}

function load(d) {
  data = d;
  source = 'file';
  st = fresh(d);
  try {
    const kept = JSON.parse(localStorage.getItem(key()) ?? 'null');
    if (kept?.members && kept.rolePermissions && kept.audit) st = { members: kept.members, rolePermissions: { ...kept.rolePermissions, owner: st.rolePermissions.owner }, audit: kept.audit };
  } catch {}
  viewerId = null;
  filterClient = selClient = null;
  renderAll();
}

function persist() {
  if (source !== 'file') return;
  try {
    localStorage.setItem(key(), JSON.stringify(st));
  } catch {}
}

const member = (id) => st.members.find((m) => m.id === id);
const client = (id) => data.clients.find((c) => c.id === id);
const role = (id) => data.roles.find((r) => r.id === id);
const capCount = (r) => (st.rolePermissions[r] ?? []).length;

function viewer() {
  const ok = st.members.filter((m) => m.status === 'active');
  return member(viewerId) ?? member('you') ?? ok.find((m) => m.role === 'owner') ?? ok[0] ?? st.members[0];
}
const canEdit = () => !MIRROR && EDIT_ROLES.includes(viewer()?.role);
const hasAccess = (m, cid) => m.clientIds.includes('*') || m.clientIds.includes(cid);

function record(action, target, detail) {
  st.audit.push({ at: new Date().toISOString(), by: 'You', action, target, detail });
  persist();
}

let toastTimer;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 4200);
}

/* edits */

function setRole(id, next) {
  const m = member(id);
  if (!m || m.role === next) return;
  if (m.role === 'owner' && st.members.filter((x) => x.role === 'owner' && x.status !== 'suspended').length < 2) {
    toast('Keep at least one owner.');
    return renderAll();
  }
  const before = role(m.role)?.label ?? m.role;
  m.role = next;
  if (next === 'owner') m.clientIds = ['*'];
  record('role_changed', m.name, `${before} to ${role(next)?.label ?? next}`);
  toast(`${m.name} is now ${role(next)?.label ?? next}.`);
  renderAll();
}

function grant(id, cid) {
  const m = member(id);
  if (!m) return;
  if (cid === '*') {
    m.clientIds = ['*'];
    record('access_granted', m.name, 'All clients');
    toast(`${m.name} can open every client.`);
  } else if (!m.clientIds.includes(cid)) {
    m.clientIds = [...m.clientIds.filter((c) => c !== '*'), cid];
    record('access_granted', m.name, client(cid)?.name ?? cid);
    toast(`${m.name} can now open ${client(cid)?.name}.`);
  }
  renderAll();
}

function revoke(id, cid) {
  const m = member(id);
  if (!m || m.role === 'owner') return;
  m.clientIds = cid === '*' ? [] : m.clientIds.filter((c) => c !== cid);
  record('access_removed', m.name, cid === '*' ? 'All clients' : (client(cid)?.name ?? cid));
  toast(`${m.name} lost access to ${cid === '*' ? 'every client' : client(cid)?.name}.`);
  renderAll();
}

function connectAgent(id, vendor) {
  const m = member(id);
  if (!m || !AGENTS[vendor]) return;
  m.agent = { client: vendor, label: `${m.name.split(' ')[0]} on ${AGENTS[vendor]}`, autonomy: 'ask_first', network: 'allow_list' };
  record('agent_connected', m.name, `${AGENTS[vendor]}, asks first, allow-list network`);
  toast(`${AGENTS[vendor]} connected for ${m.name}. It asks first.`);
  renderAll();
}

function setPolicy(id, field, value) {
  const m = member(id);
  if (!m?.agent || m.agent[field] === value) return;
  m.agent[field] = value;
  const text = field === 'autonomy' ? AUTONOMY[value] : NETWORK[value];
  record('rule_added', m.name, `${m.name.split(' ')[0]}'s agent: ${field} set to ${text.toLowerCase()}`);
  toast(`${m.name}'s agent: ${text.toLowerCase()}.`);
  renderAll();
}

function toggleSuspend(id) {
  const m = member(id);
  if (!m || m.status === 'invited') return;
  if (m.status === 'active') {
    if (m.id === viewer()?.id) return toast('You cannot suspend yourself.');
    if (m.role === 'owner' && st.members.filter((x) => x.role === 'owner' && x.status === 'active').length < 2) return toast('Keep at least one active owner.');
    m.status = 'suspended';
    record('member_suspended', m.name, m.agent ? 'Person and agent paused' : 'Person paused');
    toast(`${m.name} is suspended${m.agent ? ' and so is their agent' : ''}.`);
  } else {
    m.status = 'active';
    record('access_granted', m.name, 'Reactivated');
    toast(`${m.name} is active again.`);
  }
  renderAll();
}

function toggleCell(roleId, capId) {
  if (roleId === 'owner') return;
  const set = new Set(st.rolePermissions[roleId] ?? []);
  const on = !set.has(capId);
  on ? set.add(capId) : set.delete(capId);
  st.rolePermissions[roleId] = data.capabilities.map((c) => c.id).filter((c) => set.has(c));
  const cap = data.capabilities.find((c) => c.id === capId)?.label ?? capId;
  record('rule_added', role(roleId)?.label ?? roleId, `${cap}: ${on ? 'allowed' : 'not allowed'}`);
  toast(`${role(roleId)?.label}: ${cap.toLowerCase()} ${on ? 'allowed' : 'not allowed'}.`);
  renderAll();
}

function reset() {
  try {
    localStorage.removeItem(key());
  } catch {}
  st = fresh(data);
  viewerId = null;
  filterClient = selClient = null;
  toast('Demo restored to the file.');
  renderAll();
}

/* render */

const spark = (a) => {
  const w = 112, hh = 30;
  const v = a.length > 1 ? a : [0, ...a, 0];
  const max = Math.max(...v, 1);
  const pts = v.map((n, i) => [2 + (i * (w - 4)) / (v.length - 1), hh - 3 - (n / max) * (hh - 8)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  const last = pts[pts.length - 1];
  return `<svg class="spark" viewBox="0 0 ${w} ${hh}" role="img" aria-label="Activity over 14 days, peak ${max}"><path class="sa" d="${line}L${w - 2} ${hh}L2 ${hh}Z"/><path class="sl" d="${line}"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.5"/></svg>`;
};

const avatar = (m) => `<span class="av ${m.status === 'invited' ? 'invited' : ''}" aria-hidden="true">${esc(m.initials)}</span>`;
const icon = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;

function ago(iso) {
  const d = Date.now() - Date.parse(iso);
  if (!Number.isFinite(d)) return '';
  const min = Math.round(d / 60000);
  if (min < 2) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 1440) return `${Math.round(min / 60)} h ago`;
  if (min < 20160) return `${Math.round(min / 1440)} d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

const person = (id) => member(id)?.name ?? client(id)?.name ?? (id === 'antibody' ? 'Antibody' : id);

const stamp = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function renderHead() {
  setText($('pname'), 'Team and rights');
  setText($('psub'), source === 'sample' ? 'Loading the demo workspace' : `${data.workspace.name} · ${data.workspace.city}`);
  const v = viewer();
  const opts = st.members
    .filter((m) => m.status === 'active')
    .map((m) => `<option value="${esc(m.id)}"${m.id === v?.id ? ' selected' : ''}>${esc(m.name)} (${esc(role(m.role)?.label ?? m.role)})</option>`)
    .join('');
  setHtml($('viewer'), opts);
  $('viewer').value = v?.id ?? '';
  $('viewer').disabled = MIRROR;
  const ro = $('ro');
  ro.hidden = canEdit();
  setText(ro, MIRROR ? 'Read-only view' : `Read only: ${role(v?.role)?.label ?? 'this role'} cannot edit`);
  $('invite-open').disabled = !canEdit();
}

function renderClients() {
  const box = $('clients');
  keyed(
    box,
    data.clients,
    (c) => c.id,
    (c) => h(`<button type="button" class="cc" data-dir="client:${esc(c.id)}"></button>`),
    (el, c) => {
      const ps = data.projects.filter((p) => p.clientId === c.id);
      const active = ps.filter((p) => p.status === 'active').length;
      const shipped = ps.filter((p) => p.status === 'shipped').length;
      const people = st.members.filter((m) => m.status !== 'suspended' && hasAccess(m, c.id)).length;
      el.setAttribute('aria-pressed', String(selClient === c.id));
      setHtml(
        el,
        `<b class="cc-name" title="${esc(c.name)}">${esc(c.name)}</b>
        <span class="cc-top"><span class="sub">${esc(c.sector)} · ${esc(c.city)}</span><span class="chip ${c.risk === 'sensitive' ? 'chip-protected' : ''}">${c.risk === 'sensitive' ? 'Sensitive' : 'Standard'}</span></span>
        <span class="cc-bot">${spark(c.activity)}<span class="cc-n"><b>${people}</b> people<br>${active} active${shipped ? `, ${shipped} shipped` : ''}</span></span>`,
      );
    },
  );
  setText($('clients-hint'), selClient ? 'Select it again to clear' : 'Select a client to see who has access');
  const d = $('client-detail');
  const c = client(selClient);
  d.hidden = !c;
  if (!c) return setHtml(d, '');
  const ps = data.projects.filter((p) => p.clientId === c.id);
  const hist = data.history.filter((x) => x.clientId === c.id).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 3);
  setHtml(
    d,
    `<div><span class="label">Data rules</span><ul>${c.dataRules.map((r) => `<li>${esc(r)}</li>`).join('') || '<li class="sub">None set</li>'}</ul></div>
    <div><span class="label">Projects</span><ul>${ps.map((p) => `<li><span class="chip">${esc(p.status)}</span> ${esc(p.title)} <span class="sub">${p.tasksDone} of ${p.tasksDone + p.tasksOpen} tasks · lead ${esc(member(p.leadId)?.name ?? p.leadId)}</span></li>`).join('') || '<li class="sub">None yet</li>'}</ul></div>
    <div><span class="label">Antibody remembers</span><ul>${hist.map((x) => `<li><span class="chip chip-protected">${esc(x.kind)}</span> ${esc(x.text)}</li>`).join('') || '<li class="sub">Nothing recorded</li>'}</ul></div>
    <div class="meta"><span class="label">Contact</span><p>${esc(c.contact.name)}<br><span class="mono">${esc(c.contact.email)}</span></p><span class="label">Inbox and repo</span><p><span class="mono">${esc(c.inbox)}</span><br><span class="mono">${esc(c.repo)}</span></p></div>`,
  );
}

function clientChips(m, edit) {
  const locked = m.role === 'owner';
  const ids = m.clientIds.includes('*') ? ['*'] : m.clientIds;
  const chips = ids
    .map((cid) => {
      const label = cid === '*' ? 'All clients' : (client(cid)?.name ?? cid);
      const rm = locked
        ? `<span class="lk" title="Owners keep every client">${icon('lock')}</span>`
        : `<button type="button" class="x" data-a="revoke" data-m="${esc(m.id)}" data-c="${esc(cid)}" data-k="x:${esc(m.id)}:${esc(cid)}" data-dir="access:${esc(m.id)}:${esc(cid)}" aria-label="Remove ${esc(label)} from ${esc(m.name)}"${edit ? '' : ' disabled'}>${icon('x')}</button>`;
      return `<span class="chip acc ${cid === '*' ? 'chip-accent' : ''}"><span class="nm" title="${esc(label)}">${esc(label)}</span>${rm}</span>`;
    })
    .join('');
  const free = data.clients.filter((c) => !m.clientIds.includes(c.id));
  const add =
    locked || m.clientIds.includes('*')
      ? ''
      : `<select class="sel add" data-f="grant" data-m="${esc(m.id)}" data-k="add:${esc(m.id)}" data-dir="access-add:${esc(m.id)}" aria-label="Give ${esc(m.name)} access to a client"${edit ? '' : ' disabled'}><option value="">Add</option>${free.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}<option value="*">All clients</option></select>`;
  return `<div class="chips">${chips || '<span class="sub">No client</span>'}${add}</div>`;
}

function agentCell(m, edit) {
  const off = m.status === 'suspended';
  if (!m.agent) {
    return `<select class="sel" data-f="connect" data-m="${esc(m.id)}" data-k="conn:${esc(m.id)}" data-dir="agent-connect:${esc(m.id)}" aria-label="Connect an agent for ${esc(m.name)}"${edit && !off ? '' : ' disabled'}><option value="">No agent. Connect</option>${Object.entries(AGENTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>`;
  }
  const a = m.agent;
  const dis = edit && !off ? '' : ' disabled';
  const full = a.autonomy === 'full_auto';
  return `<div class="ag"><div class="ag-top"><b>${esc(AGENTS[a.client] ?? a.client)}</b><span class="sub">${esc(MAKER[a.client] ?? '')}${off ? ' · paused' : ''}</span></div>
    <div class="ag-set"><select class="sel ${full ? 'warn' : ''}" data-f="autonomy" data-m="${esc(m.id)}" data-k="aut:${esc(m.id)}" data-dir="agent-autonomy:${esc(m.id)}" aria-label="Autonomy of ${esc(m.name)}'s agent"${dis}>${Object.entries(AUTONOMY).map(([k, v]) => `<option value="${k}"${k === a.autonomy ? ' selected' : ''}>${v}</option>`).join('')}</select>
    <button type="button" class="tg" data-a="network" data-m="${esc(m.id)}" data-k="net:${esc(m.id)}" data-dir="agent-network:${esc(m.id)}" aria-label="Network for ${esc(m.name)}'s agent: ${NETWORK[a.network]}. Switch"${dis}>${esc(NETWORK[a.network])}</button></div></div>`;
}

function rowHtml(m, edit) {
  const ok = m.status === 'active';
  const status =
    m.status === 'active'
      ? '<span class="chip chip-protected"><span class="dot dot-on"></span>Active</span>'
      : m.status === 'invited'
        ? '<span class="chip chip-dash">Invited</span>'
        : '<span class="chip chip-mute">Suspended</span>';
  const sub = m.status === 'invited' ? `since ${esc(stamp(m.joinedAt ?? m.lastActiveAt))}` : esc(ago(m.lastActiveAt));
  const self = m.id === viewer()?.id;
  const act =
    m.status === 'invited'
      ? ''
      : `<button type="button" class="btn btn-quiet btn-xs" data-a="suspend" data-m="${esc(m.id)}" data-k="sus:${esc(m.id)}" data-dir="suspend:${esc(m.id)}"${edit && !self ? '' : ' disabled'}>${ok ? 'Suspend' : 'Reactivate'}</button>`;
  return `<th scope="row"><div class="who">${avatar(m)}<div><b>${esc(m.name)}</b><span class="sub">${esc(m.title)}</span></div></div></th>
    <td><select class="sel" data-f="role" data-m="${esc(m.id)}" data-k="role:${esc(m.id)}" data-dir="role-select:${esc(m.id)}" aria-label="Role of ${esc(m.name)}"${edit ? '' : ' disabled'}>${data.roles.map((r) => `<option value="${esc(r.id)}"${r.id === m.role ? ' selected' : ''}>${esc(r.label)}</option>`).join('')}</select><span class="sub">${capCount(m.role)} of ${data.capabilities.length} rights</span></td>
    <td><div class="where"><span class="city">${esc(m.city)}</span><span class="clock">${m.status === 'invited' ? '<span class="sub">Not joined yet</span>' : `<span class="tdot" data-tz="${esc(m.tz)}"></span><span class="t" data-time="${esc(m.tz)}"></span>`}</span><span class="sub dev">${icon(m.device === 'phone' ? 'phone' : 'monitor')}${m.device === 'phone' ? 'Phone' : 'Desktop'}</span></div></td>
    <td>${clientChips(m, edit)}</td>
    <td>${agentCell(m, edit)}</td>
    <td><div class="stat">${status}<span class="sub">${sub}</span>${act}</div></td>`;
}

function renderPeople() {
  const edit = canEdit();
  const list = st.members.filter((m) => !filterClient || hasAccess(m, filterClient));
  const body = $('rows');
  const ae = document.activeElement;
  const focusKey = ae?.dataset?.k;
  keyed(
    body,
    list,
    (m) => m.id,
    (m) => h(`<tr data-dir="member:${esc(m.id)}"></tr>`),
    (el, m) => {
      el.className = m.status === 'suspended' ? 'off' : '';
      setHtml(el, rowHtml(m, edit));
    },
  );
  const c = client(filterClient);
  setText($('people-sub'), c ? `${list.length} with access to ${c.name}` : `${list.length} people, ${list.filter((m) => m.agent).length} agents`);
  $('clear-filter').hidden = !c;
  tick();
  if (focusKey) body.querySelector(`[data-k="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
}

function renderMatrix() {
  const edit = canEdit();
  const roles = data.roles;
  const head = `<thead><tr><th scope="col" class="cap-h">Right</th>${roles
    .map((r) => {
      const n = st.members.filter((m) => m.role === r.id).length;
      return `<th scope="col" data-dir="role:${esc(r.id)}" title="${esc(r.description)}"><span class="rh">${esc(r.label)}</span><span class="sub">${n} ${n === 1 ? 'person' : 'people'}</span></th>`;
    })
    .join('')}</tr></thead>`;
  const rows = data.capabilities
    .map(
      (cap) =>
        `<tr><th scope="row">${esc(cap.label)}</th>${roles
          .map((r) => {
            const on = (st.rolePermissions[r.id] ?? []).includes(cap.id);
            const locked = r.id === 'owner';
            const label = `${r.label}: ${cap.label}, ${on ? 'allowed' : 'not allowed'}${locked ? ', fixed for owners' : ''}`;
            return `<td><button type="button" class="mx ${on ? 'on' : ''}" aria-pressed="${on}" aria-label="${esc(label)}" data-a="cell" data-r="${esc(r.id)}" data-cap="${esc(cap.id)}" data-k="mx:${esc(r.id)}:${esc(cap.id)}" data-dir="matrix:${esc(r.id)}:${esc(cap.id)}"${edit && !locked ? '' : ' disabled'}>${on ? icon('check') : '<span class="no" aria-hidden="true"></span>'}</button></td>`;
          })
          .join('')}</tr>`,
    )
    .join('');
  const focusKey = document.activeElement?.dataset?.k;
  setHtml($('mx'), `${head}<tbody>${rows}</tbody>`);
  setText($('matrix-sub'), edit ? 'Owner and project manager can edit' : 'Read only for your role');
  if (focusKey?.startsWith('mx:')) $('mx').querySelector(`[data-k="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
}

function renderAudit() {
  const items = st.audit.map((e, i) => [e, i]).sort((a, b) => Date.parse(b[0].at) - Date.parse(a[0].at) || b[1] - a[1]).map((x) => x[0]);
  setText($('audit-sub'), `${items.length} entries`);
  setHtml(
    $('audit'),
    items
      .map(
        (e) =>
          `<li><span class="when">${esc(stamp(e.at))}</span><div><span class="chip ${/^you$/i.test(e.by) ? 'chip-accent' : ''}">${esc(ACTIONS[e.action] ?? e.action)}</span> <b>${esc(person(e.target))}</b><span class="sub">${esc(e.detail)} · by ${esc(person(e.by))}</span></div></li>`,
      )
      .join('') || '<li class="empty">No changes yet.</li>',
  );
}

function renderAll() {
  renderHead();
  renderClients();
  renderPeople();
  renderMatrix();
  renderAudit();
}

/* clocks */

const fmt = new Map();
function clock(tz) {
  if (!fmt.has(tz)) {
    try {
      fmt.set(tz, new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz }));
    } catch {
      fmt.set(tz, null);
    }
  }
  return fmt.get(tz);
}

function tick() {
  const now = new Date();
  for (const el of document.querySelectorAll('[data-time]')) {
    const f = clock(el.dataset.time);
    setText(el, f ? f.format(now) : '');
  }
  for (const el of document.querySelectorAll('.tdot[data-tz]')) {
    const f = clock(el.dataset.tz);
    const hour = f ? Number(f.format(now).slice(0, 2)) : 12;
    const day = hour >= 8 && hour < 19;
    el.className = `tdot ${day ? 'day' : 'night'}`;
    el.title = day ? 'Working hours' : 'Outside working hours';
  }
}

/* invite */

function openInvite() {
  invDone = false;
  $('inv-fields').hidden = false;
  $('inv-done').hidden = true;
  $('inv-err').hidden = true;
  $('inv-email').value = '';
  $('inv-submit').textContent = 'Create invitation';
  $('inv-cancel').hidden = false;
  setHtml($('inv-role'), data.roles.filter((r) => r.id !== 'owner').map((r) => `<option value="${esc(r.id)}"${r.id === 'developer' ? ' selected' : ''}>${esc(r.label)}</option>`).join(''));
  setHtml(
    $('inv-clients'),
    `<label class="ck"><input type="checkbox" value="*"> All clients</label>${data.clients.map((c) => `<label class="ck"><input type="checkbox" value="${esc(c.id)}"> ${esc(c.name)}</label>`).join('')}`,
  );
  $('invite').showModal();
  $('inv-email').focus();
}

function createInvite() {
  const email = $('inv-email').value.trim().toLowerCase();
  const err = $('inv-err');
  if (!/^[^@\s]+@[^@\s]+\.example$/.test(email)) {
    err.textContent = 'Use an address ending in .example. Nothing is sent.';
    err.hidden = false;
    return $('inv-email').focus();
  }
  if (st.members.some((m) => m.email === email)) {
    err.textContent = 'This address is already invited.';
    err.hidden = false;
    return;
  }
  const picked = [...$('inv-clients').querySelectorAll('input:checked')].map((i) => i.value);
  const clientIds = picked.includes('*') ? ['*'] : picked;
  const roleId = $('inv-role').value;
  const local = email.split('@')[0].split(/[._-]/).filter(Boolean);
  const name = local.map((p) => p[0].toUpperCase() + p.slice(1)).join(' ') || email;
  const initials = local.slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';
  const id = `inv-${Date.now().toString(36)}`;
  const now = new Date().toISOString();
  st.members.push({ id, name, email, initials, role: roleId, title: role(roleId)?.label ?? roleId, city: 'Not set', tz: 'UTC', device: 'desktop', clientIds, agent: null, status: 'invited', joinedAt: now, lastActiveAt: now });
  record('member_invited', email, `${role(roleId)?.label ?? roleId}, ${clientIds.includes('*') ? 'all clients' : clientIds.length ? `${clientIds.length} client${clientIds.length === 1 ? '' : 's'}` : 'no client yet'}`);
  invDone = true;
  err.hidden = true;
  $('inv-fields').hidden = true;
  $('inv-done').hidden = false;
  setText($('inv-done-text'), `${email} is listed as ${role(roleId)?.label ?? roleId}. No email was sent.`);
  $('inv-submit').textContent = 'Done';
  $('inv-cancel').hidden = true;
  renderAll();
}

/* wiring */

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-f]');
  if (el) {
    if (!canEdit()) return renderAll();
    const { f, m } = el.dataset;
    if (f === 'role') setRole(m, el.value);
    else if (f === 'grant') el.value && grant(m, el.value);
    else if (f === 'connect') el.value && connectAgent(m, el.value);
    else if (f === 'autonomy' || f === 'network') setPolicy(m, f, el.value);
    const m0 = member(m);
    if (f === 'role' && m0) el.value = m0.role;
    else if (f === 'grant' || f === 'connect') el.value = '';
    return;
  }
  if (e.target.id === 'viewer') {
    viewerId = e.target.value;
    renderAll();
  }
});

document.addEventListener('click', (e) => {
  const cc = e.target.closest('.cc');
  if (cc) {
    const id = cc.dataset.dir.slice('client:'.length);
    selClient = selClient === id ? null : id;
    filterClient = selClient;
    return renderAll();
  }
  const b = e.target.closest('[data-a]');
  if (!b || b.disabled || !canEdit()) return;
  const { a, m, c, r, cap } = b.dataset;
  if (a === 'revoke') revoke(m, c);
  else if (a === 'suspend') toggleSuspend(m);
  else if (a === 'cell') toggleCell(r, cap);
  else if (a === 'network') setPolicy(m, 'network', member(m)?.agent?.network === 'none' ? 'allow_list' : 'none');
});

$('clear-filter').addEventListener('click', () => {
  filterClient = selClient = null;
  renderAll();
});
$('reset').addEventListener('click', reset);
$('invite-open').addEventListener('click', () => canEdit() && openInvite());
$('inv-cancel').addEventListener('click', () => $('invite').close());
$('inv-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (invDone) $('invite').close();
  else createInvite();
});
$('invite').addEventListener('click', (e) => {
  if (e.target === $('invite')) $('invite').close();
});

/* boot */

renderAll();
setInterval(tick, 20000);

async function fetchWorkspace() {
  try {
    const r = await fetch(FILE, { cache: 'no-store' });
    if (!r.ok) return false;
    const d = await r.json();
    if (!d?.workspace?.id || !Array.isArray(d.members) || !Array.isArray(d.roles)) return false;
    load(d);
    return true;
  } catch {
    return false;
  }
}

(async () => {
  while (!(await fetchWorkspace())) await new Promise((r) => setTimeout(r, 3000));
})();
