import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const FILE = new URL('../public/demo/workspace.json', import.meta.url);
const raw = readFileSync(FILE, 'utf8');
// Loosely typed on purpose: the test is the schema check.
const ws: any = JSON.parse(raw);

const ROLES = ['owner', 'pm', 'developer', 'contractor', 'client', 'viewer'];
const CAPS = ['accept_jobs', 'assign_tasks', 'answer_agents', 'quarantine_agents', 'merge_main', 'read_client_data', 'invite_people', 'edit_rules', 'connect_agents'];
const KINDS = ['decision', 'incident', 'lesson', 'rule', 'project'];
const ACTIONS = ['role_changed', 'access_granted', 'access_removed', 'member_invited', 'agent_connected', 'rule_added', 'member_suspended'];
// Which capability lets a person do each audited action. Antibody writes its own rules.
const ACTION_NEEDS: Record<string, string> = {
  role_changed: 'invite_people',
  member_invited: 'invite_people',
  member_suspended: 'invite_people',
  access_granted: 'assign_tasks',
  access_removed: 'assign_tasks',
  rule_added: 'edit_rules',
  agent_connected: 'connect_agents',
};
const FROM = Date.parse('2026-09-01T00:00:00Z');
const TO = Date.parse('2027-01-01T00:00:00Z');

const ids = (list: { id: string }[]) => list.map((x) => x.id);
const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
const members = byId<any>(ws.members);
const clients = byId<any>(ws.clients);
const projects = byId<any>(ws.projects);
const history = byId<any>(ws.history);

const canAccess = (memberId: string, clientId: string) => {
  const ids: string[] = members.get(memberId).clientIds;
  return ids.includes('*') || ids.includes(clientId);
};
const can = (memberId: string, cap: string) => ws.rolePermissions[members.get(memberId).role].includes(cap);

function local(at: string, tz: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(at))
      .map((p) => [p.type, p.value]),
  );
  return { weekday: parts.weekday as string, hour: Number(parts.hour) };
}

function assertWorkingHours(at: string, by: string, what: string) {
  if (by === 'antibody') return;
  const { weekday, hour } = local(at, members.get(by).tz);
  assert.ok(!['Sat', 'Sun'].includes(weekday), `${what} by ${by} falls on a ${weekday}`);
  assert.ok(hour >= 7 && hour < 19, `${what} by ${by} is at ${hour}:00 local time`);
}

function assertInRangeAndOrdered(list: { at: string }[], what: string) {
  let prev = -Infinity;
  for (const item of list) {
    const t = Date.parse(item.at);
    assert.ok(Number.isFinite(t), `${what}: bad date ${item.at}`);
    assert.ok(t >= FROM && t < TO, `${what}: ${item.at} is outside Sep to Dec 2026`);
    assert.ok(t >= prev, `${what}: ${item.at} is out of order`);
    prev = t;
  }
}

test('top level shape and the fictional label', () => {
  assert.deepEqual(Object.keys(ws).sort(), ['audit', 'capabilities', 'clients', 'fictional', 'history', 'members', 'note', 'projects', 'roles', 'rolePermissions', 'workspace'].sort());
  assert.equal(ws.fictional, true);
  assert.match(ws.note, /fictional/i);
  assert.deepEqual(Object.keys(ws.workspace).sort(), ['city', 'foundedAt', 'id', 'name']);
  assert.equal(ws.workspace.city, 'Vienna');
  assert.equal(ws.workspace.foundedAt.slice(0, 4), '2021');
});

test('roles, capabilities and role permissions agree', () => {
  assert.deepEqual(ids(ws.roles), ROLES);
  assert.deepEqual(ids(ws.capabilities), CAPS);
  for (const r of ws.roles) assert.ok(r.label && r.description, `role ${r.id} needs a label and a description`);
  for (const c of ws.capabilities) assert.ok(c.label, `capability ${c.id} needs a label`);
  assert.deepEqual(Object.keys(ws.rolePermissions).sort(), [...ROLES].sort());
  for (const [role, list] of Object.entries<string[]>(ws.rolePermissions)) {
    assert.equal(new Set(list).size, list.length, `${role} lists a capability twice`);
    for (const cap of list) assert.ok(CAPS.includes(cap), `${role} has unknown capability ${cap}`);
  }
  assert.deepEqual([...ws.rolePermissions.owner].sort(), [...CAPS].sort(), 'the owner can do everything');
  for (const role of ['contractor', 'client', 'viewer']) assert.ok(!ws.rolePermissions[role].includes('merge_main'), `${role} must not merge to main`);
  for (const role of ['client', 'viewer']) assert.ok(!ws.rolePermissions[role].includes('connect_agents'), `${role} runs no agents`);
});

test('members', () => {
  assert.ok(ws.members.length >= 8 && ws.members.length <= 11, `${ws.members.length} members`);
  assert.equal(new Set(ids(ws.members)).size, ws.members.length);
  const clientIdSet = new Set(ids(ws.clients));
  for (const m of ws.members) {
    assert.ok(ROLES.includes(m.role), `${m.id}: unknown role ${m.role}`);
    assert.ok(['desktop', 'phone'].includes(m.device), `${m.id}: device`);
    assert.ok(['active', 'invited', 'suspended'].includes(m.status), `${m.id}: status`);
    assert.match(m.initials, /^\p{Lu}{2}$/u, `${m.id}: initials`);
    assert.doesNotThrow(() => new Intl.DateTimeFormat('en', { timeZone: m.tz }), `${m.id}: time zone ${m.tz}`);
    assert.ok(m.name && m.title && m.city, `${m.id}: name, title and city`);
    assert.ok(m.clientIds.length > 0);
    for (const c of m.clientIds) assert.ok(c === '*' || clientIdSet.has(c), `${m.id}: unknown client ${c}`);
    if (m.clientIds.includes('*')) assert.ok(['owner', 'pm'].includes(m.role), `${m.id}: only owner and pm see every client`);
    if (m.agent) {
      assert.ok(['grok-build', 'claude-code', 'opencode'].includes(m.agent.client), `${m.id}: agent client`);
      assert.ok(['ask_first', 'sandbox_auto', 'full_auto'].includes(m.agent.autonomy), `${m.id}: autonomy`);
      assert.ok(['allow_list', 'none'].includes(m.agent.network), `${m.id}: network`);
      assert.ok(m.agent.label);
      assert.ok(can(m.id, 'connect_agents'), `${m.id} has an agent but the role cannot connect agents`);
    }
    if (m.status === 'invited') {
      assert.equal(m.joinedAt, null, `${m.id}: an invited member has not joined`);
      assert.equal(m.lastActiveAt, null);
      assert.ok(ws.audit.some((a: any) => a.action === 'member_invited' && a.target === m.id), `${m.id}: invited without an audit entry`);
    } else {
      assert.match(m.joinedAt, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(Number.isFinite(Date.parse(m.lastActiveAt)));
      assert.ok(Date.parse(m.lastActiveAt) <= Date.parse('2026-12-18T23:59:59+01:00'), `${m.id}: active after today`);
    }
  }
});

test('the film people are there with the right agents and cities', () => {
  const you = members.get('you');
  assert.deepEqual([you.role, you.city, you.agent.client], ['pm', 'Vienna', 'grok-build']);
  const ana = members.get('ana');
  assert.deepEqual([ana.role, ana.city, ana.agent.client], ['developer', 'São Paulo', 'claude-code']);
  const wei = members.get('wei');
  assert.deepEqual([wei.role, wei.city, wei.device, wei.agent.client], ['developer', 'Singapore', 'phone', 'grok-build']);
  assert.ok(ws.members.some((m: any) => m.agent?.client === 'opencode' && m.city === 'Bangalore'));
  assert.ok(ws.members.some((m: any) => m.city === 'Vienna' && ['owner', 'developer'].includes(m.role) && /senior/i.test(m.title)), 'a senior developer in Vienna');
  assert.ok(ws.members.some((m: any) => m.city === 'Prague' && m.agent === null));
  assert.equal(ws.members.filter((m: any) => m.status === 'invited').length, 1);
  assert.equal(ws.members.filter((m: any) => m.role === 'client').length, 2);
});

test('the contractor has no merge rights, two standard clients and a sandbox policy', () => {
  const contractors = ws.members.filter((m: any) => m.role === 'contractor');
  assert.ok(contractors.length >= 1);
  assert.ok(!ws.rolePermissions.contractor.includes('merge_main'));
  for (const c of contractors) {
    assert.ok(!c.clientIds.includes('*'));
    assert.equal(c.clientIds.length, 2, `${c.id} has access to exactly two clients`);
    assert.equal(c.city, 'Berlin');
    for (const id of c.clientIds) assert.equal(clients.get(id).risk, 'standard', `${c.id} must not see sensitive client ${id}`);
    assert.ok(c.agent, 'the contractor has an agent');
    assert.notEqual(c.agent.autonomy, 'full_auto');
    for (const p of ws.projects) assert.notEqual(p.leadId, c.id, 'a contractor does not lead a project');
  }
});

test('clients', () => {
  assert.equal(ws.clients.length, 5);
  assert.equal(new Set(ids(ws.clients)).size, 5);
  for (const c of ws.clients) {
    assert.ok(['standard', 'sensitive'].includes(c.risk), `${c.id}: risk`);
    assert.ok(c.dataRules.length >= 2 && c.dataRules.every((r: string) => r.length > 10), `${c.id}: data rules`);
    assert.equal(c.activity.length, 14, `${c.id}: activity has 14 days`);
    assert.ok(c.activity.every((n: number) => Number.isInteger(n) && n >= 0));
    assert.match(c.contact.email, /^[^@\s]+@[^@\s]+\.example$/);
    assert.match(c.inbox, /^[^@\s]+@[^@\s]+\.example$/);
    assert.match(c.repo, /^[\w-]+\/[\w-]+$/);
    assert.match(c.since, /^\d{4}-\d{2}-\d{2}$/);
  }
  const rule = (id: string) => clients.get(id).dataRules.join(' ');
  assert.equal(clients.get('gruber').risk, 'sensitive');
  assert.match(rule('gruber'), /no outside hosts/i);
  assert.match(rule('gruber'), /human OK/i);
  assert.equal(clients.get('praxis').risk, 'sensitive');
  assert.match(rule('praxis'), /EU/);
  assert.equal(clients.get('radwerkstatt').risk, 'standard');
  assert.match(rule('radwerkstatt'), /No live payment keys in sandboxes/);
  assert.equal(clients.get('kanzlei').risk, 'sensitive');
  assert.match(rule('kanzlei'), /contractors never see client files/i);
  assert.equal(clients.get('wimmerl').risk, 'standard');
});

test('every contact is a client member of the same client and sees only that client', () => {
  for (const c of ws.clients) {
    const person = ws.members.find((m: any) => m.name === c.contact.name);
    if (!person) continue;
    assert.equal(person.role, 'client');
    assert.deepEqual(person.clientIds, [c.id]);
  }
  for (const m of ws.members.filter((x: any) => x.role === 'client')) {
    assert.ok(ws.clients.some((c: any) => c.contact.name === m.name && c.id === m.clientIds[0]), `${m.id} is the contact of their client`);
  }
});

test('projects', () => {
  assert.ok(ws.projects.length >= 9 && ws.projects.length <= 12, `${ws.projects.length} projects`);
  const prefixes = new Set<string>();
  for (const p of ws.projects) {
    assert.ok(clients.has(p.clientId), `${p.id}: client`);
    assert.ok(['active', 'shipped', 'paused'].includes(p.status));
    assert.ok(p.memberIds.includes(p.leadId), `${p.id}: the lead is a member`);
    for (const id of p.memberIds) {
      assert.ok(members.has(id), `${p.id}: unknown member ${id}`);
      assert.ok(canAccess(id, p.clientId), `${p.id}: ${id} has no access to ${p.clientId}`);
      assert.notEqual(members.get(id).status, 'invited', `${p.id}: ${id} has not joined yet`);
    }
    assert.ok(!prefixes.has(p.branchPrefix), `${p.id}: duplicate branch prefix`);
    prefixes.add(p.branchPrefix);
    assert.ok(Number.isInteger(p.tasksDone) && Number.isInteger(p.tasksOpen) && p.tasksDone >= 0 && p.tasksOpen >= 0);
    assert.match(p.startedAt, /^\d{4}-\d{2}-\d{2}$/);
    if (p.status === 'shipped') {
      assert.match(p.shippedAt, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(p.shippedAt >= p.startedAt, `${p.id}: shipped before it started`);
      assert.equal(p.tasksOpen, 0, `${p.id}: shipped with open tasks`);
    } else {
      assert.equal(p.shippedAt, undefined);
    }
  }
  assert.ok(ws.projects.filter((p: any) => p.status === 'shipped').length >= 3);
  assert.ok(ws.projects.some((p: any) => p.status === 'paused'));
  const clientsWithProjects = new Set(ws.projects.map((p: any) => p.clientId));
  assert.equal(clientsWithProjects.size, 5, 'every client has a project');
  const today = ws.projects.find((p: any) => p.clientId === 'gruber' && p.status === 'active');
  assert.equal(today.startedAt, '2026-12-18');
  assert.equal(today.leadId, 'you');
});

test('history', () => {
  assert.ok(ws.history.length >= 35 && ws.history.length <= 50, `${ws.history.length} history items`);
  assert.equal(new Set(ids(ws.history)).size, ws.history.length);
  assertInRangeAndOrdered(ws.history, 'history');
  const linkable = new Set([...members.keys(), ...clients.keys(), ...projects.keys()]);
  const seen = new Set<string>();
  for (const x of ws.history) {
    assert.ok(KINDS.includes(x.kind), `${x.id}: kind`);
    assert.ok(clients.has(x.clientId), `${x.id}: client`);
    if (x.projectId !== undefined && x.projectId !== null) {
      assert.ok(projects.has(x.projectId), `${x.id}: project`);
      assert.equal(projects.get(x.projectId).clientId, x.clientId, `${x.id}: project belongs to another client`);
    }
    assert.ok(x.text.length > 30 && x.text.length < 400, `${x.id}: text length ${x.text.length}`);
    assert.ok(x.by === 'antibody' || members.has(x.by), `${x.id}: by ${x.by}`);
    if (x.by !== 'antibody') assert.ok(canAccess(x.by, x.clientId), `${x.id}: ${x.by} has no access to ${x.clientId}`);
    assertWorkingHours(x.at, x.by, x.id);
    assert.ok(Array.isArray(x.links));
    for (const l of x.links) {
      assert.ok(linkable.has(l) || seen.has(l), `${x.id}: link ${l} is not a member, client, project or earlier history item`);
      assert.notEqual(l, x.id);
    }
    if (x.kind === 'rule') {
      assert.equal(x.by === 'antibody' || can(x.by, 'edit_rules'), true, `${x.id}: ${x.by} may not write rules`);
      assert.ok(x.links.some((l: string) => ['incident', 'lesson'].includes(history.get(l)?.kind)), `${x.id}: a rule comes from an incident or a lesson`);
    }
    if (x.kind === 'incident') assert.equal(x.by, 'antibody', `${x.id}: Antibody catches incidents`);
    seen.add(x.id);
  }
  for (const kind of KINDS) assert.ok(ws.history.some((x: any) => x.kind === kind), `no ${kind} in the history`);
  const months = new Set(ws.history.map((x: any) => x.at.slice(0, 7)));
  for (const m of ['2026-09', '2026-10', '2026-11', '2026-12']) assert.ok(months.has(m), `nothing in ${m}`);
});

test('history carries the three incidents, the lessons and the rules they led to', () => {
  const phishing = ws.history.find((x: any) => x.kind === 'incident' && x.clientId === 'kanzlei' && x.at.startsWith('2026-10') && /PDF/.test(x.text));
  assert.ok(phishing, 'October: phishing invoice PDF at the law firm');
  const key = ws.history.find((x: any) => x.kind === 'incident' && x.clientId === 'radwerkstatt' && x.at.startsWith('2026-11') && /key/i.test(x.text) && /push/i.test(x.text));
  assert.ok(key, 'November: payment test key blocked at push at the bike shop');
  const tenant = ws.history.find((x: any) => x.kind === 'incident' && x.clientId === 'gruber' && x.at.startsWith('2026-12-18') && /#37/.test(x.text));
  assert.ok(tenant, 'today: tenant email #37');
  for (const incident of [phishing, key, tenant]) {
    assert.ok(ws.history.some((x: any) => x.kind === 'rule' && x.links.includes(incident.id)), `${incident.id}: no rule learned from it`);
  }
  assert.ok(ws.history.some((x: any) => x.kind === 'lesson' && /section sign/i.test(x.text) && /S/.test(x.text)), 'OCR reads the section sign as S');
  assert.ok(ws.history.some((x: any) => x.kind === 'lesson' && /leap/i.test(x.text)), 'test leap years first');
  const followUp = ws.history.find((x: any) => x.kind === 'incident' && x.at.startsWith('2026-12-18') && /#51/.test(x.text));
  assert.ok(followUp, "the sender's next email is quarantined at the inbox");
  assert.ok(Date.parse(followUp.at) > Date.parse(tenant.at));
});

test('audit log', () => {
  assert.ok(ws.audit.length >= 15 && ws.audit.length <= 25, `${ws.audit.length} audit entries`);
  assertInRangeAndOrdered(ws.audit, 'audit');
  const targets = new Set([...members.keys(), ...clients.keys()]);
  for (const a of ws.audit) {
    assert.ok(ACTIONS.includes(a.action), `unknown action ${a.action}`);
    assert.ok(a.by === 'antibody' || members.has(a.by), `audit: by ${a.by}`);
    assert.ok(targets.has(a.target), `audit: unknown target ${a.target}`);
    assert.ok(a.detail.length > 10);
    assertWorkingHours(a.at, a.by, `audit ${a.action} ${a.target}`);
    if (a.by === 'antibody') assert.equal(a.action, 'rule_added', 'Antibody only writes rules');
    else assert.ok(can(a.by, ACTION_NEEDS[a.action]), `${a.by} may not ${a.action}`);
    if (a.action === 'agent_connected') assert.equal(a.by, a.target, 'people connect their own agent');
    if (a.action === 'agent_connected') assert.ok(members.get(a.target).agent, `${a.target} has no agent`);
  }
  for (const action of ['role_changed', 'access_granted', 'access_removed', 'member_invited', 'agent_connected', 'rule_added']) {
    assert.ok(ws.audit.some((a: any) => a.action === action), `no ${action} entry`);
  }
  const contractorGrants = ws.audit.filter((a: any) => a.target === 'jonas' && a.action === 'access_granted');
  for (const g of contractorGrants) assert.doesNotMatch(g.detail, /kanzlei|praxis|gruber/i, 'the contractor is never granted a sensitive client');
});

test('every rule in the history has a matching audit entry', () => {
  for (const x of ws.history.filter((h: any) => h.kind === 'rule')) {
    assert.ok(
      ws.audit.some((a: any) => a.action === 'rule_added' && a.target === x.clientId && Math.abs(Date.parse(a.at) - Date.parse(x.at)) < 3 * 24 * 3600 * 1000),
      `${x.id}: rule without a rule_added audit entry within three days`,
    );
  }
});

test('only .example domains, no real hosts, no marketing words, no emoji', () => {
  for (const [, domain] of raw.matchAll(/[\w.+-]+@([\w.-]+)/g)) assert.match(domain, /\.example$/, `email domain ${domain}`);
  for (const [, host] of raw.matchAll(/https?:\/\/([\w.-]+)/g)) assert.match(host, /\.example$/, `url host ${host}`);
  const hostLike = raw.match(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|at|de|io|dev|app|eu|co|ai|info)\b/gi) ?? [];
  assert.deepEqual(hostLike, [], 'only reserved .example hosts may appear');
  assert.doesNotMatch(raw, /AI-powered|seamless|revolutionary|cutting-edge|leverage|world-class/i);
  assert.doesNotMatch(raw, /\p{Extended_Pictographic}/u);
});
